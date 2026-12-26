# WideMark

Browse, search and organize bookmarks in the side panel without leaving the page you’re reading. WideMark works with your existing Chrome bookmarks and requires **Chrome 116 or later**.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/jmagjbdffihnegmhhpfdffceapdhlldh?style=flat&label=Chrome%20Web%20Store&color=007ec6)](https://chromewebstore.google.com/detail/widemark/jmagjbdffihnegmhhpfdffceapdhlldh)
[![Users](https://img.shields.io/chrome-web-store/users/jmagjbdffihnegmhhpfdffceapdhlldh?style=flat&label=Users&color=2ea44f)](https://chromewebstore.google.com/detail/widemark/jmagjbdffihnegmhhpfdffceapdhlldh)
[![CI](https://img.shields.io/github/actions/workflow/status/n2ns/chrome-widemark/ci.yml?branch=main&style=flat&label=CI)](https://github.com/n2ns/chrome-widemark/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/n2ns/chrome-widemark?style=flat&label=License&color=64748b)](https://github.com/n2ns/chrome-widemark/blob/main/LICENSE)
[![Stars](https://img.shields.io/github/stars/n2ns/chrome-widemark?style=flat&label=Stars&color=e3b341&logo=github)](#-star-history)

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/widemark-bookmark-side-pa/jmagjbdffihnegmhhpfdffceapdhlldh) · [Manual installation](#install-manually-download-from-github) · [Privacy](#privacy-and-permissions)

## Find a bookmark

1. Press `Alt+B` to open WideMark.
2. Press `/` and type part of a bookmark title or URL. Each match shows its folder path.
3. Select **Show in folder** to expand the tree and locate the original bookmark.

<img src="docs/images/side-panel.png" alt="WideMark side panel showing a bookmark tree with styled folders" width="380">

⭐ If WideMark helps you find a bookmark faster, [star WideMark on GitHub](https://github.com/n2ns/chrome-widemark).

## Features

- Browse the full bookmark tree — Bookmarks Bar plus Other/Mobile Bookmarks — in Chrome's side panel.
- Search bookmarks and folders with multiple keywords across bookmark titles and URLs, or folder names. Results show their folder paths; use “Show in folder” to expand the original location and focus the item.
- Open bookmarks in the current tab, a foreground tab, or a background tab (middle-click supported).
- Open all bookmarks directly inside a folder in background tabs from the right-click menu; opening 15 or more asks first.
- Copy a bookmark's URL from the right-click menu.
- Create, edit, delete, reorder, and move bookmarks.
- Undo a deletion within 30 seconds: folders come back with their contents, position, colors, and icons.
- Sort a folder's contents by name from the right-click menu.
- See a collapsible Recently Added section at the top of the tree.
- Navigate with the keyboard: Alt+B opens the panel, arrow keys walk the tree, `/` focuses search.
- Customize folder colors and icons.
- Adjust theme, font size, row spacing, and UI zoom.
- Find duplicate bookmarks locally, by exact URL or by shared domain.
- Clean up locally: delete empty folders and merge same-named sibling folders.

<p align="center">
  <img src="store-assets/screenshot-02-search.png" alt="Search results showing matching bookmarks and their folder paths" width="49%">
  <img src="store-assets/screenshot-04-duplicates-undo.png" alt="Duplicate URL groups and the Undo action after deleting a bookmark" width="49%">
</p>

## Install manually (download from GitHub)

Use this if you cannot use the Chrome Web Store, or want a specific version. A manually installed copy works the same, but it does not update itself.

**Before you switch installation methods**, note your theme, layout and folder styles. Chrome treats the store and manual copies as the same extension. Removing the store copy first also removes WideMark’s saved settings.

**Install**

1. Open the [Releases page](https://github.com/n2ns/chrome-widemark/releases) and, under **Assets** of the latest release, download `widemark-v<version>.zip`.
2. Unzip it into a folder you will keep, for example `Documents\WideMark` on Windows or `~/WideMark` on macOS and Linux. Chrome loads the extension from this folder every time it starts, so do not delete, move, or rename it.
3. In Chrome, open `chrome://extensions` (type it into the address bar).
4. Turn on **Developer mode** with the switch in the top-right corner.
5. Click **Load unpacked** and select the unzipped folder: the one that directly contains `manifest.json`.
6. Pin it: click the puzzle-piece icon in Chrome's toolbar, then the pin next to WideMark.

**Update**

1. Download the newer `widemark-v<version>.zip` from the Releases page.
2. Replace the files in your existing folder with the new ones. Make sure they end up in that same folder, not in a new one next to it:
   - Windows: right-click the zip, choose **Extract All…**, and set the destination to your existing folder. Confirm replacing the files.
   - macOS: double-clicking the zip creates a new folder next to it. Open that folder, select all its files, and drag them into your existing folder, choosing **Replace**.
   - Linux: run `unzip -o widemark-v1.4.0.zip -d "$HOME/widemark"` with the downloaded filename and your existing extension directory.
3. On `chrome://extensions`, click the reload arrow on the WideMark card.

WideMark keeps the same identity and settings wherever its folder is, but loading one folder and updating it in place keeps things simple.

**Remove**

On `chrome://extensions`, click **Remove** on the WideMark card. You can then delete the folder.

## Privacy And Permissions

WideMark uses only the permissions needed for bookmark-side-panel behavior:

```json
[
  "sidePanel",
  "bookmarks",
  "storage",
  "favicon"
]
```

It does not declare `host_permissions`. WideMark does not collect, track, or sell user data, and no data is sent to developer-operated servers. Bookmark browsing and duplicate checks are processed locally in Chrome. Folder style metadata is stored in Chrome Sync so those styles can follow the user's Chrome profile.

See [PRIVACY.md](PRIVACY.md) for the privacy policy.

## Development

Install dependencies with Node.js 24 or later and npm.

```bash
npm install
```

Run checks:

```bash
npm run check
npm test
```

Build the unpacked extension:

```bash
npm run build
```

Optional WSL sync for testing in Windows Chrome. Set `WINDOWS_ARTIFACTS_PATH` in `.env` to a dedicated build directory. **This command deletes everything in the target directory before copying the new build.**

```bash
npm run build:sync
```

Create a Chrome Web Store upload package:

```bash
npm run package
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for details.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Development](docs/DEVELOPMENT.md)
- [Publishing](docs/PUBLISHING.md)
- [References](docs/REFERENCES.md)
- [Web Link Drag and Drop](docs/WEB_LINK_DRAG_DROP.md)

## Project Layout

Built with React 19 + TypeScript, bundled by Vite (`@crxjs/vite-plugin`); UI
state in Zustand; bookmark logic is framework-agnostic and unit-tested.

```text
chrome-widemark/
├── manifest.json
├── vite.config.ts           # Vite + @crxjs build
├── tsconfig.json            # type-check only (Vite bundles)
├── src/
│   ├── background.ts        # MV3 service worker
│   ├── sidepanel.html       # React entry (#root + main.tsx)
│   ├── main.tsx  ·  App.tsx  ·  sidepanel.css
│   ├── components/          # React components
│   ├── stores/              # Zustand stores
│   ├── hooks/               # settings apply / keyboard / drag
│   ├── lib/                 # framework-agnostic bookmark logic
│   ├── types.d.ts
│   └── styles/
├── build/                   # Vite output, git-ignored (Load unpacked here)
├── icons/  ·  store-assets/  ·  design/
├── scripts/  ·  test/  ·  docs/
```

## Status

See [TODO.md](TODO.md) for the current follow-up list.

## More from N2NS Lab

- [Slopster](https://github.com/n2ns/chrome-slopster) — Translate posts and draft replies for review on Reddit, X and Facebook.

## ⭐ Star History

<a href="https://www.star-history.com/#n2ns/chrome-widemark&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=n2ns/chrome-widemark&amp;type=Date&amp;theme=dark">
    <img src="https://api.star-history.com/svg?repos=n2ns/chrome-widemark&amp;type=Date" alt="WideMark Star History" width="100%">
  </picture>
</a>

## License

Licensed under the [Apache License, Version 2.0](LICENSE).

---

Built by [N2NS Lab](https://n2ns.com).
