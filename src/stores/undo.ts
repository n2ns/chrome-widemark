import { create } from 'zustand';
import { withGlobalBookmarkMutation } from '../lib/bookmark-mutation-lock.ts';
import { assignStylesToTree, collectFolderIdentities } from '../lib/folder-style-assignment.ts';
import { relinkFolderStyleRecords } from '../lib/folder-style-storage.ts';
import { t } from '../lib/i18n.ts';
import type { MessageKey } from '../lib/message-catalog.ts';
import { restoreDeletedNode } from '../lib/undo-delete.ts';
import type { BookmarkNode, FolderStyleRecord } from '../types.ts';
import { useBookmarksStore } from './bookmarks.ts';
import { useFolderStylesStore } from './folderStyles.ts';
import { useModalStore } from './modal.ts';
import { useOperationsStore } from './operations.ts';

const UNDO_VISIBLE_MS = 30_000;

export interface DeletedEntry {
  /** What was deleted, as shown next to the Undo button. */
  label: string;
  /** Deleted subtrees in deletion order, each read just before its removal. */
  nodes: BookmarkNode[];
  /** Folder styles by folder ID, taken before the deletion. */
  styles: Map<string, FolderStyleRecord>;
}

// The last deletion, kept in memory only so it can be undone.
interface UndoStore {
  entry: DeletedEntry | null;
  undoneCount: number;
  offer: (entry: DeletedEntry) => void;
  dismiss: () => void;
  undo: () => Promise<void>;
}

let hideTimer: ReturnType<typeof setTimeout> | undefined;

export function currentFolderStyles(): Map<string, FolderStyleRecord> {
  return assignStylesToTree(useBookmarksStore.getState().tree, useFolderStylesStore.getState().styles);
}

// Styles are matched by creation time, which a recreated folder does not keep.
async function restoreFolderStyles(styles: Map<string, FolderStyleRecord>, folderIds: Map<string, string>) {
  const restored = [...folderIds].filter(([oldId]) => styles.has(oldId));
  if (restored.length === 0) return;
  const tree = await new Promise<BookmarkNode[]>((resolve, reject) => {
    chrome.bookmarks.getTree((nodes) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(nodes);
    });
  });
  const identities = new Map(collectFolderIdentities(tree).map((folder) => [folder.id, folder]));
  await relinkFolderStyleRecords(restored.flatMap(([oldId, newId]) => {
    const identity = identities.get(newId);
    return identity ? [{ record: styles.get(oldId)!, identity }] : [];
  }));
  await useFolderStylesStore.getState().reload();
}

export const useUndoStore = create<UndoStore>((set, get) => ({
  entry: null,
  undoneCount: 0,

  offer: (entry) => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => set({ entry: null }), UNDO_VISIBLE_MS);
    set({ entry });
  },

  dismiss: () => {
    clearTimeout(hideTimer);
    set({ entry: null });
  },

  undo: async () => {
    const entry = get().entry;
    const operations = useOperationsStore.getState();
    if (!entry || !operations.tryBeginMutation()) return;
    clearTimeout(hideTimer);
    const bookmarks = useBookmarksStore.getState();
    const remaining = [...entry.nodes];
    const folderIds = new Map<string, string>();
    let errorKey: MessageKey | null = null;

    bookmarks.beginBatch();
    try {
      await withGlobalBookmarkMutation(async () => {
        try {
          // Each index was read after the earlier deletions, so go backwards.
          while (remaining.length > 0) {
            const restored = await restoreDeletedNode(remaining[remaining.length - 1]!);
            restored.forEach((newId, oldId) => folderIds.set(oldId, newId));
            remaining.pop();
          }
        } catch {
          errorKey = 'common_bookmark_error';
        }
        try {
          await restoreFolderStyles(entry.styles, folderIds);
        } catch {
          errorKey ??= 'common_storage_error';
        }
      });
    } finally {
      bookmarks.endBatch();
      operations.finishMutation();
    }

    // What could not be restored stays on offer for another try.
    set((state) => ({
      entry: remaining.length > 0 ? { ...entry, nodes: remaining } : null,
      undoneCount: state.undoneCount + 1,
    }));
    if (useOperationsStore.getState().cleanupStatus === entry.label) operations.setCleanupStatus('');
    if (errorKey) {
      await useModalStore.getState().showInfoDialog({ title: t('common_error'), message: t(errorKey) });
    }
  },
}));
