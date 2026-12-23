# Publishing

## Chrome Web Store Draft

### Product Name

WideMark: Bookmark Side Panel

### Short Description

A compact bookmark manager in Chrome's side panel. Browse, search, organize, style folders, and find duplicates locally.

### Long Description

This is the full text of the Description field. Paste it as is; the store shows it as plain text.

```text
WideMark is a lightweight bookmark manager for Chrome's side panel. It keeps your bookmarks visible beside the current tab, so you can browse, search, save links, organize, and clean up your bookmarks without opening Chrome's full bookmark manager.

Key features:

- Browse your full bookmark tree — Bookmarks Bar plus Other and Mobile Bookmarks — in a persistent Chrome side panel.
- Search with multiple keywords across bookmark titles and URLs, or find folders by name. Results show the folder path, and "Show in folder" takes you to the original location.
- Open bookmarks in the current tab, a foreground tab, or a background tab (middle-click supported).
- Open all bookmarks in a folder at once in background tabs. WideMark asks first when there are 15 or more.
- Copy a bookmark's URL from the right-click menu.
- Create, edit, delete, reorder, and move bookmarks.
- Undo a deletion within 30 seconds. Folders come back with their contents, position, colors, and icons.
- Sort a folder's contents by name from the right-click menu.
- See a Recently Added section at the top of the tree.
- Navigate with the keyboard: Alt+B opens the panel, arrow keys walk the tree, "/" focuses search.
- Drag and drop bookmarks and folders to keep your structure tidy.
- Drag webpage links into the side panel to save them as bookmarks.
- Customize folder colors and icons, synced across your devices.
- Adjust theme, font size, row spacing, and UI zoom.
- Find duplicate bookmarks locally, by exact URL or by shared domain.
- Clean up locally: delete empty folders and merge same-named sibling folders.

Privacy-conscious by design:

- No website host permissions.
- No user data collection or tracking.
- No fetching or visiting bookmarked websites.
- No account required.
- No data sent to our servers.
- Searches, duplicate checks, and cleanup actions run locally in your browser. The only data WideMark itself syncs is folder styles (each styled folder's name, path, creation time, color, and icon), through your own Chrome Sync.

WideMark focuses on one job: making Chrome bookmarks easier to use from a compact, practical side panel.
```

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
- Push the `v<version>` tag to upload the package and submit it for review (see the tag workflow below); do not upload the zip by hand.
- The workflow does not change the store listing text or images. When features change, update the draft above, paste it into the Store listing tab of the Developer Dashboard, and submit the item again. A submission that is still pending review must be approved or [cancelled](https://developer.chrome.com/docs/webstore/cancel-review) before the listing can be edited.
- The Description field is stored separately for each locale, and all 10 locales hold the same English text. Paste the new text into every locale (the language list at the top of the tab); changing the default one does not update the others. The screenshots are global and need replacing only once.
- When the interface has changed, recapture the screenshots (see [store-assets/README.md](../store-assets/README.md)) and replace them in the Store listing tab, in file-name order.
- Verify that the privacy policy URL under Privacy practices opens the current WideMark policy.
- Complete the privacy practices form.
- Verify the packaged extension contains only the generated runtime files: `manifest.json`, `src/`, `assets/`, `icons/`, `service-worker-loader.js`, and `_locales/`.
- The tag workflow uploads with Chrome Web Store API v2 and the shared n2ns service account. It needs `EXTENSION_ID` (repository secret) plus the n2ns organization secrets `CWS_PUBLISHER_ID`, `CWS_SERVICE_ACCOUNT_CLIENT_EMAIL`, and `CWS_SERVICE_ACCOUNT_PRIVATE_KEY` (the service account must be added to the publisher in the Developer Dashboard). Pushing a `v*` tag runs the workflow in the `chrome-web-store` environment and publishes without manual approval. The same workflow also attaches `dist/widemark-v<version>.zip` to a GitHub Release for the tag (notes: this version's CHANGELOG section with relative links made absolute, plus manual install steps), so users can install by hand as described in the README. The release is created as a draft and published only after the Chrome Web Store upload succeeds; re-running the workflow refreshes the zip and notes. If the store upload succeeded but publishing the release failed, a re-run cannot help (the store refuses the same version twice); publish the draft by hand with `gh release edit v<version> --draft=false`. Releases before v1.2.0 have no GitHub Release; v1.2.0 was attached by hand from the tagged source.
- Reload the unpacked extension and manually test browsing (including Other Bookmarks), search, drag/drop, sorting, settings, duplicate checks, cleanup actions, and keyboard navigation.
