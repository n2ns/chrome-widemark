import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Toolbar } from './Toolbar.tsx';
import { useUiStore, type PanelView } from '../stores/ui.ts';

beforeEach(() => vi.stubGlobal('chrome', {}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useUiStore.setState({ view: 'main', searchQuery: '' });
});

it.each<PanelView>(['main', 'settings', 'actions', 'help'])('the title returns to the bookmark list from %s', (view) => {
  useUiStore.setState({ view, searchQuery: 'docs' });
  render(<Toolbar />);
  fireEvent.click(screen.getByRole('button', { name: 'WideMark' }));
  expect(useUiStore.getState()).toMatchObject({ view: 'main', searchQuery: '' });
});
