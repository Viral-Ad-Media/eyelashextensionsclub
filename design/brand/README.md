# Brand icon sources

Editable sources for the site's icons and share image. Not served by the site.

- `generate-svgs.py` writes the icon SVGs (gold closed-eye mark on ink `#1d1a17`, gold `#e8b923`).
- `small.svg` is the bold variant for 16–48 px (favicon.ico and `src/app/icon.svg`).
- `full.svg` → `public/icons/icon-192.png` / `icon-512.png`; `maskable.svg` → `icon-maskable-512.png`.
- `apple.svg` → `src/app/apple-icon.png` (180 px, square; iOS rounds the corners).
- `mark.svg` → `public/brand/icon.png` (transparent, cropped).
- `share.html` is rendered at 1200×630 to `src/app/opengraph-image.png` and `twitter-image.png`.

PNGs were rendered with headless Chromium (Playwright) and resized with Pillow.
