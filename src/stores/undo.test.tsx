import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ActionsView } from '../components/ActionsView.tsx';
import { ContextMenu } from '../components/ContextMenu.tsx';
import { ModalHost } from '../components/ModalHost.tsx';
import { UndoBar } from '../components/UndoBar.tsx';
import { loadFolderStyleRecords } from '../lib/folder-style-storage.ts';
import type { BookmarkNode, FolderStyleRecord } from '../types.ts';
import { useBookmarksStore } from './bookmarks.ts';
import { useContextMenuStore } from './contextMenu.ts';
import { useFolderStylesStore } from './folderStyles.ts';
import { useModalStore } from './modal.ts';
import { useOperationsStore } from './operations.ts';
import { useUndoStore } from './undo.ts';

type Spec = [title: string, content?: string | Spec[]];

// An in-memory chrome.bookmarks that, like Chrome, gives every created node a
// new ID and creation time and rejects unknown parents.
let root: BookmarkNode;
let nextId: number;
let failCreate: (title: string) => boolean;
let sync: Record<string, unknown>;

function find(id: string, node: BookmarkNode = root): BookmarkNode | undefined {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = find(id, child);
    if (found) return found;
  }
  return undefined;
}

function reindex(parent: BookmarkNode) {
  parent.children!.forEach((child, index) => Object.assign(child, { index, parentId: parent.id }));
}

function insert(parent: BookmarkNode, [title, content]: Spec, index = parent.children!.length): BookmarkNode {
  const id = String(nextId++);
  const node = {
    id, title, dateAdded: 1000 + Number(id),
    ...(typeof content === 'string' ? { url: content } : { children: [] }),
  } as unknown as BookmarkNode;
  parent.children!.splice(index, 0, node);
  reindex(parent);
  if (Array.isArray(content)) content.forEach((child) => insert(node, child));
  return node;
}

function shape(node: BookmarkNode): unknown {
  return node.url ? node.title : { [node.title]: node.children!.map(shape) };
}

const bar = () => find('1')!;
const byTitle = (title: string) => {
  const walk = (node: BookmarkNode): BookmarkNode | undefined =>
    node.title === title ? node : (node.children ?? []).map(walk).find(Boolean);
  return walk(root)!;
};

function setup(items: Spec[]) {
  nextId = 10;
  root = { id: '0', title: '', children: [{ id: '1', title: 'Bookmarks Bar', parentId: '0', children: [] }] } as unknown as BookmarkNode;
  items.forEach((item) => insert(bar(), item));
  useBookmarksStore.setState({ tree: structuredClone([root]) });
}

