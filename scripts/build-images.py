#!/usr/bin/env python3
"""Build the deployable images from the untouched downloads in _originals/.

* applies EXIF rotation, flattens transparency, saves progressive JPEG
* crops card/screenshot sources down to the portrait (CROPS)
* shrinks anything over MAX_SIDE on its long side (quality 82)
* writes public/assets/img/manifest.json: natural size and whether the image needs
  the .img-padded treatment (intrinsic short side < PAD_BELOW px)

Usage: python3 scripts/build-images.py
"""
import json, os, sys
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, DST = os.path.join(ROOT, '_originals'), os.path.join(ROOT, 'public', 'assets', 'img')
MAX_SIDE, PAD_BELOW, QUALITY = 1600, 450, 82
BG = (254, 251, 247)  # --paper, for flattening transparent PNGs

# original file -> deployed file
FILES = {
    'hero-ceremony.jpg': 'hero.jpg',
    'celebrant-tory.jpg': 'celebrant-tory.jpg', 'celebrant-sarah.jpg': 'celebrant-sarah.jpg',
    'celebrant-dee.jpg': 'celebrant-dee.jpg', 'celebrant-michael.jpg': 'celebrant-michael.jpg',
    'celebrant-pamela.jpg': 'celebrant-pamela.jpg', 'celebrant-melanie.jpg': 'celebrant-melanie.jpg',
    'celebrant-helena.jpg': 'celebrant-helena.jpg', 'celebrant-emma.png': 'celebrant-emma.jpg',
    'board-tory.jpg': 'board-tory.jpg', 'board-sarah.jpg': 'board-sarah.jpg',
    'board-gary.jpg': 'board-gary.jpg', 'board-sherry.jpg': 'board-sherry.jpg',
    'partner-burial-cloud.webp': 'partner-burial-cloud.jpg',
    'launch-film-poster.jpg': 'launch-film-poster.jpg',
    'supplier-joanne-banham.png': 'supplier-joanne-banham.jpg', 'supplier-queen-bee.jpg': 'supplier-queen-bee.jpg',
    'supplier-mjmakes.png': 'supplier-mjmakes.jpg', 'supplier-sugarspice.jpg': 'supplier-sugarspice.jpg',
    'supplier-burial-cloud.jpg': 'supplier-burial-cloud.jpg', 'supplier-afterstone.jpg': 'supplier-afterstone.jpg',
    'supplier-caroline-nixon.jpg': 'supplier-caroline-nixon.jpg',
    'supplier-cornwall-funerals.jpg': 'supplier-cornwall-funerals.jpg',
}

# Crop boxes (left, top, right, bottom) for sources that are screenshots/cards rather than portraits
CROPS = {
    # Tory's celebrant image is a Substack card ("My Why?"); keep only the portrait inside it
    'celebrant-tory.jpg': (80, 184, 1000, 1104),
}

os.makedirs(DST, exist_ok=True)
manifest = {}
for src, dst in FILES.items():
    im = Image.open(os.path.join(SRC, src)); im = ImageOps.exif_transpose(im)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA'); flat = Image.new('RGB', im.size, BG); flat.paste(im, mask=im.split()[3]); im = flat
    else:
        im = im.convert('RGB')
    note = ''
    if src in CROPS:
        im = im.crop(CROPS[src]); note = 'cropped '
    if max(im.size) > MAX_SIDE:
        k = MAX_SIDE / max(im.size); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); note += 'resized'
    im.save(os.path.join(DST, dst), 'JPEG', quality=QUALITY, optimize=True, progressive=True, subsampling='4:2:0')
    padded = min(im.size) < PAD_BELOW
    manifest[dst] = {'w': im.width, 'h': im.height, 'padded': padded}
    print('%-34s %4dx%-4d %s %s' % (dst, im.width, im.height, 'PADDED' if padded else '      ', note))

with open(os.path.join(DST, 'manifest.json'), 'w') as f:
    json.dump(manifest, f, indent=1, sort_keys=True)
print('wrote manifest for', len(manifest), 'images')
