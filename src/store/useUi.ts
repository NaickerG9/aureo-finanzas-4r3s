import { create } from 'zustand';
import type { TxnType } from '../lib/types';
import { uid } from '../lib/utils';

export interface TxnSheetOptions {
  type?: TxnType;
  editId?: string | null;
  presetSourceId?: string;
  presetToSourceId?: string;
  presetCategoryId?: string;
  presetRuleId?: string;
}

export interface TxnSheetState {
  open: boolean;
  type: TxnType;
  editId: string | null;
  presetSourceId?: string;
  presetToSourceId?: string;
  presetCategoryId?: string;
  presetRuleId?: string;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface UiState {
  txnSheet: TxnSheetState;
  menuOpen: boolean;
  fxSheetOpen: boolean;
  txnDetailId: string | null;
  toasts: ToastItem[];
  openTxnSheet: (opts?: TxnSheetOptions) => void;
  closeTxnSheet: () => void;
  setMenuOpen: (open: boolean) => void;
  setFxSheetOpen: (open: boolean) => void;
  openTxnDetail: (id: string) => void;
  closeTxnDetail: () => void;
  toast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

export const useUi = create<UiState>()((set, get) => ({
  txnSheet: { open: false, type: 'expense', editId: null },
  menuOpen: false,
  fxSheetOpen: false,
  txnDetailId: null,
  toasts: [],

  openTxnSheet: (opts = {}) =>
    set({
      txnSheet: {
        open: true,
        type: opts.type ?? 'expense',
        editId: opts.editId ?? null,
        presetSourceId: opts.presetSourceId,
        presetToSourceId: opts.presetToSourceId,
        presetCategoryId: opts.presetCategoryId,
        presetRuleId: opts.presetRuleId,
      },
    }),
  closeTxnSheet: () => set((s) => ({ txnSheet: { ...s.txnSheet, open: false } })),
  setMenuOpen: (open) => set({ menuOpen: open }),
  setFxSheetOpen: (open) => set({ fxSheetOpen: open }),
  openTxnDetail: (id) => set({ txnDetailId: id }),
  closeTxnDetail: () => set({ txnDetailId: null }),

  toast: (message, tone = 'success') => {
    const id = uid('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }));
    window.setTimeout(() => {
      if (get().toasts.some((t) => t.id === id)) {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }
    }, 3400);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
