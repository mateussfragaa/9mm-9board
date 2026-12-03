import { Calendar, X } from 'lucide-react';
import { useRef, useState } from 'react';
import {
  addDaysDateKey,
  extractDateKey,
  formatDueDateShort,
  getDueDateState,
  getTodayDateKey,
  toDueDateIso,
} from '../board.utils';
import { FloatingPopover } from './FloatingPopover';

interface DueDateCellProps {
  value: string | null;
  isCompleted: boolean;
  onChange: (nextDueDate: string | null) => void;
  mode?: 'due' | 'start';
  compact?: boolean;
  fullWidth?: boolean;
}

export function DueDateCell({
  value,
  isCompleted,
  onChange,
  mode = 'due',
  compact = false,
  fullWidth = true,
}: DueDateCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const dateKey = extractDateKey(value) ?? '';
  const formatted = formatDueDateShort(value);
  const isStartMode = mode === 'start';
  const state = isStartMode ? (dateKey ? 'upcoming' : 'none') : getDueDateState(value, isCompleted);

  const badgeStyles =
    state === 'overdue'
      ? 'border-[#EF4444]/35 bg-[#EF4444]/12 text-[#FCA5A5]'
      : state === 'today'
        ? 'border-[#FDAB3D]/40 bg-[#FDAB3D]/15 text-[#FCD34D]'
        : state === 'completed'
          ? 'border-[#00C875]/30 bg-[#00C875]/10 text-[#6EE7B7]'
          : state === 'upcoming'
            ? 'border-[#26292E] bg-[#0E1012]/60 text-[#D1D5DB]'
            : 'border-transparent text-[#6B7280] hover:text-[#9CA3AF]';

  function applyDateKey(key: string) {
    setIsOpen(false);
    if (!key) {
      if (value !== null) onChange(null);
      return;
    }
    const nextIso = toDueDateIso(key);
    if (nextIso !== value) {
      onChange(nextIso);
    }
  }

  const buttonTitle = isStartMode
    ? formatted
      ? `Início: ${formatted}`
      : 'Definir data de início'
    : state === 'overdue'
      ? `Atrasado (${formatted})`
      : state === 'today'
        ? `Vence hoje (${formatted})`
        : formatted
          ? `Prazo: ${formatted}`
          : 'Definir prazo';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md border tabular-nums transition-colors hover:border-[#3A3F47] focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden ${
          fullWidth ? 'w-full' : ''
        } ${compact ? 'h-6 px-1.5 text-[11px]' : 'h-8 px-2 text-xs'} ${badgeStyles}`}
        title={buttonTitle}
      >
        <Calendar className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
        <span>{formatted || '—'}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align="center"
        minWidth={224}
      >
        <div className="space-y-2.5 p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
              {isStartMode ? 'Data de início' : 'Definir prazo'}
            </span>
            {value && (
              <button
                type="button"
                onClick={() => {
                  applyDateKey('');
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/15"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            )}
          </div>

          <input
            type="date"
            value={dateKey}
            onChange={(e) => {
              applyDateKey(e.target.value);
            }}
            className="w-full rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs text-[#F3F4F6] tabular-nums [color-scheme:dark] focus:border-[#FACC15] focus:outline-hidden"
          />

          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                applyDateKey(getTodayDateKey());
              }}
              className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-1 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => {
                applyDateKey(addDaysDateKey(1));
              }}
              className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-1 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
            >
              Amanhã
            </button>
            <button
              type="button"
              onClick={() => {
                applyDateKey(addDaysDateKey(7));
              }}
              className="rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-1 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
            >
              +7 dias
            </button>
          </div>
        </div>
      </FloatingPopover>
    </>
  );
}
