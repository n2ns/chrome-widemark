import type { BookmarkNode } from '../types.ts';

function bookmarkCall<T>(invoke: (done: (result: T) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    invoke((result) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message ?? 'Bookmark call failed'));
      else resolve(result);
    });
  });
}

/** Read a bookmark, or a folder with everything in it, just before deleting it. */
export async function readBookmarkSubTree(id: string): Promise<BookmarkNode> {
  const nodes = await bookmarkCall<BookmarkNode[]>((done) => chrome.bookmarks.getSubTree(id, done));
  if (!nodes[0]) throw new Error('Bookmark not found');
  return nodes[0];
}

/**
 * Recreate a deleted bookmark or folder at its old position. Chrome assigns new
 * IDs and creation times. Returns the new folder ID for each old one. A partly
 * recreated folder is removed again, so a failed restore can be retried.
 */
export async function restoreDeletedNode(node: BookmarkNode): Promise<Map<string, string>> {
  const folderIds = new Map<string, string>();
  const create = async (source: BookmarkNode, parentId: string, index?: number): Promise<BookmarkNode> => {
    const created = await bookmarkCall<BookmarkNode>((done) => chrome.bookmarks.create({
      parentId,
      title: source.title,
      ...(index === undefined ? {} : { index }),
      ...(source.url ? { url: source.url } : {}),
    }, done));
    if (!source.url) folderIds.set(source.id, created.id);
    return created;
  };
  const createChildren = async (source: BookmarkNode, parentId: string) => {
    for (const child of source.children ?? []) {
      const created = await create(child, parentId);
      await createChildren(child, created.id);
    }
  };

  const siblings = await bookmarkCall<BookmarkNode[]>((done) => chrome.bookmarks.getChildren(node.parentId!, done));
  const root = await create(node, node.parentId!, Math.min(node.index ?? siblings.length, siblings.length));
  try {
    await createChildren(node, root.id);
  } catch (error) {
    await bookmarkCall<void>((done) => chrome.bookmarks.removeTree(root.id, () => done()));
    throw error;
  }
  return folderIds;
}
