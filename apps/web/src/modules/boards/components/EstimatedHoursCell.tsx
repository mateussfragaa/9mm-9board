import { Clock, X } from 'lucide-react';
import { useRef, useState, type SyntheticEvent } from 'react';
import { formatEstimatedHours } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';

interface EstimatedHoursCellProps {
  value: number | null;
  onChange: (nextHours: number | null) => void;
  variant?: 'table' | 'drawer' | undefined;
}

const HOUR_PRESETS = [1, 2, 4, 6, 8, 12, 16, 24] as const;

export function EstimatedHoursCell({
  value,
  onChange,
  variant = 'table',
}: EstimatedHoursCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const isDrawer = variant === 'drawer';
  const formatted = value !== null ? formatEstimatedHours(value) : '';

  function openPopover() {
    setDraft(value !== null ? String(value) : '');
    setInputError(null);
    setIsOpen((prev) => !prev);
  }

  function applyValue(next: number | null) {
    setIsOpen(false);
    setInputError(null);
    if (next !== value) {
      onChange(next);
    }
  }

  function handleSubmit(e: SyntheticEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      applyValue(null);
      return;
    }

    const parsed = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
      setInputError('Informe entre 0,5h e 1000h.');
      return;
    }

    const rounded = Math.round(parsed * 100) / 100;
    applyValue(rounded);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPopover}
        title={value !== null ? `Esforço estimado: ${formatted}` : 'Definir horas estimadas do job'}
        aria-label={value !== null ? `Horas estimadas: ${formatted}` : 'Definir horas estimadas'}
        className={`inline-flex w-full items-center gap-1.5 rounded-md border px-2 text-xs tabular-nums transition-colors hover:border-[#3A3F47] focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
          isDrawer ? 'h-8 justify-start' : 'h-7 justify-center'
        } ${
          value !== null
            ? 'border-[#26292E] bg-[#0E1012]/60 font-medium text-[#E5E7EB]'
            : isDrawer
              ? 'border-dashed border-[#26292E] bg-[#0E1012]/60 text-[#9CA3AF] hover:border-[#FACC15]/50 hover:text-[#FACC15]'
              : 'border-transparent text-[#6B7280] hover:border-[#26292E] hover:text-[#9CA3AF]'
        }`}
      >
        <Clock
          className={`h-3.5 w-3.5 shrink-0 ${
            value !== null ? 'text-[#FACC15]/85' : 'text-current'
          }`}
        />
        <span>{formatted || (isDrawer ? 'Definir horas' : '—')}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align={isDrawer ? 'start' : 'center'}
        minWidth={224}
      >
        <form onSubmit={handleSubmit} className="space-y-2.5 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              Horas estimadas
            </span>
            {value !== null && (
              <button
                type="button"
                onClick={() => {
                  applyValue(null);
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Ex.: 8"
                className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] py-1.5 pr-7 pl-2.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] tabular-nums focus:border-[#FACC15] focus:outline-hidden"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-semibold text-[#6B7280]">
                h
              </span>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
            >
              Salvar
            </button>
          </div>

          {inputError && <p className="text-[11px] text-[#FCA5A5]">{inputError}</p>}

          <div className="grid grid-cols-4 gap-1">
            {HOUR_PRESETS.map((preset) => {
              const active = value === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    applyValue(preset);
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                    active
                      ? 'border-[#FACC15] bg-[#FACC15]/15 text-[#FACC15]'
                      : 'border-[#26292E] bg-[#0E1012] text-[#D1D5DB] hover:border-[#FACC15]/50 hover:text-[#FACC15]'
                  }`}
                >
                  {preset}h
                </button>
              );
            })}
          </div>
        </form>
      </FloatingPopover>
    </>
  );
}
