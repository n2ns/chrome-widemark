import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useContextMenuStore } from '../stores/contextMenu.ts';
import { useModalStore } from '../stores/modal.ts';
import { useFolderStylesStore } from '../stores/folderStyles.ts';
import { useBookmarksStore } from '../stores/bookmarks.ts';
import { useOperationsStore } from '../stores/operations.ts';
import { computeSortedChildren, isPermanentFolder } from '../lib/bookmark-utils.ts';
import { assignStylesToTree, collectFolderIdentities } from '../lib/folder-style-assignment.ts';
import { loadFolderStyleRecords, saveFolderStyleRecord } from '../lib/folder-style-storage.ts';
import { formatNumber, t } from '../lib/i18n.ts';
import { withGlobalBookmarkMutation } from '../lib/bookmark-mutation-lock.ts';
import { folderUrls, OPEN_ALL_CONFIRM_COUNT, openInBackgroundTabs } from '../lib/bookmark-click.ts';
import { readBookmarkSubTree } from '../lib/undo-delete.ts';
import { currentFolderStyles, useUndoStore } from '../stores/undo.ts';
import type { BookmarkNode } from '../types.ts';

const ICON = {
  copyUrl:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
  openAll:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>',
  addBookmark:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path><line x1="12" y1="7" x2="12" y2="13"></line><line x1="9" y1="10" x2="15" y2="10"></line></svg>',
  addFolder:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>',
  sort:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h13"></path><path d="M3 12h9"></path><path d="M3 18h5"></path><path d="M18 6v12"></path><path d="M15 15l3 3 3-3"></path></svg>',
  edit:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>',
  del:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>',
  folderStyle:
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
};

interface ModalData {
  title?: string;
  url?: string;
  color?: string;
  icon?: string;
}

function readFreshBookmarkTree(): Promise<BookmarkNode[]> {
  return new Promise((resolve, reject) => {
    chrome.bookmarks.getTree((tree) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(tree);
    });
  });
}

function readBookmarkNode(id: string): Promise<BookmarkNode> {
  return new Promise((resolve, reject) => {
    chrome.bookmarks.get(id, (nodes) => {
      if (chrome.runtime.lastError || !nodes[0]) reject(new Error(chrome.runtime.lastError?.message ?? 'Bookmark not found'));
      else resolve(nodes[0]);
    });
  });
}

function runBookmarkCall(invoke: (done: () => void) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    invoke(() => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message ?? 'Bookmark update failed'));
      } else {
        resolve();
      }
    });
  });
}

function MenuItem({ svg, label, danger, onClick }: { svg: string; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" className={`menu-item${danger ? ' menu-item-danger' : ''}`} onClick={onClick}>
      <span dangerouslySetInnerHTML={{ __html: svg }} />
      {label}
    </button>
  );
}

