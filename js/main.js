/* The Celebrant Co-operative Society — page behaviour (no dependencies) */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var header = document.querySelector('.site-header');

  /* ---- Sticky header: ivory background + hairline once the page scrolls ---- */
  function onScroll() {
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---- Mobile menu: full-screen forest overlay ---- */
  var toggle = document.querySelector('.menu-toggle');
  var menu = document.getElementById('mobile-menu');
  var toggleLabel = toggle.querySelector('.menu-toggle__label');
  var desktop = window.matchMedia('(min-width: 1240px)');
  var hideTimer;

  function menuFocusables() {
    return [toggle].concat(Array.prototype.slice.call(menu.querySelectorAll('a[href], button')));
  }

  function setMenu(open, returnFocus) {
    clearTimeout(hideTimer);
    toggle.setAttribute('aria-expanded', String(open));
    toggleLabel.textContent = open ? 'Close' : 'Menu';
    document.documentElement.classList.toggle('menu-open', open);
    if (open) {
      menu.hidden = false;
      /* force a reflow so the opening transition runs */
      void menu.offsetWidth;
      menu.classList.add('is-open');
      var first = menu.querySelector('a[href]');
      if (first) first.focus({ preventScroll: true });
    } else {
      menu.classList.remove('is-open');
      hideTimer = setTimeout(function () { menu.hidden = true; }, reduceMotion.matches ? 0 : 320);
      if (returnFocus) toggle.focus({ preventScroll: true });
    }
  }

  toggle.addEventListener('click', function () {
    setMenu(toggle.getAttribute('aria-expanded') !== 'true', false);
  });
  menu.addEventListener('click', function (e) {
    if (e.target.closest('a[href]')) setMenu(false, false);
  });
  document.addEventListener('keydown', function (e) {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    if (e.key === 'Escape') { setMenu(false, true); return; }
    if (e.key !== 'Tab') return;
    /* keep focus inside the open menu (toggle + menu links) */
    var items = menuFocusables();
    var first = items[0];
    var last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  function onDesktopChange(e) { if (e.matches) setMenu(false, false); }
  if (desktop.addEventListener) desktop.addEventListener('change', onDesktopChange);
  else if (desktop.addListener) desktop.addListener(onDesktopChange);

  /* ---- Fade-up on scroll ---- */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  function showAll() { reveals.forEach(function (el) { el.classList.add('is-visible'); }); }

  if (reduceMotion.matches || !('IntersectionObserver' in window)) {
    showAll();
  } else {
    /* stagger siblings that enter together (cards in a grid) */
    reveals.forEach(function (el) {
      var parent = el.parentElement;
      if (!parent || !/(^|\s)(celebrant-grid|supplier-grid|team-grid|video-grid|steps|benefits|principles)(\s|$)/.test(parent.className)) return;
      var index = Array.prototype.indexOf.call(parent.children, el);
      el.style.setProperty('--reveal-delay', Math.min(index, 5) * 70 + 'ms');
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    reveals.forEach(function (el) { io.observe(el); });
    var onMotionChange = function (e) { if (e.matches) showAll(); };
    if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', onMotionChange);
  }

  /* ---- Supplier filter tabs ---- */
  var filters = Array.prototype.slice.call(document.querySelectorAll('.filter'));
  var supplierItems = Array.prototype.slice.call(document.querySelectorAll('.supplier-grid__item'));
  var status = document.getElementById('supplier-status');

  function applyFilter(name) {
    var shown = 0;
    var label = 'all categories';
    filters.forEach(function (btn) {
      var active = btn.dataset.filter === name;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      if (active && name !== 'all') label = btn.textContent.trim();
    });
    supplierItems.forEach(function (item) {
      var match = name === 'all' || item.dataset.category === name;
      item.hidden = !match;
      if (match) { shown += 1; item.classList.add('is-visible'); }
    });
    if (status) status.textContent = 'Showing ' + shown + (shown === 1 ? ' supplier' : ' suppliers') + ' in ' + label + '.';
    /* on phones the cards are a swipeable row: start each filtered set from the left */
    var grid = document.getElementById('supplier-grid');
    if (grid) grid.scrollLeft = 0;
  }
  filters.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyFilter(btn.dataset.filter);
      /* keep the chosen tab in view inside the scrollable strip */
      var strip = btn.parentElement;
      if (strip && strip.scrollWidth > strip.clientWidth) {
        strip.scrollTo({ left: Math.max(0, btn.offsetLeft - strip.offsetLeft - 20), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      }
    });
  });
  /* footer links such as "Weddings" jump to the suppliers section with that filter applied */
  Array.prototype.forEach.call(document.querySelectorAll('[data-set-filter]'), function (link) {
    link.addEventListener('click', function () { applyFilter(link.dataset.setFilter); });
  });

  /* ---- Hero search: no directory back end yet, so take people to the listing ---- */
  var search = document.querySelector('.search');
  if (search) {
    search.addEventListener('submit', function (e) {
      e.preventDefault();
      var target = document.getElementById('directory');
      if (!target) return;
      target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
      var title = document.getElementById('directory-title');
      if (title) { title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true }); }
    });
  }

  /* ---- Mark the nav link for the section in view ---- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.site-nav__list a'));
  var sectionToNav = { directory: '#directory', how: '#coop', coop: '#coop', join: '#coop', launch: '#launch', suppliers: '#suppliers', partner: '#suppliers', team: '#team' };
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var href = sectionToNav[entry.target.id];
        navLinks.forEach(function (a) {
          if (a.getAttribute('href') === href) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(sectionToNav).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) spy.observe(el);
    });
    /* nothing is "current" while the hero is in view */
    var hero = document.querySelector('.s-hero');
    if (hero) new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) navLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
    }, { rootMargin: '-45% 0px -50% 0px' }).observe(hero);
  }
})();
