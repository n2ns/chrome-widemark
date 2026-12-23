import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModalHost } from './ModalHost.tsx';
import { useModalStore, type OpenModalOptions } from '../stores/modal.ts';

function openModalInAct(options: OpenModalOptions) {
  let promise!: Promise<unknown>;
  act(() => {
    promise = useModalStore.getState().openCustomModal(options);
  });
  return promise;
}

function openConfirmInAct(options: { title: string; message: string }) {
  let promise!: Promise<boolean>;
  act(() => {
    promise = useModalStore.getState().showConfirmDialog(options);
  });
  return promise;
}

beforeEach(() => {
  useModalStore.setState({ active: null });
});

afterEach(() => {
  cleanup();
});

describe('ModalHost', () => {
  it('confirm dialog resolves true on confirm, false on cancel', async () => {
    render(<ModalHost />);

    const confirmed = openConfirmInAct({ title: 'Delete?', message: 'Sure?' });
    fireEvent.click(await screen.findByText('Confirm'));
    expect(await confirmed).toBe(true);

    const declined = openConfirmInAct({ title: 'Delete?', message: 'Sure?' });
    fireEvent.click(await screen.findByText('Cancel'));
    expect(await declined).toBe(false);
  });

  it.each([[true, 'danger-btn', 'primary'], [undefined, 'primary', 'danger-btn']])(
    'styles the submit button by risk (danger: %s) and focuses Cancel first',
    async (danger, expected, unexpected) => {
      render(<ModalHost />);
      act(() => {
        void useModalStore.getState().showConfirmDialog({ title: 'Delete?', message: 'Sure?', danger });
      });
      expect(screen.getByText('Confirm')).toHaveClass(expected);
      expect(screen.getByText('Confirm')).not.toHaveClass(unexpected);
      await vi.waitFor(() => expect(screen.getByText('Cancel')).toHaveFocus());
    }
  );

  it('input dialog returns trimmed values and prepends https to a bare URL', async () => {
    render(<ModalHost />);
    const result = openModalInAct({
      title: 'Add Bookmark',
      mode: 'input',
      showFields: ['title', 'url'],
    });

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: '  Docs  ' } });
    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'example.com' } });
    fireEvent.click(screen.getByText('Save'));

    expect(await result).toEqual({ title: 'Docs', url: 'https://example.com' });
  });

  it('leaves Enter and Escape to the input method while text is being composed', async () => {
    render(<ModalHost />);
    const result = openModalInAct({ title: 'Add Folder', mode: 'input', showFields: ['title'] });

    const input = await screen.findByLabelText('Name');
    fireEvent.change(input, { target: { value: 'shuqian' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(useModalStore.getState().active).not.toBeNull();
    fireEvent.keyDown(input, { key: 'Escape', isComposing: true });
    expect(useModalStore.getState().active).not.toBeNull();

    fireEvent.change(input, { target: { value: '书签' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await result).toEqual({ title: '书签', url: '' });
  });

  it('folder-style dialog returns the picked color and icon', async () => {
    render(<ModalHost />);
    const result = openModalInAct({
      title: 'Folder Style',
      mode: 'input',
      showFields: ['folderStyle'],
      fieldsVal: { color: '', icon: 'default' },
    });

    fireEvent.click(await screen.findByTitle('Blue'));
    fireEvent.click(screen.getByTitle('Star'));
    fireEvent.click(screen.getByText('Save'));

    expect(await result).toEqual({ color: '#3b82f6', icon: 'star' });
  });

  it.each(['mailto:person@example.com', 'about:blank', 'javascript:alert(1)', 'custom.scheme:123'])(
    'preserves the existing protocol when renaming %s', async (url) => {
      render(<ModalHost />);
      const result = openModalInAct({
        title: 'Edit Bookmark', mode: 'input', showFields: ['title', 'url'],
        fieldsVal: { title: 'Original', url },
      });
      fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'Renamed' } });
      fireEvent.click(screen.getByText('Save'));
      expect(await result).toEqual({ title: 'Renamed', url });
    }
  );

  it.each([
    ['localhost:3000', 'https://localhost:3000'],
    ['example.com:8080/path', 'https://example.com:8080/path'],
    ['mailto:person@example.com', 'mailto:person@example.com'],
    ['tel:123456', 'tel:123456'],
  ])('normalizes a newly entered address %s', async (url, expected) => {
    render(<ModalHost />);
    const result = openModalInAct({
      title: 'Add Bookmark', mode: 'input', showFields: ['title', 'url'],
      fieldsVal: { title: 'Link', url: 'https://' },
    });
    fireEvent.change(await screen.findByLabelText('URL'), { target: { value: url } });
    fireEvent.click(screen.getByText('Save'));
    expect(await result).toEqual({ title: 'Link', url: expected });
  });

  it('exposes dialog semantics and keyboard-accessible style choices', async () => {
    render(<ModalHost />);
    openModalInAct({
      title: 'Folder Style',
      mode: 'input',
      showFields: ['folderStyle'],
    });

    const dialog = await screen.findByRole('dialog', { name: 'Folder Style' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const blue = screen.getByRole('button', { name: 'Blue' });
    expect(blue).toHaveAttribute('aria-pressed', 'false');
    act(() => blue.focus());
    await userEvent.keyboard('{Enter}');
    expect(blue).toHaveAttribute('aria-pressed', 'true');
  });

  it('rejects an untouched default https:// prefix or malformed URL without closing', async () => {
    render(<ModalHost />);
    openModalInAct({
      title: 'Add Bookmark',
      mode: 'input',
      showFields: ['title', 'url'],
      fieldsVal: { title: '', url: 'https://' },
    });

    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'My Site' } });
    fireEvent.click(screen.getByText('Save'));
    expect(screen.getByRole('alert')).toHaveTextContent('URL cannot be empty.');
    expect(useModalStore.getState().active).not.toBeNull();

    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'https://bad url' } });
    fireEvent.click(screen.getByText('Save'));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL.');
    expect(useModalStore.getState().active).not.toBeNull();

    fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'mailto:' } });
    fireEvent.click(screen.getByText('Save'));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL.');
    expect(useModalStore.getState().active).not.toBeNull();

    // Chromium Blink percent-encodes spaces in hostnames instead of throwing in new URL().
    const RealURL = globalThis.URL;
    vi.stubGlobal('URL', class BlinkLikeURL {
      protocol = 'https:';
      hostname = 'bad%20url';
      pathname = '/';
    });
    try {
      fireEvent.change(screen.getByLabelText('URL'), { target: { value: 'not a url' } });
      fireEvent.click(screen.getByText('Save'));
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid URL.');
      expect(useModalStore.getState().active).not.toBeNull();
    } finally {
      vi.stubGlobal('URL', RealURL);
    }
  });
});