beforeEach(() => {
  failCreate = () => false;
  sync = {};
  const runtime: { lastError?: { message: string } } = {};
  const reply = <T,>(cb: ((value: T) => void) | undefined, value: T, error?: string) => {
    runtime.lastError = error ? { message: error } : undefined;
    cb?.(value);
    runtime.lastError = undefined;
  };
  const detach = (id: string, recursive: boolean, cb?: () => void) => {
    const node = find(id);
    if (!node || (!recursive && node.children?.length)) return reply(cb, undefined, 'Cannot remove');
    const parent = find(node.parentId!)!;
    parent.children = parent.children!.filter((child) => child !== node);
    reindex(parent);
    return reply(cb, undefined);
  };
  vi.stubGlobal('chrome', {
    runtime,
    bookmarks: {
      getTree: (cb: (nodes: BookmarkNode[]) => void) => reply(cb, structuredClone([root])),
      getRecent: (_count: number, cb: (nodes: BookmarkNode[]) => void) => reply(cb, []),
      getSubTree: (id: string, cb: (nodes: BookmarkNode[]) => void) =>
        find(id) ? reply(cb, structuredClone([find(id)!])) : reply(cb, [], 'Not found'),
      getChildren: (id: string, cb: (nodes: BookmarkNode[]) => void) =>
        find(id) ? reply(cb, structuredClone(find(id)!.children!)) : reply(cb, [], 'Not found'),
      remove: (id: string, cb?: () => void) => detach(id, false, cb),
      removeTree: (id: string, cb?: () => void) => detach(id, true, cb),
      create: (details: { parentId: string; index?: number; title: string; url?: string }, cb?: (node?: BookmarkNode) => void) => {
        const parent = find(details.parentId);
        if (!parent || failCreate(details.title) || (details.index ?? 0) > parent.children!.length) {
          reply(cb, undefined, 'Cannot create');
          return;
        }
        reply(cb, structuredClone(insert(parent, [details.title, details.url], details.index)));
      },
    },
    storage: { sync: {
      get: (_keys: unknown, cb: (data: object) => void) => reply(cb, structuredClone(sync)),
      set: (updates: object, cb: () => void) => { Object.assign(sync, structuredClone(updates)); reply(cb, undefined); },
      remove: (keys: string[], cb: () => void) => { keys.forEach((key) => delete sync[key]); reply(cb, undefined); },
    } },
  });
  useContextMenuStore.setState({ target: null });
  useModalStore.setState({ active: null });
  useOperationsStore.setState({ bookmarkMutationBusy: false, cleanupBusy: false, cleanupStatus: '' });
  useFolderStylesStore.setState({ styles: [] });
  useBookmarksStore.setState({ batchDepth: 0 });
  useUndoStore.getState().dismiss();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderPanel(view?: 'actions') {
  render(
    <>
      {view && <ActionsView />}
      <UndoBar />
      <ContextMenu />
      <ModalHost />
    </>
  );
}

async function deleteFromMenu(title: string) {
  act(() => useContextMenuStore.getState().open(byTitle(title), 0, 0));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
  await screen.findByText(`Deleted “${title}”.`);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled());
}

const NESTED: Spec[] = [
  ['First', 'https://first.example/'],
  ['Work', [['Docs', 'https://docs.example/'], ['Inner', [['Deep', 'https://deep.example/']]], ['Mail', 'https://mail.example/']]],
  ['Last', 'https://last.example/'],
];

describe('undoing a deletion', () => {
  it('restores a folder with its nested contents and order at its old position', async () => {
    setup(NESTED);
    const before = shape(root);
    renderPanel();
    await deleteFromMenu('Work');
    expect(shape(root)).toEqual({ '': [{ 'Bookmarks Bar': ['First', 'Last'] }] });

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument());
    expect(shape(root)).toEqual(before);
    expect(shape(useBookmarksStore.getState().tree[0]!)).toEqual(before);
    expect(useOperationsStore.getState().bookmarkMutationBusy).toBe(false);
  });

  it('keeps folder colors and icons on the recreated folders', async () => {
    setup(NESTED);
    const record = (title: string, path: string[], color: string): FolderStyleRecord =>
      ({ dateAdded: byTitle(title).dateAdded, title, path, color, icon: 'star' });
    sync.folderStyles = [record('Work', ['Work'], '#ef4444'), record('Inner', ['Work', 'Inner'], '#3b82f6')];
    useFolderStylesStore.setState({ styles: await loadFolderStyleRecords() });
    const oldDates = [byTitle('Work').dateAdded, byTitle('Inner').dateAdded];
    renderPanel();
    await deleteFromMenu('Work');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument());

    expect([byTitle('Work').dateAdded, byTitle('Inner').dateAdded]).not.toEqual(oldDates);
    expect(await loadFolderStyleRecords()).toEqual([
      record('Work', ['Work'], '#ef4444'),
      record('Inner', ['Work', 'Inner'], '#3b82f6'),
    ]);
    expect(useFolderStylesStore.getState().styles).toHaveLength(2);
  });

  it('rolls back a failed restore and can be retried without duplicates', async () => {
    setup(NESTED);
    const before = shape(root);
    renderPanel();
    await deleteFromMenu('Work');
    failCreate = (title) => title === 'Mail';
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    expect(shape(root)).toEqual({ '': [{ 'Bookmarks Bar': ['First', 'Last'] }] });

    failCreate = () => false;
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(shape(root)).toEqual(before));
  });

  it('restores every folder removed by Empty Folders to its old position', async () => {
    setup([['E1', []], ['Keep', 'https://keep.example/'], ['E2', [['E3', []]]], ['E4', []]]);
    const before = shape(root);
    renderPanel('actions');
    fireEvent.click(screen.getByText('Empty Folders'));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(shape(root)).toEqual(before));
    await waitFor(() => expect(screen.queryByText('Removed 3 empty folders.')).not.toBeInTheDocument());
  });

  it('restores a deleted duplicate and lists it again', async () => {
    setup([['Copy A', 'https://same.example/'], ['Copy B', 'https://same.example/']]);
    renderPanel('actions');
    fireEvent.click(screen.getByText('Duplicate URLs'));
    fireEvent.click((await screen.findAllByTitle('Delete'))[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('No duplicate bookmarks found.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Copy A')).toBeInTheDocument();
    expect(shape(bar())).toEqual({ 'Bookmarks Bar': ['Copy A', 'Copy B'] });
  });

  it('is withdrawn after 30 seconds', () => {
    vi.useFakeTimers();
    renderPanel();
    act(() => useUndoStore.getState().offer({ label: 'Deleted “X”.', nodes: [], styles: new Map() }));
    act(() => vi.advanceTimersByTime(29_000));
    expect(screen.getByText('Deleted “X”.')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.queryByText('Deleted “X”.')).not.toBeInTheDocument();
  });
});
