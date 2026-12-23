import { findSameNameFolderGroups } from './bookmark-utils.ts';
import type { BookmarkNode, SameNameFolderGroup } from '../types.ts';

const MAX_MERGE_PASSES = 10;

export interface BatchDeps {
  beginBatch: () => void;
  endBatch: () => void;
}

export interface ConfirmedMergeScope {
  keepIds: ReadonlySet<string>;
  mergeIds: ReadonlySet<string>;
}

// Delete confirmed deep-empty subtrees from the leaves up, reporting only the
// confirmed roots, each as it was just before its removal. Recheck the whole subtree before removing any of its folders.
// chrome.bookmarks.remove is atomic here: unlike removeTree, it fails instead
// of deleting children that appeared after the confirmation/revalidation.
export function removeFoldersSequentially(ids: string[], deps: BatchDeps, onDone: (removed: BookmarkNode[]) => void) {
  deps.beginBatch();
  let index = 0;
  const removed: BookmarkNode[] = [];
  const next = () => {
    if (index >= ids.length) {
      deps.endBatch();
      onDone(removed);
      return;
    }
    const rootId = ids[index++]!;
    chrome.bookmarks.getSubTree(rootId, (tree) => {
      if (chrome.runtime.lastError || !tree[0]) {
        next();
        return;
      }
      const folderIds: string[] = [];
      const collectEmptyFolders = (node: BookmarkNode): boolean => {
        if (node.url || node.unmodifiable) return false;
        if (!(node.children || []).every(collectEmptyFolders)) return false;
        folderIds.push(node.id);
        return true;
      };
      if (!collectEmptyFolders(tree[0])) {
        next();
        return;
      }
      let folderIndex = 0;
      const removeNext = () => {
        if (folderIndex >= folderIds.length) {
          next();
          return;
        }
        const folderId = folderIds[folderIndex++]!;
        chrome.bookmarks.remove(folderId, () => {
          const failed = Boolean(chrome.runtime.lastError);
          if (!failed && folderId === rootId) removed.push(tree[0]!);
          removeNext();
        });
      };
      removeNext();
    });
  };
  next();
}

function mergeGroups(groups: SameNameFolderGroup[], onGroupsDone: (merged: number) => void) {
  let groupIndex = 0;
  let mergedCount = 0;

  const nextGroup = () => {
    if (groupIndex >= groups.length) {
      onGroupsDone(mergedCount);
      return;
    }
    const group = groups[groupIndex]!;
    let mergeIndex = 0;

    const nextSource = () => {
      if (mergeIndex >= group.mergeIds.length) {
        groupIndex += 1;
        nextGroup();
        return;
      }
      const sourceId = group.mergeIds[mergeIndex]!;
      chrome.bookmarks.getChildren(sourceId, (children) => {
        if (chrome.runtime.lastError) {
          // May have been removed by an earlier merge this pass; skip it.
          mergeIndex += 1;
          nextSource();
          return;
        }
        const items = children || [];
        let itemIndex = 0;
        let anyMoveFailed = false;
        const moveNext = () => {
          if (itemIndex >= items.length) {
            // Never delete the source unless every child actually left it.
            if (anyMoveFailed) {
              mergeIndex += 1;
              nextSource();
              return;
            }
            chrome.bookmarks.remove(sourceId, () => {
              if (!chrome.runtime.lastError) mergedCount += 1;
              mergeIndex += 1;
              nextSource();
            });
            return;
          }
          chrome.bookmarks.move(items[itemIndex]!.id, { parentId: group.keepId }, () => {
            if (chrome.runtime.lastError) anyMoveFailed = true;
            itemIndex += 1;
            moveNext();
          });
        };
        moveNext();
      });
    };
    nextSource();
  };
  nextGroup();
}

function collectSubtreeFolderIds(nodes: BookmarkNode[], roots: ReadonlySet<string>): Set<string> {
  const allowed = new Set<string>();
  const walk = (list: BookmarkNode[], insideRoot: boolean) => {
    for (const node of list) {
      if (node.url) continue;
      const inScope = insideRoot || roots.has(node.id);
      if (insideRoot) allowed.add(node.id);
      if (node.children) walk(node.children, inScope);
    }
  };
  walk(nodes, false);
  return allowed;
}

function scopeGroupsForPass(
  groups: SameNameFolderGroup[],
  tree: BookmarkNode[],
  n: number,
  scope: ConfirmedMergeScope | undefined,
  retainedRootIds: Set<string>
): SameNameFolderGroup[] {
  if (!scope) return groups;
  if (n === 0) {
    const scoped: SameNameFolderGroup[] = [];
    for (const group of groups) {
      const confirmedIds = [group.keepId, ...group.mergeIds].filter((id) => scope.keepIds.has(id) || scope.mergeIds.has(id));
      if (confirmedIds.length >= 2) {
        retainedRootIds.add(confirmedIds[0]!);
        scoped.push({ ...group, keepId: confirmedIds[0]!, mergeIds: confirmedIds.slice(1) });
      }
    }
    return scoped;
  }
  const allowedDescendants = collectSubtreeFolderIds(tree, retainedRootIds);
  return groups.filter((group) => allowedDescendants.has(group.keepId));
}

// Re-scan and merge until nothing changes (a merge can reveal new same-named
// siblings a level down) or the pass cap is hit.
export function runMergePasses(deps: BatchDeps, onDone: (merged: number) => void, scope?: ConfirmedMergeScope) {
  deps.beginBatch();
  const retainedRootIds = new Set(scope?.keepIds);
  const finish = (total: number) => {
    deps.endBatch();
    onDone(total);
  };
  const pass = (n: number, mergedSoFar: number) => {
    chrome.bookmarks.getTree((tree) => {
      if (chrome.runtime.lastError) {
        finish(mergedSoFar);
        return;
      }
      const groups = scopeGroupsForPass(findSameNameFolderGroups(tree), tree, n, scope, retainedRootIds);
      if (groups.length === 0 || n >= MAX_MERGE_PASSES) {
        finish(mergedSoFar);
        return;
      }
      mergeGroups(groups, (mergedThisPass) => {
        if (mergedThisPass === 0) {
          finish(mergedSoFar);
          return;
        }
        pass(n + 1, mergedSoFar + mergedThisPass);
      });
    });
  };
  pass(0, 0);
}
