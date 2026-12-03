import type {
  BoardColumnItem,
  BoardLabelItem,
  BoardUserSummary,
  JobItem,
  JobPriority,
  JobStatus,
  StepStatus,
} from '@9board/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  GripVertical,
  Maximize2,
  MessageSquare,
  Trash2,
} from 'lucide-react';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { getContrastingTextColor, isJobStatusDone, resolveLabelMeta } from '../board.utils';
import { AssigneeCell } from './AssigneeCell';
import { CustomColumnCell } from './CustomColumnCell';
import { DueDateCell } from './DueDateCell';
import { EstimatedHoursCell } from './EstimatedHoursCell';
import { JobStepsPanel } from './JobStepsPanel';
import type { LabelManagementHandlers } from './LabelEditorPopover';
import { PriorityCell } from './PriorityCell';
import { StatusCell } from './StatusCell';
import { AssigneeAvatarGroup } from './UserAvatar';

export interface JobUpdatePatch {
  title?: string;
  description?: string | null;
  status?: JobStatus;
  priority?: JobPriority;
  assigneeIds?: string[];
  assignees?: BoardUserSummary[];
  estimatedHours?: number | null;
  dailyHours?: Record<string, number> | null;
  startDate?: string | null;
  dueDate?: string | null;
  groupId?: string;
  position?: number;
  columnValues?: Record<string, string | null>;
}

export interface StepUpdatePatch {
  title?: string;
  status?: StepStatus;
  assigneeId?: string | null;
  assignee?: BoardUserSummary | null;
  startDate?: string | null;
  dueDate?: string | null;
}

interface JobRowProps extends LabelManagementHandlers {
  job: JobItem;
  groupColor: string;
  columns: BoardColumnItem[];
  labels: BoardLabelItem[];
  users: BoardUserSummary[];
  isExpanded: boolean;
  isDndEnabled: boolean;
  isSelected: boolean;
  canManageLabels: boolean;
  onToggleSelect: (jobId: string) => void;
  onToggleExpand: (jobId: string) => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onRequestDeleteJob: (job: JobItem) => void;
  onOpenJobDetails?: (job: JobItem) => void;
  onCreateStep: (jobId: string, title: string) => void;
  onUpdateStep: (jobId: string, stepId: string, patch: StepUpdatePatch) => void;
  onDeleteStep: (jobId: string, stepId: string) => void;
}

