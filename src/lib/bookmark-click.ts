function swallowTabRejection(result: Promise<unknown> | void) {
  result?.catch?.(() => undefined);
}

// Open a bookmark, honoring the configured left-click action and the
// new-tab modifiers (Ctrl/Cmd/middle-click always open a background tab).
export function handleBookmarkClick(
  url: string,
  event: { ctrlKey?: boolean; metaKey?: boolean; button?: number; preventDefault: () => void },
  leftClickAction: string
) {
  event.preventDefault();

  const forceNewTab = Boolean(event.ctrlKey) || Boolean(event.metaKey) || event.button === 1;
  if (forceNewTab) {
    swallowTabRejection(chrome.tabs.create({ url, active: false }));
    return;
  }

  if (leftClickAction === 'new-foreground') {
    swallowTabRejection(chrome.tabs.create({ url, active: true }));
  } else if (leftClickAction === 'new-background') {
    swallowTabRejection(chrome.tabs.create({ url, active: false }));
  } else {
    swallowTabRejection(chrome.tabs.update({ url }));
  }
}