export function ContextMenu() {
  const target = useContextMenuStore((s) => s.target);
  const x = useContextMenuStore((s) => s.x);
  const y = useContextMenuStore((s) => s.y);
  const close = useContextMenuStore((s) => s.close);
  const trigger = useContextMenuStore((s) => s.trigger);
  const mutationBusy = useOperationsStore((s) => s.bookmarkMutationBusy);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    if (!target || !menuRef.current) return;
    const margin = 8;
    const rect = menuRef.current.getBoundingClientRect();
    // The pointer, window and rect are in viewport pixels, but left/top are
    // scaled by the UI zoom on <html>. Chrome before 128 has no currentCSSZoom.
    const zoom = menuRef.current.currentCSSZoom ?? 1;
    setPosition({
      left: Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin)) / zoom,
      top: Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin)) / zoom,
    });
  }, [target, x, y, mutationBusy]);

  useEffect(() => {
    if (!target) return;
    const onClose = () => close();
    const frame = requestAnimationFrame(() => menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus());
    document.addEventListener('click', onClose);
    document.addEventListener('scroll', onClose, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('click', onClose);
      document.removeEventListener('scroll', onClose, true);
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [target, close, trigger]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      event.stopPropagation();
      const offset = event.key === 'ArrowDown' ? 1 : -1;
      items[(current + offset + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      event.stopPropagation();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      items[items.length - 1]?.focus();
    }
  };

  if (!target) return null;

  const isFolder = !target.url;
  const isManaged = Boolean(target.unmodifiable);
  if (isManaged && !isFolder) return null; // managed bookmark: no actions

  const isPermanent = isPermanentFolder(target);
  const restricted = isPermanent || isManaged;
  const showAdd = !isManaged && !mutationBusy;
  const showSort = isFolder && !isManaged && !mutationBusy;
  const showEdit = !restricted && !mutationBusy;
  const showDelete = !restricted && !mutationBusy;
  const showFolderStyle = isFolder && !mutationBusy;
  const openAllUrls = folderUrls(target);

  const openModal = useModalStore.getState().openCustomModal;
  const beginMutation = () => {
    const operations = useOperationsStore.getState();
    return operations.tryBeginMutation() ? operations : null;
  };

  const runMenuMutation = async (
    operations: ReturnType<typeof useOperationsStore.getState>,
    task: () => Promise<void>
  ) => {
    let failed = false;
    try {
      await withGlobalBookmarkMutation(task);
    } catch {
      failed = true;
    } finally {
      operations.finishMutation();
    }
    if (failed) {
      await useModalStore.getState().showInfoDialog({
        title: t('common_error'),
        message: t('common_bookmark_error'),
      });
    }
  };

  const copyUrl = async () => {
    close();
    try {
      await navigator.clipboard.writeText(target.url!);
    } catch {
      await useModalStore.getState().showInfoDialog({
        title: t('common_error'),
        message: t('context_copy_url_failed'),
      });
    }
  };

  const openAll = async () => {
    close();
    if (openAllUrls.length >= OPEN_ALL_CONFIRM_COUNT) {
      const ok = await useModalStore.getState().showConfirmDialog({
        title: t('context_open_all'),
        message: t('context_open_all_message', formatNumber(openAllUrls.length)),
        confirmLabel: t('common_open'),
      });
      if (!ok) return;
    }
    openInBackgroundTabs(openAllUrls);
  };

  const addBookmark = async () => {
    close();
    const data = (await openModal({ title: t('context_add_bookmark'), mode: 'input', showFields: ['title', 'url'], fieldsVal: { title: '', url: 'https://' } })) as ModalData | false;
    if (!data) return;
    const operations = beginMutation();
    if (!operations) return;
    await runMenuMutation(operations, async () => {
      const latestTarget = await readBookmarkNode(target.id);
      const parentId = latestTarget.url ? latestTarget.parentId || '1' : latestTarget.id;
      await runBookmarkCall((done) => chrome.bookmarks.create({ parentId, title: data.title, url: data.url }, done));
    });
  };

  const addFolder = async () => {
    close();
    const data = (await openModal({ title: t('context_add_folder'), mode: 'input', showFields: ['title'], fieldsVal: { title: '' } })) as ModalData | false;
    if (!data) return;
    const operations = beginMutation();
    if (!operations) return;
    await runMenuMutation(operations, async () => {
      const latestTarget = await readBookmarkNode(target.id);
      const parentId = latestTarget.url ? latestTarget.parentId || '1' : latestTarget.id;
      await runBookmarkCall((done) => chrome.bookmarks.create({ parentId, title: data.title }, done));
    });
  };

  const sort = async () => {
    close();
    const ok = await openModal({
      title: t('context_sort_by_name'),
      message: t('context_sort_message', target.title || t('context_this_folder')),
      mode: 'confirm',
      submitLabel: t('common_sort'),
    });
    if (!ok) return;
    const operations = beginMutation();
    if (!operations) return;
    await runMenuMutation(operations, () => new Promise<void>((resolve, reject) => {
      const store = useBookmarksStore.getState();
      chrome.bookmarks.getChildren(target.id, (children) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message ?? 'Unable to load children'));
          return;
        }
        const sorted = computeSortedChildren(children || []);
        store.beginBatch();
        let index = 0;
        let moveError: Error | null = null;
        const moveNext = () => {
          if (index >= sorted.length) {
            store.endBatch();
            if (moveError) reject(moveError);
            else resolve();
            return;
          }
          chrome.bookmarks.move(sorted[index]!.id, { parentId: target.id, index }, () => {
            if (chrome.runtime.lastError && !moveError) {
              moveError = new Error(chrome.runtime.lastError.message ?? 'Move failed');
            }
            index += 1;
            moveNext();
          });
        };
        moveNext();
      });
    }));
  };

  const edit = async () => {
    close();
    if (target.url) {
      const data = (await openModal({ title: t('context_edit_bookmark'), mode: 'input', showFields: ['title', 'url'], fieldsVal: { title: target.title, url: target.url } })) as ModalData | false;
      if (!data) return;
      const operations = beginMutation();
      if (!operations) return;
      await runMenuMutation(operations, () => runBookmarkCall((done) => {
        chrome.bookmarks.update(target.id, {
          title: data.title,
          ...(data.url !== target.url ? { url: data.url } : {}),
        }, done);
      }));
      return;
    }
    const data = (await openModal({ title: t('context_rename_folder'), mode: 'input', showFields: ['title'], fieldsVal: { title: target.title } })) as ModalData | false;
    if (!data) return;
    const operations = beginMutation();
    if (!operations) return;
    await runMenuMutation(operations, () => runBookmarkCall((done) => {
      chrome.bookmarks.update(target.id, { title: data.title }, done);
    }));
  };

  const del = async () => {
    close();
    const message = t(target.url ? 'context_delete_bookmark_message' : 'context_delete_folder_message', target.title);
    const ok = await openModal({ title: t('context_delete_confirmation'), message, mode: 'confirm', submitLabel: t('common_delete'), danger: true });
    if (!ok) return;
    const operations = beginMutation();
    if (!operations) return;
    const styles = currentFolderStyles();
    await runMenuMutation(operations, async () => {
      const node = await readBookmarkSubTree(target.id);
      await runBookmarkCall((done) => {
        if (target.url) chrome.bookmarks.remove(target.id, done);
        else chrome.bookmarks.removeTree(target.id, done);
      });
      useUndoStore.getState().offer({
        label: t('undo_deleted', node.title || node.url || t('search_folder')),
        nodes: [node],
        styles,
      });
    });
  };

  const folderStyle = async () => {
    close();
    const tree = useBookmarksStore.getState().tree;
    const styles = useFolderStylesStore.getState().styles;
    const record = assignStylesToTree(tree, styles).get(target.id) ?? null;
    const current = record ? { color: record.color || '', icon: record.icon || 'default' } : { color: '', icon: 'default' };
    const data = (await openModal({ title: t('context_folder_style'), mode: 'input', showFields: ['folderStyle'], fieldsVal: current })) as ModalData | false;
    if (!data) return;
    const operations = beginMutation();
    if (!operations) return;
    let unableToLoadFolder = false;
    try {
      await withGlobalBookmarkMutation(async () => {
        let latestTree: BookmarkNode[];
        try {
          latestTree = await readFreshBookmarkTree();
        } catch {
          unableToLoadFolder = true;
          throw new Error('Unable to load bookmark tree');
        }
        const latestIdentities = collectFolderIdentities(latestTree);
        const latestIdentity = latestIdentities.find((folder) => folder.id === target.id);
        if (!latestIdentity) {
          unableToLoadFolder = true;
          throw new Error('Folder no longer exists');
        }
        // Re-read inside the mutation lock so the edit uses the latest local
        // bookmark and style snapshot.
        const latestStyles = await loadFolderStyleRecords();
        const latestRecord = assignStylesToTree(latestTree, latestStyles).get(target.id) ?? null;
        const saved = await saveFolderStyleRecord(
          latestRecord,
          latestIdentity,
          { color: data.color, icon: data.icon }
        );
        const next = latestStyles.filter((item) => item !== latestRecord);
        if (saved) next.push(saved);
        useFolderStylesStore.getState().setStyles(next);
      });
      void useFolderStylesStore.getState().reload();
    } catch {
      await useModalStore.getState().showInfoDialog({
        title: t('common_error'),
        message: t(unableToLoadFolder ? 'actions_unable_load' : 'common_storage_error'),
      });
    } finally {
      operations.finishMutation();
    }
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={target.title || t('common_bookmarks')}
      className="context-menu"
      style={{ top: position.top, left: position.left }}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={onMenuKeyDown}
    >
      {openAllUrls.length > 0 && <MenuItem svg={ICON.openAll} label={`${t('context_open_all')} (${formatNumber(openAllUrls.length)})`} onClick={openAll} />}
      {!isFolder && <MenuItem svg={ICON.copyUrl} label={t('context_copy_url')} onClick={copyUrl} />}
      {(!isFolder || openAllUrls.length > 0) && showAdd && <div className="menu-separator" />}
      {showAdd && <MenuItem svg={ICON.addBookmark} label={t('context_add_bookmark')} onClick={addBookmark} />}
      {showAdd && <MenuItem svg={ICON.addFolder} label={t('context_add_folder')} onClick={addFolder} />}
      {showSort && <MenuItem svg={ICON.sort} label={t('context_sort_by_name')} onClick={sort} />}
      {(showEdit || showDelete) && <div className="menu-separator" />}
      {showEdit && <MenuItem svg={ICON.edit} label={t('context_rename_edit')} onClick={edit} />}
      {showDelete && <MenuItem svg={ICON.del} label={t('common_delete')} danger onClick={del} />}
      {showFolderStyle && <div className="menu-separator folder-style-sep" />}
      {showFolderStyle && <MenuItem svg={ICON.folderStyle} label={t('context_folder_style')} onClick={folderStyle} />}
    </div>,
    document.body
  );
}
