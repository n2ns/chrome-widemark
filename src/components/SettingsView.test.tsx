import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { SettingsView } from './SettingsView.tsx';
import { ModalHost } from './ModalHost.tsx';
import { useSettingsStore, SETTINGS_DEFAULTS } from '../stores/settings.ts';
import { useModalStore } from '../stores/modal.ts';
import { useBookmarksStore } from '../stores/bookmarks.ts';
import { useFolderStylesStore } from '../stores/folderStyles.ts';
import { useOperationsStore } from '../stores/operations.ts';

beforeEach(() => {
  useSettingsStore.setState({ ...SETTINGS_DEFAULTS, hydrated: true });
  useModalStore.setState({ active: null });
  useFolderStylesStore.setState({ styles: [{ dateAdded: 1, color: 'red' }], hydrated: true });
  useOperationsStore.setState({ bookmarkMutationBusy: false, cleanupBusy: false, cleanupStatus: '' });
  useBookmarksStore.setState({
    tree: [],
    recent: [],
    expandedFolderIds: new Set(['folder']),
    loaded: true,
  });
  vi.stubGlobal('chrome', {
    runtime: { lastError: undefined },
    bookmarks: {
      getTree: vi.fn((cb: (nodes: unknown[]) => void) => cb([{ id: '0', title: '', children: [] }])),
      getRecent: vi.fn((_count: number, cb: (nodes: unknown[]) => void) => cb([])),
    },
    storage: {
      local: {
        set: vi.fn(),
        clear: vi.fn((cb: () => void) => cb()),
        get: vi.fn((_keys: string[], cb: (value: object) => void) => cb({})),
      },
      sync: {
        get: vi.fn((_keys: string[], cb: (values: object) => void) => cb({ folderStyles: [{ dateAdded: 1, color: 'red' }] })),
        remove: vi.fn((_keys: string | string[], cb?: () => void) => cb?.()),
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SettingsView', () => {
  it('picks a theme directly, which stops following the system theme', () => {
    render(<SettingsView />);
    const select = screen.getByLabelText('Theme');
    // default syncTheme is true
    expect(select).toBeEnabled();
    expect(select).toHaveDisplayValue('System');

    fireEvent.change(select, { target: { value: 'dracula' } });
    expect(select).toHaveDisplayValue('Graphite');
    expect(useSettingsStore.getState()).toMatchObject({ theme: 'dracula', syncTheme: false });
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ theme: 'dracula' });
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ syncTheme: false });
  });

  it('follows the system theme again without storing it as a theme', () => {
    useSettingsStore.setState({ theme: 'dracula', syncTheme: false });
    render(<SettingsView />);
    const select = screen.getByLabelText('Theme');
    expect(select).toHaveDisplayValue('Graphite');

    fireEvent.change(select, { target: { value: 'system' } });
    expect(select).toHaveDisplayValue('System');
    expect(useSettingsStore.getState()).toMatchObject({ theme: 'dracula', syncTheme: true });
    expect(chrome.storage.local.set).toHaveBeenCalledExactlyOnceWith({ syncTheme: true });
  });

  it('toggling a display flag persists a boolean', () => {
    render(<SettingsView />);
    fireEvent.click(screen.getByLabelText('Show Other Bookmarks'));
    expect(useSettingsStore.getState().showOtherBookmarks).toBe(false);
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ showOtherBookmarks: false });
  });

  it('Restore Defaults asks for confirmation, then clears local storage', async () => {
    render(
      <>
        <SettingsView />
        <ModalHost />
      </>
    );
    fireEvent.click(screen.getByText('Restore Defaults'));
    // Confirmation dialog (not a native confirm) appears; confirm it.
    const restoreBtn = await screen.findByText('Restore');
    await act(async () => {
      fireEvent.click(restoreBtn);
    });
    await vi.waitFor(() => expect(chrome.storage.local.clear).toHaveBeenCalled());
    await vi.waitFor(() => expect(useBookmarksStore.getState().expandedFolderIds.size).toBe(0));
  });

  it('Restore Defaults reports a storage failure', async () => {
    vi.mocked(chrome.storage.local.clear as (cb: () => void) => void).mockImplementation((cb) => {
      (chrome.runtime as { lastError?: { message: string } }).lastError = { message: 'IO error' };
      cb();
      (chrome.runtime as { lastError?: { message: string } }).lastError = undefined;
    });
    render(
      <>
        <SettingsView />
        <ModalHost />
      </>
    );
    fireEvent.click(screen.getByText('Restore Defaults'));
    const restoreBtn = await screen.findByText('Restore');
    await act(async () => {
      fireEvent.click(restoreBtn);
    });

    await vi.waitFor(() => expect(useModalStore.getState().active?.mode).toBe('alert'));
    expect(useBookmarksStore.getState().expandedFolderIds.size).toBe(1);
  });

  it('Reset Folder Styles clears the synced style list under the mutation lock', async () => {
    render(
      <>
        <SettingsView />
        <ModalHost />
      </>
    );
    fireEvent.click(screen.getByText('Reset Folder Styles'));
    const resetBtn = await screen.findByText('Reset');
    await act(async () => {
      fireEvent.click(resetBtn);
    });

    await vi.waitFor(() => expect(chrome.storage.sync.remove).toHaveBeenCalledWith(['folderStyles'], expect.any(Function)));
    expect(useFolderStylesStore.getState().styles).toEqual([]);
    expect(useOperationsStore.getState().bookmarkMutationBusy).toBe(false);
  });
});
