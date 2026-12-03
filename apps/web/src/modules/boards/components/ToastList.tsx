import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface BoardToastItem {
  id: string;
  type: 'error' | 'success';
  message: string;
}

interface ToastListProps {
  toasts: BoardToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastList({ toasts, onDismiss }: ToastListProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed right-5 bottom-5 z-[60] flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs shadow-2xl ${
              isError
                ? 'border-[#EF4444]/40 bg-[#1A1315] text-[#FCA5A5]'
                : 'border-[#00C875]/40 bg-[#121C18] text-[#86EFAC]'
            }`}
          >
            {isError ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00C875]" />
            )}
            <p className="flex-1 leading-relaxed font-medium text-[#F3F4F6]">{toast.message}</p>
            <button
              type="button"
              onClick={() => {
                onDismiss(toast.id);
              }}
              aria-label="Fechar alerta"
              className="rounded p-0.5 text-[#9CA3AF] transition-colors hover:bg-[#26292E] hover:text-[#F3F4F6]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
