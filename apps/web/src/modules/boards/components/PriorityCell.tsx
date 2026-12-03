import type { BoardLabelItem, JobPriority } from '@9board/shared';
import { Flag } from 'lucide-react';
import { useRef, useState } from 'react';
import { getBoardLabelsByKind, resolveLabelMeta } from '../board.utils';
import { FloatingPopover } from './FloatingPopover';
import { LabelEditorPopover, type LabelManagementHandlers } from './LabelEditorPopover';

interface PriorityCellProps extends LabelManagementHandlers {
  value: JobPriority;
  labels?: ReadonlyArray<BoardLabelItem> | undefined;
  canManageLabels?: boolean | undefined;
  onChange: (nextPriority: JobPriority) => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export function PriorityCell({
  value,
  labels,
  canManageLabels = false,
  onChange,
  compact = false,
  fullWidth = true,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: PriorityCellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const priorityLabels = getBoardLabelsByKind(labels, 'PRIORITY');
  const meta = resolveLabelMeta(labels, 'PRIORITY', value);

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
        minWidth={184}
      >
        <LabelEditorPopover
          kind="PRIORITY"
          value={value}
          labels={priorityLabels}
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
