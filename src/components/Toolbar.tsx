import { useMemo } from 'react';
import { useSettingsStore } from '../stores/settings.ts';
import { useUiStore } from '../stores/ui.ts';
import { useBookmarksStore } from '../stores/bookmarks.ts';
import { gatherFolderIds, getVisibleRoots } from '../lib/tree-logic.ts';
import { toolbarIcons } from '../lib/ui-icons.ts';
import { t } from '../lib/i18n.ts';

function IconButton({
  svg,
  title,
  active,
  onClick,
}: {
  svg: string;
  title: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`action-icon-btn${active ? ' active' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export function Toolbar() {
  const isSearchOpen = useSettingsStore((s) => s.isSearchOpen);
  const showOtherBookmarks = useSettingsStore((s) => s.showOtherBookmarks);
  const setSetting = useSettingsStore((s) => s.setSetting);
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const toggleView = useUiStore((s) => s.toggleView);
  const searchQuery = useUiStore((s) => s.searchQuery);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);
  const expandAll = useBookmarksStore((s) => s.expandAll);
  const collapseAll = useBookmarksStore((s) => s.collapseAll);
  const tree = useBookmarksStore((s) => s.tree);
  const expandedFolderIds = useBookmarksStore((s) => s.expandedFolderIds);
  const visibleFolderIds = useMemo(
    () => gatherFolderIds(getVisibleRoots(tree, showOtherBookmarks)),
    [tree, showOtherBookmarks]
  );
  const allFoldersExpanded = visibleFolderIds.length > 0 &&
    visibleFolderIds.every((id) => expandedFolderIds.has(id));

  const toggleAll = () => {
    if (!allFoldersExpanded) expandAll();
    else collapseAll();
  };

  const goHome = () => {
    setSearchQuery('');
    setView('main');
  };

  return (
    <header className="header">
      <div className="brand-row">
        <h1>
          <button type="button" className="brand" title={t('common_bookmarks')} onClick={goHome}>
            <span dangerouslySetInnerHTML={{ __html: toolbarIcons.brand }} />
            WideMark
          </button>
        </h1>
        <div className="header-actions">
          {view === 'main' && (
            <>
              <IconButton
                svg={toolbarIcons.search}
                title={t('toolbar_toggle_search')}
                active={isSearchOpen}
                onClick={() => setSetting('isSearchOpen', !isSearchOpen)}
              />
              <IconButton
                svg={allFoldersExpanded ? toolbarIcons.collapseAll : toolbarIcons.expandAll}
                title={t(allFoldersExpanded ? 'toolbar_collapse_all' : 'toolbar_expand_all')}
                active={allFoldersExpanded}
                onClick={toggleAll}
              />
            </>
          )}
          <IconButton
            svg={toolbarIcons.actions}
            title={t('common_actions')}
            active={view === 'actions'}
            onClick={() => toggleView('actions')}
          />
          <IconButton
            svg={toolbarIcons.settings}
            title={t('common_settings')}
            active={view === 'settings'}
            onClick={() => toggleView('settings')}
          />
          <IconButton
            svg={toolbarIcons.help}
            title={t('common_help')}
            active={view === 'help'}
            onClick={() => toggleView('help')}
          />
        </div>
      </div>
      {isSearchOpen && view === 'main' && (
        <div className="search-bar-container" style={{ display: 'flex' }}>
          <input
            type="text"
            id="search-input"
            placeholder={t('toolbar_search_placeholder')}
            autoComplete="off"
            autoFocus
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery && (
            <button className="clear-btn" title={t('toolbar_clear_search')} onClick={() => setSearchQuery('')}>
              ✕
            </button>
          )}
        </div>
      )}
    </header>
  );
}
