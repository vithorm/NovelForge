import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface InAppConfirmConfig {
  kind: 'confirm';
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface InAppPromptConfig {
  kind: 'prompt';
  title: string;
  description?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onSubmit: (value: string) => void | Promise<void>;
}

export type InAppDialogConfig = InAppConfirmConfig | InAppPromptConfig;

interface InAppDialogProps {
  dialog: InAppDialogConfig | null;
  onClose: () => void;
}

export const InAppDialog: React.FC<InAppDialogProps> = ({ dialog, onClose }) => {
  const [inputValue, setInputValue] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!dialog) return;
    setBusy(false);
    if (dialog.kind === 'prompt') {
      setInputValue(dialog.defaultValue ?? '');
      const raf = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [dialog]);

  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, busy, onClose]);

  if (!dialog) return null;

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (dialog.kind === 'confirm') {
        await dialog.onConfirm();
      } else {
        const trimmed = inputValue.trim();
        if (!trimmed) {
          setBusy(false);
          return;
        }
        await dialog.onSubmit(trimmed);
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nf-inapp-dialog-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div className="nf-modal-glass nf-border w-full max-w-md rounded-xl border p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {dialog.kind === 'confirm' && dialog.danger && (
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                <AlertTriangle className="h-4 w-4" />
              </span>
            )}
            <div>
              <h3 id="nf-inapp-dialog-title" className="font-display text-sm font-semibold">
                {dialog.title}
              </h3>
              {dialog.description && (
                <p className="nf-muted-text mt-1 text-xs leading-relaxed">
                  {dialog.description}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar janela"
            className="nf-muted-text rounded p-1 hover:bg-white/5 hover:text-[var(--nf-text)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {dialog.kind === 'prompt' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleConfirm();
            }}
            className="mt-4 space-y-4"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={dialog.placeholder}
              className="nf-input w-full rounded-lg px-3 py-2 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className="nf-border rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5 disabled:opacity-50"
              >
                {dialog.cancelLabel ?? 'Cancelar'}
              </button>
              <button
                type="submit"
                disabled={busy || !inputValue.trim()}
                className="nf-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {busy ? 'Salvando...' : (dialog.confirmLabel ?? 'Confirmar')}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="nf-border rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-white/5 disabled:opacity-50"
            >
              {dialog.cancelLabel ?? 'Cancelar'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirm()}
              className={
                dialog.danger
                  ? 'rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50'
                  : 'nf-btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50'
              }
            >
              {busy ? 'Processando...' : (dialog.confirmLabel ?? 'Confirmar')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
