import { JOB_PRIORITY_META, JOB_PRIORITY_OPTIONS, type JobPriority } from '@9board/shared';
import { Check, Flag } from 'lucide-react';
import { useRef, useState } from 'react';
import { FloatingPopover } from './FloatingPopover';

interface PriorityCellProps {
  value: JobPriority;
  onChange: (nextPriority: JobPriority) => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export function PriorityCell({
  value,
  onChange,
  compact = false,
  fullWidth = true,
}: PriorityCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const meta = JOB_PRIORITY_META[value];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        style={{
          backgroundColor: `${meta.color}1F`,
          borderColor: `${meta.color}55`,
          color: meta.color,
        }}
        className={`inline-flex items-center justify-center rounded-full border font-semibold transition-all hover:brightness-115 focus:ring-2 focus:ring-[#FACC15]/70 focus:outline-hidden ${
          fullWidth ? 'w-full' : ''
        } ${compact ? 'h-6 gap-1 px-2 text-[10px]' : 'h-7 gap-1.5 px-2.5 text-[11px]'}`}
        title={`Prioridade: ${meta.label}`}
      >
        <Flag className={compact ? 'h-2.5 w-2.5 shrink-0' : 'h-3 w-3 shrink-0'} />
        <span className="truncate">{meta.label}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align="center"
        minWidth={176}
      >
        <div className="space-y-1 p-1">
          <p className="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#6B7280] uppercase">
            Prioridade
          </p>
          {JOB_PRIORITY_OPTIONS.map((option) => {
            const isSelected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  if (option.value !== value) {
                    onChange(option.value);
                  }
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-[#1D2024] text-[#F3F4F6]'
                    : 'text-[#D1D5DB] hover:bg-[#1D2024]/70'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: option.color }}
                  />
                  <span style={{ color: option.color }} className="font-semibold">
                    {option.label}
                  </span>
                </span>
                {isSelected && <Check className="h-3.5 w-3.5 text-[#FACC15]" />}
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </>
  );
}
