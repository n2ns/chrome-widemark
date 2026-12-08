import { useBookmarksStore } from './bookmarks.ts';
import { useFolderStylesStore } from './folderStyles.ts';
import { useSettingsStore } from './settings.ts';
import { isFolderStyleStorageKey } from '../lib/folder-style-storage.ts';

// Wire Chrome events into the stores. Called once at app startup. Zustand
// actions have stable identity, so the bound references are valid listeners.
let initialized = false;

export function initChromeSubscriptions() {
  if (initialized) return;
  initialized = true;

  const bookmarks = useBookmarksStore.getState();

  chrome.bookmarks.onImportBegan.addListener(bookmarks.onImportBegan);
  chrome.bookmarks.onImportEnded.addListener(bookmarks.onImportEnded);
  chrome.bookmarks.onCreated.addListener(bookmarks.onBookmarkEvent);
  chrome.bookmarks.onRemoved.addListener(bookmarks.onBookmarkRemoved);
  chrome.bookmarks.onChanged.addListener(bookmarks.onBookmarkEvent);
  chrome.bookmarks.onMoved.addListener(bookmarks.onBookmarkEvent);
  chrome.bookmarks.onChildrenReordered.addListener(bookmarks.onBookmarkEvent);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      useSettingsStore.getState().applyExternalChanges(changes);
    }
    if (areaName === 'sync' && Object.keys(changes).some(isFolderStyleStorageKey)) {
      void useFolderStylesStore.getState().reload();
    }
  });
}
