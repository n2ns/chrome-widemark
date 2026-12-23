import { afterEach, describe, expect, it, vi } from 'vitest';
import { removeFoldersSequentially, runMergePasses } from './cleanup.ts';
import { findEmptyFolders } from './bookmark-utils.ts';
import type { BookmarkNode } from '../types.ts';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('removeFoldersSequentially', () => {
  it('uses empty-only removal and reports only successful deletions', async () => {
    const runtime: { lastError?: { message: string } } = {};
    const remove = vi.fn((id: string, callback: () => void) => {
      runtime.lastError = id === 'became-nonempty' ? { message: 'Folder is not empty.' } : undefined;
      callback();
      runtime.lastError = undefined;
    });
    const getSubTree = vi.fn((id: string, callback: (tree: object[]) => void) => {
      callback([{ id, title: id, children: [] }]);
    });
    vi.stubGlobal('chrome', { bookmarks: { getSubTree, remove, removeTree: vi.fn() }, runtime });
    const beginBatch = vi.fn();
    const endBatch = vi.fn();

    const removed = await new Promise<BookmarkNode[]>((resolve) => {
      removeFoldersSequentially(['empty', 'became-nonempty'], { beginBatch, endBatch }, resolve);
    });

    expect(remove).toHaveBeenCalledTimes(2);
    expect(chrome.bookmarks.removeTree).not.toHaveBeenCalled();
    expect(beginBatch).toHaveBeenCalledTimes(1);
    expect(endBatch).toHaveBeenCalledTimes(1);
    expect(removed.map((node) => node.id)).toEqual(['empty']);
  });

  it.each(['unchanged', 'before revalidation', 'during deletion'] as const)(
    'cleans nested empty folders safely when content is %s',
    async (change) => {
      const inner: BookmarkNode = { id: '11', title: 'Inner', syncing: false, children: [] };
      const outer: BookmarkNode = { id: '10', title: 'Outer', syncing: false, children: [inner] };
      const untouched: BookmarkNode = { id: '20', title: 'Other', syncing: false, children: [{ id: '21', title: 'Keep', syncing: false, url: 'https://keep.example/' }] };
      const bar: BookmarkNode = { id: '1', title: 'Bookmarks Bar', syncing: false, children: [outer, untouched] };
      const tree: BookmarkNode[] = [{ id: '0', title: '', syncing: false, children: [bar] }];
      const confirmedIds = findEmptyFolders(tree).map((folder) => folder.id);
      expect(confirmedIds).toEqual(['10']);

      const added: BookmarkNode = { id: '12', title: 'Added', syncing: false, url: 'https://added.example/' };
      const runtime: { lastError?: { message: string } } = {};
      const getSubTree = vi.fn((_id: string, callback: (nodes: BookmarkNode[]) => void) => {
        if (change === 'before revalidation') outer.children!.push(added);
        callback(structuredClone([outer]));
      });
      const remove = vi.fn((id: string, callback: () => void) => {
        if (change === 'during deletion' && id === inner.id) inner.children!.push(added);
        const parent = id === inner.id ? outer : bar;
        const node = parent.children!.find((child) => child.id === id)!;
        if (node.children!.length > 0) {
          runtime.lastError = { message: 'Folder is not empty.' };
        } else {
          parent.children = parent.children!.filter((child) => child.id !== id);
        }
        callback();
        runtime.lastError = undefined;
      });
      vi.stubGlobal('chrome', { bookmarks: { getSubTree, remove, removeTree: vi.fn() }, runtime });
      const beginBatch = vi.fn();
      const endBatch = vi.fn();

      const removed = await new Promise<BookmarkNode[]>((resolve) => {
        removeFoldersSequentially(confirmedIds, { beginBatch, endBatch }, resolve);
      });

      expect(removed.map((node) => node.id)).toEqual(change === 'unchanged' ? ['10'] : []);
      expect(remove.mock.calls.map(([id]) => id)).toEqual(change === 'before revalidation' ? [] : ['11', '10']);
      expect(bar.children).toEqual(change === 'unchanged' ? [untouched] : [outer, untouched]);
      if (change === 'before revalidation') expect(outer.children).toContain(added);
      if (change === 'during deletion') expect(inner.children).toContain(added);
      expect(chrome.bookmarks.removeTree).not.toHaveBeenCalled();
      expect(beginBatch).toHaveBeenCalledTimes(1);
      expect(endBatch).toHaveBeenCalledTimes(1);
    },
  );
});

describe('runMergePasses', () => {
  it('wraps multi-pass merges in a single batch instead of reloading between passes', async () => {
    const nodes = new Map<string, BookmarkNode>();
    const makeFolder = (id: string, title: string, index: number, children: BookmarkNode[] = []): BookmarkNode => {
      const node: BookmarkNode = { id, title, index, syncing: false, children };
      nodes.set(id, node);
      return node;
    };
    const b1: BookmarkNode = { id: 'b1', title: 'A', url: 'https://a.example/', index: 0, syncing: false };
    const b2: BookmarkNode = { id: 'b2', title: 'B', url: 'https://b.example/', index: 0, syncing: false };
    nodes.set('b1', b1);
    nodes.set('b2', b2);
    const inner1 = makeFolder('in1', 'Sub', 0, [b1]);
    const inner2 = makeFolder('in2', 'Sub', 0, [b2]);
    const work1 = makeFolder('w1', 'Work', 0, [inner1]);
    const work2 = makeFolder('w2', 'Work', 1, [inner2]);
    const bar = makeFolder('1', 'Bookmarks Bar', 0, [work1, work2]);
    const root: BookmarkNode = { id: '0', title: '', syncing: false, children: [bar] };

    const findParent = (targetId: string, cur: BookmarkNode = root): BookmarkNode | null => {
      for (const child of cur.children ?? []) {
        if (child.id === targetId) return cur;
        const found = findParent(targetId, child);
        if (found) return found;
      }
      return null;
    };

    vi.stubGlobal('chrome', {
      runtime: { lastError: undefined },
      bookmarks: {
        getTree: vi.fn((cb: (t: BookmarkNode[]) => void) => cb([structuredClone(root)])),
        getChildren: vi.fn((id: string, cb: (c: BookmarkNode[]) => void) => cb([...(nodes.get(id)?.children ?? [])])),
        move: vi.fn((id: string, dest: { parentId: string }, cb: () => void) => {
          const oldParent = findParent(id)!;
          const item = nodes.get(id)!;
          oldParent.children = oldParent.children!.filter((c) => c.id !== id);
          const newParent = nodes.get(dest.parentId)!;
          item.index = newParent.children!.length;
          newParent.children!.push(item);
          cb();
        }),
        remove: vi.fn((id: string, cb: () => void) => {
          const parent = findParent(id)!;
          parent.children = parent.children!.filter((c) => c.id !== id);
          nodes.delete(id);
          cb();
        }),
      },
    });

    const beginBatch = vi.fn();
    const endBatch = vi.fn();
    const merged = await new Promise<number>((resolve) => {
      runMergePasses(
        { beginBatch, endBatch },
        resolve,
        { keepIds: new Set(['deleted-w0']), mergeIds: new Set(['w1', 'w2']) }
      );
    });

    expect(merged).toBe(2);
    expect(beginBatch).toHaveBeenCalledTimes(1);
    expect(endBatch).toHaveBeenCalledTimes(1);
  });
});