export function JobRow({
  job,
  groupColor,
  columns,
  labels,
  users,
  isExpanded,
  isDndEnabled,
  isSelected,
  canManageLabels,
  onToggleSelect,
  onToggleExpand,
  onUpdateJob,
  onRequestDeleteJob,
  onOpenJobDetails,
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: JobRowProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(job.title);
  const skipBlurRef = useRef(false);

  const isTempJob = job.id.startsWith('temp-');

  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: job.id,
    disabled: !isDndEnabled || isTempJob,
    data: {
      type: 'job',
      groupId: job.groupId,
      job,
    },
  });

  const rowStyle: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const totalSteps = job.steps.length;
  const doneSteps = job.steps.filter((s) => s.status === 'DONE').length;
  const allStepsDone = totalSteps > 0 && doneSteps === totalSteps;

  function startEditTitle() {
    setDraftTitle(job.title);
    setIsEditingTitle(true);
  }

  function commitTitle() {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim();
    setIsEditingTitle(false);
    if (trimmed && trimmed !== job.title) {
      onUpdateJob(job.id, { title: trimmed });
    } else {
      setDraftTitle(job.title);
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      skipBlurRef.current = true;
      setDraftTitle(job.title);
      setIsEditingTitle(false);
    }
  }

  const rowBgClass = isSelected
    ? 'bg-[#1F2229] hover:bg-[#242830]'
    : 'bg-[#16181A] hover:bg-[#1D2024]';

  const stickyTdBgClass = isSelected
    ? 'bg-[#1F2229] group-hover/row:bg-[#242830]'
    : 'bg-[#16181A] group-hover/row:bg-[#1D2024]';

  return (
    <>
      <tr
        ref={setNodeRef}
        style={rowStyle}
        className={`group/row border-b border-[#26292E] transition-colors ${rowBgClass} ${
          isDragging ? 'opacity-30' : ''
        }`}
      >
        {/* Sticky first column: Drag handle, Checkbox, Expand steps, Title + Abrir hover, Progress & Updates */}
        <td
          className={`sticky left-0 z-10 border-r border-[#26292E] px-2.5 py-1.5 transition-colors ${stickyTdBgClass}`}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {isDndEnabled && (
              <button
                ref={setActivatorNodeRef}
                type="button"
                disabled={isTempJob}
                {...attributes}
                {...listeners}
                title="Arrastar para reordenar ou mover de grupo"
                aria-label={`Arrastar job ${job.title}`}
                className="flex h-6 w-4 shrink-0 touch-none cursor-grab items-center justify-center rounded text-[#6B7280] opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-[#FACC15] focus:opacity-100 active:cursor-grabbing disabled:pointer-events-none disabled:opacity-0"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              role="checkbox"
              aria-checked={isSelected}
              disabled={isTempJob}
              onClick={() => {
                onToggleSelect(job.id);
              }}
              title={isSelected ? 'Desmarcar job' : 'Selecionar job'}
              aria-label={`Selecionar job ${job.title}`}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors focus:ring-2 focus:ring-[#FACC15]/60 focus:outline-hidden disabled:cursor-not-allowed disabled:opacity-40 ${
                isSelected
                  ? 'border-[#FACC15] bg-[#FACC15] text-[#0E1012]'
                  : 'border-[#3A3F47] bg-[#0E1012]/80 text-transparent hover:border-[#FACC15]/70'
              }`}
            >
              {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleExpand(job.id);
              }}
              aria-expanded={isExpanded}
              title={isExpanded ? 'Recolher subetapas' : 'Expandir subetapas'}
              className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-[#6B7280] transition-colors hover:bg-[#26292E] hover:text-[#F3F4F6]"
            >
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="min-w-0 flex-1">
              {isEditingTitle ? (
                <input
                  type="text"
                  autoFocus
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                  }}
                  onBlur={commitTitle}
                  onKeyDown={handleTitleKeyDown}
                  className="w-full rounded border border-[#FACC15] bg-[#0E1012] px-2 py-1 text-xs font-medium text-[#F3F4F6] focus:outline-hidden"
                />
              ) : (
                <div className="flex min-w-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={startEditTitle}
                    className="min-w-0 flex-1 truncate rounded px-1.5 py-1 text-left text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-[#26292E]/70"
                    title={job.title}
                  >
                    {job.title}
                  </button>

                  {onOpenJobDetails && !isTempJob && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenJobDetails(job);
                      }}
                      title="Abrir detalhes do job"
                      aria-label={`Abrir detalhes do job ${job.title}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-[#26292E] bg-[#0E1012]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#9CA3AF] opacity-0 transition-all group-hover/row:opacity-100 hover:border-[#FACC15]/50 hover:text-[#FACC15] focus:opacity-100"
                    >
                      <Maximize2 className="h-2.5 w-2.5" />
                      <span>Abrir</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {totalSteps > 0 && (
              <button
                type="button"
                onClick={() => {
                  onToggleExpand(job.id);
                }}
                title={`${String(doneSteps)} de ${String(totalSteps)} subetapas concluídas`}
                className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors ${
                  allStepsDone
                    ? 'border-[#00C875]/40 bg-[#00C875]/15 text-[#00C875]'
                    : 'border-[#26292E] bg-[#0E1012] text-[#9CA3AF] hover:border-[#3A3F47]'
                }`}
              >
                {doneSteps}/{totalSteps}
              </button>
            )}

            <button
              type="button"
              disabled={isTempJob}
              onClick={() => {
                onOpenJobDetails?.(job);
              }}
              title="Comentários e detalhes do job"
              aria-label={`Comentários do job ${job.title}`}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] tabular-nums transition-colors disabled:opacity-40 ${
                job.updatesCount > 0
                  ? 'bg-[#3B82F6]/12 text-[#60A5FA] hover:bg-[#3B82F6]/20'
                  : 'text-[#6B7280] hover:bg-[#26292E] hover:text-[#D1D5DB]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {job.updatesCount > 0 && <span>{job.updatesCount}</span>}
            </button>
          </div>
        </td>

        {/* Responsáveis */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <AssigneeCell
            value={job.assignees}
            users={users}
            onChange={(nextAssignees) => {
              onUpdateJob(job.id, {
                assigneeIds: nextAssignees.map((u) => u.id),
                assignees: nextAssignees,
              });
            }}
          />
        </td>

        {/* Status */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <StatusCell
            value={job.status}
            labels={labels}
            canManageLabels={canManageLabels}
            onChange={(nextStatus) => {
              onUpdateJob(job.id, { status: nextStatus });
            }}
            onCreateLabel={onCreateLabel}
            onUpdateLabel={onUpdateLabel}
            onDeleteLabel={onDeleteLabel}
          />
        </td>

        {/* Prioridade */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <PriorityCell
            value={job.priority}
            labels={labels}
            canManageLabels={canManageLabels}
            onChange={(nextPriority) => {
              onUpdateJob(job.id, { priority: nextPriority });
            }}
            onCreateLabel={onCreateLabel}
            onUpdateLabel={onUpdateLabel}
            onDeleteLabel={onDeleteLabel}
          />
        </td>

        {/* Prazo */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <DueDateCell
            value={job.dueDate}
            isCompleted={isJobStatusDone(job.status, labels)}
            onChange={(nextDueDate) => {
              onUpdateJob(job.id, { dueDate: nextDueDate });
            }}
          />
        </td>

        {/* Horas Estimadas */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <EstimatedHoursCell
            value={job.estimatedHours}
            onChange={(nextHours) => {
              onUpdateJob(job.id, { estimatedHours: nextHours });
            }}
          />
        </td>

        {/* Colunas Customizáveis */}
        {columns.map((column) => (
          <td key={column.id} className="border-r border-[#26292E]/60 px-2 py-1.5">
            <CustomColumnCell
              column={column}
              value={job.columnValues[column.id]}
              onChange={(nextValue) => {
                onUpdateJob(job.id, {
                  columnValues: { [column.id]: nextValue },
                });
              }}
            />
          </td>
        ))}

        {/* Quick row actions */}
        <td className="px-2 py-1.5 text-center">
          <button
            type="button"
            onClick={() => {
              onRequestDeleteJob(job);
            }}
            title="Excluir job"
            aria-label={`Excluir job ${job.title}`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] opacity-0 transition-all group-hover/row:opacity-100 hover:bg-[#EF4444]/15 hover:text-[#EF4444] focus:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </td>
      </tr>

      {isExpanded && !isDragging && (
        <tr className="border-b border-[#26292E]">
          <td colSpan={7 + columns.length} className="p-0">
            <JobStepsPanel
              jobId={job.id}
              steps={job.steps}
              groupColor={groupColor}
              users={users}
              onCreateStep={onCreateStep}
              onUpdateStep={onUpdateStep}
              onDeleteStep={onDeleteStep}
            />
          </td>
        </tr>
      )}
    </>
  );
}

interface JobDragOverlayProps {
  job: JobItem;
  groupColor: string;
  labels?: ReadonlyArray<BoardLabelItem> | undefined;
}

export function JobDragOverlay({ job, groupColor, labels }: JobDragOverlayProps) {
  const statusMeta = resolveLabelMeta(labels, 'STATUS', job.status);
  const statusTextColor = getContrastingTextColor(statusMeta.color);
  const priorityMeta = resolveLabelMeta(labels, 'PRIORITY', job.priority);

  return (
    <div
      style={{ borderLeftColor: groupColor }}
      className="flex max-w-[680px] items-center gap-3 rounded-xl border border-[#FACC15]/70 border-l-4 bg-[#1D2024]/95 px-3.5 py-2.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] ring-1 ring-black/40 backdrop-blur-sm"
    >
      <GripVertical className="h-4 w-4 shrink-0 text-[#FACC15]" />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#F3F4F6]">
        {job.title}
      </span>
      <AssigneeAvatarGroup
        assignees={job.assignees}
        size="xs"
        ringClassName="ring-2 ring-[#1D2024]"
      />
      <span
        style={{ backgroundColor: statusMeta.color, color: statusTextColor }}
        className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold"
      >
        {statusMeta.label}
      </span>
      <span
        style={{
          backgroundColor: `${priorityMeta.color}1F`,
          borderColor: `${priorityMeta.color}55`,
          color: priorityMeta.color,
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
      >
        <Flag className="h-3 w-3" />
        {priorityMeta.label}
      </span>
    </div>
  );
}
