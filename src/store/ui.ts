import { create } from 'zustand';

export type ToastKind = 'info' | 'success' | 'error' | 'warning';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

export interface ConfirmRequest {
  id: number;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** When set, the user must type this word to confirm. */
  typeToConfirm?: string;
  resolve: (ok: boolean) => void;
}

export interface PromptRequest {
  id: number;
  title: string;
  label: string;
  initial: string;
  type?: 'text' | 'number';
  confirmLabel?: string;
  resolve: (value: string | null) => void;
}

interface UIState {
  toasts: Toast[];
  confirm: ConfirmRequest | null;
  prompt: PromptRequest | null;
  shortcutsOpen: boolean;
  dialogDepth: number;
  push: (text: string, kind?: ToastKind) => void;
  dismiss: (id: number) => void;
  setShortcutsOpen: (open: boolean) => void;
}

let seq = 1;

export const useUI = create<UIState>((set) => ({
  toasts: [],
  confirm: null,
  prompt: null,
  shortcutsOpen: false,
  dialogDepth: 0,
  push: (text, kind = 'info') => {
    const id = seq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
    setTimeout(() => useUI.getState().dismiss(id), kind === 'error' ? 7000 : 4200);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
}));

export function notify(text: string, kind: ToastKind = 'info'): void {
  useUI.getState().push(text, kind);
}

export function confirmDialog(opts: Omit<ConfirmRequest, 'id' | 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    useUI.setState({
      confirm: {
        ...opts,
        id: seq++,
        resolve: (ok) => {
          useUI.setState({ confirm: null });
          resolve(ok);
        },
      },
    });
  });
}

export function promptDialog(opts: Omit<PromptRequest, 'id' | 'resolve'>): Promise<string | null> {
  return new Promise((resolve) => {
    useUI.setState({
      prompt: {
        ...opts,
        id: seq++,
        resolve: (v) => {
          useUI.setState({ prompt: null });
          resolve(v);
        },
      },
    });
  });
}

/** Tracks open dialogs so global shortcuts can stand down. */
export function dialogOpened(): void {
  useUI.setState((s) => ({ dialogDepth: s.dialogDepth + 1 }));
}
export function dialogClosed(): void {
  useUI.setState((s) => ({ dialogDepth: Math.max(0, s.dialogDepth - 1) }));
}
