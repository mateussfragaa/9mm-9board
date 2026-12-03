import { AlertTriangle, X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  variant = 'danger',
  isLoading = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  if (!isOpen) return null;

  const confirmColorClasses =
    variant === 'danger'
      ? 'bg-[#EF4444] text-white hover:bg-[#DC2626]'
      : variant === 'warning'
        ? 'bg-[#FACC15] text-[#0E1012] hover:bg-[#EAB308]'
        : 'bg-[#FACC15] text-[#0E1012] hover:bg-[#EAB308]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md rounded-xl border border-[#26292E] bg-[#16181A] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1 text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-4">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
              variant === 'danger'
                ? 'border-[#EF4444]/30 bg-[#EF4444]/15 text-[#EF4444]'
                : 'border-[#FACC15]/30 bg-[#FACC15]/15 text-[#FACC15]'
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>

          <div className="flex-1 space-y-2">
            <h3 className="text-base font-semibold text-[#F3F4F6]">{title}</h3>
            <div className="text-sm text-[#9CA3AF]">{description}</div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="rounded-lg border border-[#26292E] bg-[#0E1012] px-4 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${confirmColorClasses}`}
          >
            {isLoading ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
