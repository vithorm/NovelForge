import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface MobileBottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  heightClass?: string;
  noPadding?: boolean;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const MobileBottomSheet: React.FC<MobileBottomSheetProps> = ({
  open,
  title,
  subtitle,
  onClose,
  heightClass = 'max-h-[85dvh]',
  noPadding = false,
  headerRight,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`nf-modal-glass flex w-full flex-col overflow-hidden rounded-t-2xl border-x-0 border-b-0 ${heightClass} nf-pb-safe`}
      >
        <div className="flex flex-col items-center pt-2.5 pb-1">
          <div className="h-1 w-10 rounded-full bg-[var(--nf-border)]" aria-hidden="true" />
        </div>
        <div className="nf-border flex items-center justify-between gap-2 border-b px-4 pb-2.5 pt-1">
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-[var(--nf-text)]">
              {title}
            </h2>
            {subtitle && (
              <p className="nf-muted-text truncate text-[11px]">{subtitle}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="nf-muted-text flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${noPadding ? '' : 'p-4'}`}>
          {children}
        </div>
      </div>
    </div>
  );
};
