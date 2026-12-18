#!/usr/bin/env node
/* Fails (exit 1) if any image on the page is broken, unpadded when it should be
 * padded, or would be upscaled too far.
 *
 *   rule 1  every <img> loads (naturalWidth > 0)
 *   rule 2  intrinsic short side < 450px  <=>  the image sits inside .img-padded
 *           (a frame marked data-pad="group" is padded on purpose so a set of images
 *           matches, e.g. the four board portraits; it may hold larger images)
 *   rule 3  full-bleed (cover) images are never upscaled more than 1.3x
 *   rule 4  padded images are never shown above 1x
 *   rule 5  no horizontal scroll
 *
 * Usage:  NODE_PATH=/path/to/node_modules node scripts/check-images.cjs [url] [widths...]
 * Default url is the local index.html; default widths 1440 1024 768 375.
 * Needs Playwright and an installed Google Chrome (channel "chrome").
 */
const { chromium } = require('playwright');
const path = require('path');

const PAD_BELOW = 450, MAX_UPSCALE = 1.3;
const url = (process.argv[2] && /^(https?|file):/.test(process.argv[2])) ? process.argv[2] : 'file://' + path.resolve(__dirname, '..', 'public', 'index.html');
const widths = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number);
if (!widths.length) widths.push(1440, 1024, 768, 375);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  let failures = 0;
  for (const w of widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage(); const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(async () => {
      document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; });
      for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 80)); }
      await Promise.race([Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); }))), new Promise(r => setTimeout(r, 12000))]);
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(500);
    // On phones the supplier cards are a swipe row; hidden (filtered) items are not measured
    const rows = await page.evaluate(({ PAD_BELOW }) => [...document.images].filter(i => i.getClientRects().length).map(i => {
      const nw = i.naturalWidth, nh = i.naturalHeight, r = i.getBoundingClientRect(), cs = getComputedStyle(i);
      const padFrame = i.closest('.img-padded'); const padded = !!padFrame; const group = !!(padFrame && padFrame.dataset.pad === 'group'); const fit = cs.objectFit;
      const scale = (fit === 'cover') ? Math.max(r.width / nw, r.height / nh) : Math.min(r.width / nw, r.height / nh);
      return { src: i.getAttribute('src').split('/').pop(), nw, nh, padded, fit, shown: Math.round(r.width) + 'x' + Math.round(r.height), scale: +scale.toFixed(2), alt: (i.alt || '').trim().length, short: Math.min(nw, nh), group };
    }), { PAD_BELOW });
    const sw = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    const bad = [];
    for (const r of rows) {
      if (!(r.nw > 0)) bad.push(r.src + ': failed to load');
      if (!r.alt) bad.push(r.src + ': missing alt text');
      if (r.nw > 0 && !r.group && (r.short < PAD_BELOW) !== r.padded) bad.push(`${r.src}: short side ${r.short}px but ${r.padded ? 'is' : 'is not'} padded`);
      if (!r.padded && r.scale > MAX_UPSCALE) bad.push(`${r.src}: upscaled ${r.scale}x (limit ${MAX_UPSCALE}x)`);
      if (r.padded && r.scale > 1.001) bad.push(`${r.src}: padded image shown at ${r.scale}x (limit 1x)`);
    }
    if (sw.s > sw.c) bad.push(`horizontal scroll: ${sw.s} > ${sw.c}`);
    if (errs.length) bad.push('console errors: ' + JSON.stringify(errs));
    const padded = rows.filter(r => r.padded);
    console.log(`${w}px  ${rows.length} images, ${padded.length} padded, max upscale of full-bleed ${Math.max(...rows.filter(r => !r.padded).map(r => r.scale)).toFixed(2)}x, widest padded ${Math.max(...padded.map(r => r.scale)).toFixed(2)}x  ->  ${bad.length ? 'FAIL' : 'ok'}`);
    if (process.env.VERBOSE) rows.forEach(r => console.log('   ', r.padded ? 'PAD ' : '    ', r.src.padEnd(32), `${r.nw}x${r.nh}`.padEnd(10), 'shown', r.shown.padEnd(9), r.scale + 'x'));
    bad.forEach(b => console.log('   FAIL', b));
    failures += bad.length; await ctx.close();
  }
  await browser.close();
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
