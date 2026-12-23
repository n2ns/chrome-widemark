# WideMark Store Assets

Chrome Web Store assets for WideMark.

## Files

Screenshots, captured from the real extension with sample bookmarks (1280x800), in store order:

- `screenshot-01-main-side-panel.png`
- `screenshot-02-search.png`
- `screenshot-03-open-all.png`
- `screenshot-04-duplicates-undo.png`
- `screenshot-05-themes.png`

Promo tiles, drawn by script, with their SVG sources alongside:

- `promo-small-440x280.png` - 440x280
- `promo-marquee-1400x560.png` - 1400x560

## Regenerate

Screenshots, together with `docs/images/side-panel.png` for the README. This builds the extension first, needs network access for the bookmark icons, and uses a throwaway profile:

```bash
CHROME_PATH=/path/to/chromium npm run assets:screenshots
```

`CHROME_PATH` must be Chromium or Chrome for Testing; branded Chrome ignores `--load-extension`.

Promo tiles (needs ImageMagick and `rsvg-convert`):

```bash
npm run assets:store
```
