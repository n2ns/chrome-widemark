# Publishing

## Chrome Web Store Draft

### Product Name

WideMark: Bookmark Side Panel

### Short Description

A compact bookmark manager in Chrome's side panel. Browse, search, organize, style folders, and find duplicates locally.

### Long Description

WideMark is a lightweight bookmark manager for Chrome's side panel. It keeps bookmarks visible beside the current tab, so users can browse, search, organize, and clean up their bookmarks without opening Chrome's full bookmark manager.

Key features:

- Browse the full bookmark tree — Bookmarks Bar plus Other and Mobile Bookmarks — in a persistent Chrome side panel.
- Search bookmarks with multiple keywords across titles and URLs, and find folders by name.
- See folder paths in search results and use "Show in folder" to expand and focus the original location.
- Open bookmarks in the current tab, a foreground tab, or a background tab (middle-click supported).
- Create, edit, delete, reorder, sort, and move bookmarks.
- Keyboard support: Alt+B opens the panel, arrow keys navigate, "/" focuses search.
- Recently Added section at the top of the tree.
- Customize folder colors and icons; their metadata is synced by Chrome Sync.
- Adjust theme, font size, row spacing, and UI zoom.
- Find duplicate bookmarks locally (exact URL or same domain) without visiting bookmarked websites.
- Delete empty folders and merge same-named sibling folders locally.

WideMark keeps the permission model narrow. It uses Chrome bookmark, storage, side panel, and favicon APIs. It does not request website host permissions and does not scan web pages.

## Permissions Explanation

- `sidePanel`: shows WideMark in Chrome's side panel.
- `bookmarks`: reads and manages bookmarks at the user's request.
- `storage`: saves display, behavior, and folder style settings.
- `favicon`: displays bookmark icons through Chrome's Manifest V3 favicon endpoint.

WideMark does not declare `host_permissions`.

## Privacy Summary

WideMark processes bookmark data locally in the browser. Folder style metadata (folder title, display path, creation timestamp, color, and icon) is stored in Chrome Sync so styles can follow the user's Chrome profile. No data is sent to the developer's servers. WideMark does not sell or use bookmark data for advertising, profiling, analytics, or unrelated purposes.

Use [the hosted WideMark privacy policy](https://n2ns.com/projects/widemark/privacy) in the Chrome Web Store Developer Dashboard. Keep the public page in sync with [PRIVACY.md](../PRIVACY.md).

## Support Links

- N2NS Lab: https://n2ns.com
- WideMark: https://n2ns.com/projects/widemark

## Checklist

- Run `npm run package`.
- Inspect the package with `unzip -l dist/widemark-v<version>.zip`.
- Upload `dist/widemark-v<version>.zip` to the Chrome Web Store.
- Fill the store listing fields from the draft above.
- Capture Chrome Web Store screenshots.
- Verify that the privacy policy URL under Privacy practices opens the current WideMark policy.
- Complete the privacy practices form.
- Verify the packaged extension contains only the generated runtime files: `manifest.json`, `src/`, `assets/`, `icons/`, `service-worker-loader.js`, and `_locales/`.
- The tag workflow uploads with Chrome Web Store API v2 and the shared n2ns service account. It needs `EXTENSION_ID` (repository secret) plus the n2ns organization secrets `CWS_PUBLISHER_ID`, `CWS_SERVICE_ACCOUNT_CLIENT_EMAIL`, and `CWS_SERVICE_ACCOUNT_PRIVATE_KEY` (the service account must be added to the publisher in the Developer Dashboard). Pushing a `v*` tag runs the workflow in the `chrome-web-store` environment and publishes without manual approval. The same workflow also attaches `dist/widemark-v<version>.zip` to a GitHub Release for the tag (notes: this version's CHANGELOG section with relative links made absolute, plus manual install steps), so users can install by hand as described in the README. The release is created as a draft and published only after the Chrome Web Store upload succeeds; re-running the workflow refreshes the zip and notes. If the store upload succeeded but publishing the release failed, a re-run cannot help (the store refuses the same version twice); publish the draft by hand with `gh release edit v<version> --draft=false`. Releases before v1.2.0 have no GitHub Release; v1.2.0 was attached by hand from the tagged source.
- Reload the unpacked extension and manually test browsing (including Other Bookmarks), search, drag/drop, sorting, settings, duplicate checks, cleanup actions, and keyboard navigation.
