import { create } from 'zustand';
import { t } from '../lib/i18n.ts';

export interface ModalFieldsVal {
  title?: string;
  url?: string;
  color?: string;
  icon?: string;
}

export type ModalField = 'title' | 'url' | 'folderStyle';

export interface OpenModalOptions {
  title: string;
  message?: string;
  mode?: 'confirm' | 'alert' | 'input';
  submitLabel?: string;
  cancelLabel?: string;
  /** Show the submit button in red: the action deletes or resets something. */
  danger?: boolean;
  showFields?: ModalField[];
  fieldsVal?: ModalFieldsVal;
}

interface ActiveModal extends OpenModalOptions {
  resolve: (result: unknown) => void;
}

interface ModalStore {
  active: ActiveModal | null;
  openCustomModal: (options: OpenModalOptions) => Promise<unknown>;
  showConfirmDialog: (options: { title: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean }) => Promise<boolean>;
  showInfoDialog: (options: { title: string; message: string; confirmLabel?: string }) => Promise<void>;
  submit: (result: unknown) => void;
  cancel: () => void;
}

export const useModalStore = create<ModalStore>((set, get) => ({
  active: null,

  openCustomModal: (options) =>
    new Promise((resolve) => {
      // Settle any modal still open so its promise never dangles.
      const prev = get().active;
      if (prev) prev.resolve(false);
      set({ active: { ...options, resolve } });
    }),

  showConfirmDialog: ({ title, message, confirmLabel, cancelLabel, danger }) =>
    get().openCustomModal({ title, message, mode: 'confirm', submitLabel: confirmLabel ?? t('common_confirm'), cancelLabel: cancelLabel ?? t('common_cancel'), danger }) as Promise<boolean>,

  showInfoDialog: ({ title, message, confirmLabel }) =>
    get().openCustomModal({ title, message, mode: 'alert', submitLabel: confirmLabel ?? t('common_ok') }) as Promise<void>,

  submit: (result) => {
    const active = get().active;
    if (active) {
      active.resolve(result);
      set({ active: null });
    }
  },

  cancel: () => {
    const active = get().active;
    if (active) {
      active.resolve(false);
      set({ active: null });
    }
  },
}));
