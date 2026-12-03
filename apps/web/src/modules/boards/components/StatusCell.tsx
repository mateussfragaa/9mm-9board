import {
  STEP_STATUS_META,
  STEP_STATUS_OPTIONS,
  type BoardLabelItem,
  type JobStatus,
  type StepStatus,
} from '@9board/shared';
import { Check } from 'lucide-react';
import { useRef, useState } from 'react';
import { getBoardLabelsByKind, getContrastingTextColor, resolveLabelMeta } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { LabelEditorPopover, type LabelManagementHandlers } from './LabelEditorPopover';

interface StatusCellProps extends LabelManagementHandlers {
  value: JobStatus;
  labels?: ReadonlyArray<BoardLabelItem> | undefined;
  canManageLabels?: boolean | undefined;
  onChange: (nextStatus: JobStatus) => void;
}

export function StatusCell({
  value,
  labels,
  canManageLabels = false,
  onChange,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: StatusCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const statusLabels = getBoardLabelsByKind(labels, 'STATUS');
  const meta = resolveLabelMeta(labels, 'STATUS', value);
  const textColor = getContrastingTextColor(meta.color);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        style={{ backgroundColor: meta.color, color: textColor }}
        className="flex h-8 w-full items-center justify-center rounded-md px-2.5 text-[11px] font-semibold tracking-tight transition-all hover:brightness-110 focus:ring-2 focus:ring-[#FACC15]/70 focus:outline-hidden"
        title={`Status: ${meta.label}`}
      >
        <span className="truncate">{meta.label}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align="center"
        minWidth={196}
      >
        <LabelEditorPopover
          kind="STATUS"
          value={value}
          labels={statusLabels}
          canManageLabels={canManageLabels}
          onSelect={onChange}
          onCreateLabel={onCreateLabel}
          onUpdateLabel={onUpdateLabel}
          onDeleteLabel={onDeleteLabel}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      </FloatingPopover>
    </>
  );
}

interface StepStatusCellProps {
  value: StepStatus;
  onChange: (nextStatus: StepStatus) => void;
}

export function StepStatusCell({ value, onChange }: StepStatusCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const meta = STEP_STATUS_META[value];
  const textColor = getContrastingTextColor(meta.color);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
        }}
        style={{ backgroundColor: meta.color, color: textColor }}
        className="flex h-6 w-full items-center justify-center rounded px-2 text-[10px] font-semibold transition-all hover:brightness-110 focus:ring-2 focus:ring-[#FACC15]/70 focus:outline-hidden"
        title={`Etapa: ${meta.label}`}
      >
        <span className="truncate">{meta.label}</span>
      </button>

      <FloatingPopover
        isOpen={isOpen}
        anchorRef={triggerRef}
        onClose={() => {
          setIsOpen(false);
        }}
        align="center"
        minWidth={168}
      >
        <div className="space-y-1 p-1">
          {STEP_STATUS_OPTIONS.map((option) => {
            const isSelected = option.value === value;
            const optionTextColor = getContrastingTextColor(option.color);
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
                style={{ backgroundColor: option.color, color: optionTextColor }}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-all hover:brightness-110"
              >
                <span>{option.label}</span>
                {isSelected && <Check className="h-3 w-3 shrink-0" />}
              </button>
            );
          })}
        </div>
      </FloatingPopover>
    </>
  );
}
