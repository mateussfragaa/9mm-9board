import type { BoardLabelItem, BoardUserSummary, JobItem } from '@9board/shared';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, Flag, ListChecks, MessageSquare } from 'lucide-react';
import type { CSSProperties } from 'react';
import {
  formatDueDateShort,
  getDueDateState,
  isJobStatusDone,
  resolveLabelMeta,
  type KanbanGroupInfo,
} from '../board.utils';
import { AssigneeCell } from './AssigneeCell';
import { DueDateCell } from './DueDateCell';
import type { JobUpdatePatch } from './JobRow';
import type { LabelManagementHandlers } from './LabelEditorPopover';
import { PriorityCell } from './PriorityCell';
import { UserAvatar } from './UserAvatar';

interface KanbanJobCardProps extends LabelManagementHandlers {
  job: JobItem;
  group: KanbanGroupInfo;
  labels: BoardLabelItem[];
  canManageLabels: boolean;
  users: BoardUserSummary[];
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onOpenJobDetails: (job: JobItem) => void;
}

export function KanbanJobCard({
  job,
  group,
  labels,
  canManageLabels,
  users,
  onUpdateJob,
  onOpenJobDetails,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: KanbanJobCardProps) {
  const isTempJob = job.id.startsWith('temp-');

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: job.id,
    disabled: isTempJob,
    data: {
      type: 'kanban-job',
      status: job.status,
      job,
    },
  });

  const cardStyle: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    borderLeftColor: group.color,
  };

  const totalSteps = job.steps.length;
  const doneSteps = job.steps.filter((s) => s.status === 'DONE').length;
  const allStepsDone = totalSteps > 0 && doneSteps === totalSteps;
  const isDone = isJobStatusDone(job.status, labels);

  return (
    <div
      ref={setNodeRef}
      style={cardStyle}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (!isTempJob) {
          onOpenJobDetails(job);
        }
      }}
      className={`group/card relative flex flex-col gap-2.5 rounded-xl border border-[#26292E] border-l-[3px] bg-[#16181A] p-3 text-left shadow-xs transition-colors hover:border-[#3A3F47] hover:bg-[#1B1E23] ${
        isTempJob ? 'cursor-default opacity-75' : 'touch-none cursor-grab active:cursor-grabbing'
      } ${isDragging ? 'opacity-30 ring-1 ring-[#FACC15]/50' : ''}`}
    >
      {/* Discrete Group Header */}
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: group.color }}
        />
        <span className="truncate text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
          {group.name}
        </span>
      </div>

      {/* Job Title */}
      <p className="line-clamp-2 text-[13px] leading-snug font-medium text-[#F3F4F6] transition-colors group-hover/card:text-white">
        {job.title}
      </p>

      {/* Quick-action Footer */}
      <div
        onClick={(e) => {
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#26292E]/70 pt-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <PriorityCell
            value={job.priority}
            labels={labels}
            canManageLabels={canManageLabels}
            compact
            fullWidth={false}
            onChange={(nextPriority) => {
              onUpdateJob(job.id, { priority: nextPriority });
            }}
            onCreateLabel={onCreateLabel}
            onUpdateLabel={onUpdateLabel}
            onDeleteLabel={onDeleteLabel}
          />

          <DueDateCell
            value={job.dueDate}
            isCompleted={isDone}
            compact
            fullWidth={false}
            onChange={(nextDueDate) => {
              onUpdateJob(job.id, { dueDate: nextDueDate });
            }}
          />
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {totalSteps > 0 && (
            <button
              type="button"
              disabled={isTempJob}
              onClick={(e) => {
                e.stopPropagation();
                onOpenJobDetails(job);
              }}
              title={`${String(doneSteps)} de ${String(totalSteps)} subetapas concluídas`}
              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors ${
                allStepsDone
                  ? 'border-[#00C875]/35 bg-[#00C875]/12 text-[#00C875]'
                  : 'border-[#26292E] bg-[#0E1012]/80 text-[#9CA3AF] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
              }`}
            >
              <ListChecks className="h-3 w-3 shrink-0" />
              <span>
                {doneSteps}/{totalSteps}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={isTempJob}
            onClick={(e) => {
              e.stopPropagation();
              onOpenJobDetails(job);
            }}
            title="Updates e comentários"
            aria-label={`${String(job.updatesCount)} updates`}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors disabled:opacity-40 ${
              job.updatesCount > 0
                ? 'bg-[#3B82F6]/12 text-[#60A5FA] hover:bg-[#3B82F6]/20'
                : 'text-[#6B7280] hover:bg-[#26292E] hover:text-[#D1D5DB]'
            }`}
          >
            <MessageSquare className="h-3 w-3 shrink-0" />
            <span>{job.updatesCount}</span>
          </button>

          <AssigneeCell
            value={job.assignee}
            users={users}
            avatarOnly
            onChange={(user) => {
              onUpdateJob(job.id, {
                assigneeId: user ? user.id : null,
                assignee: user,
              });
            }}
          />
        </div>
      </div>
    </div>
  );
}

interface KanbanJobCardOverlayProps {
  job: JobItem;
  group: KanbanGroupInfo;
  labels: BoardLabelItem[];
}

export function KanbanJobCardOverlay({ job, group, labels }: KanbanJobCardOverlayProps) {
  const priorityMeta = resolveLabelMeta(labels, 'PRIORITY', job.priority);
  const dueDateFormatted = formatDueDateShort(job.dueDate);
  const isDone = isJobStatusDone(job.status, labels);
  const dueState = getDueDateState(job.dueDate, isDone);
  const totalSteps = job.steps.length;
  const doneSteps = job.steps.filter((s) => s.status === 'DONE').length;

  const dueBadgeStyles =
    dueState === 'overdue'
      ? 'border-[#EF4444]/35 bg-[#EF4444]/12 text-[#FCA5A5]'
      : dueState === 'today'
        ? 'border-[#FDAB3D]/40 bg-[#FDAB3D]/15 text-[#FCD34D]'
        : dueState === 'completed'
          ? 'border-[#00C875]/30 bg-[#00C875]/10 text-[#6EE7B7]'
          : 'border-[#26292E] bg-[#0E1012]/60 text-[#D1D5DB]';

  return (
    <div
      style={{ borderLeftColor: group.color }}
      className="flex w-[286px] rotate-[1.5deg] flex-col gap-2.5 rounded-xl border border-[#FACC15]/75 border-l-[3px] bg-[#1D2024]/95 p-3 text-left shadow-[0_22px_50px_rgba(0,0,0,0.7)] ring-1 ring-black/50 backdrop-blur-sm"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ backgroundColor: group.color }}
        />
        <span className="truncate text-[10px] font-semibold tracking-wide text-[#9CA3AF] uppercase">
          {group.name}
        </span>
      </div>

      <p className="line-clamp-2 text-[13px] leading-snug font-medium text-[#F3F4F6]">
        {job.title}
      </p>

      <div className="flex items-center justify-between gap-1.5 border-t border-[#26292E]/70 pt-2">
        <div className="flex items-center gap-1.5">
          <span
            style={{
              backgroundColor: `${priorityMeta.color}1F`,
              borderColor: `${priorityMeta.color}55`,
              color: priorityMeta.color,
            }}
            className="inline-flex h-6 items-center gap-1 rounded-full border px-2 text-[10px] font-semibold"
          >
            <Flag className="h-2.5 w-2.5 shrink-0" />
            <span>{priorityMeta.label}</span>
          </span>

          {dueDateFormatted && (
            <span
              className={`inline-flex h-6 items-center gap-1 rounded-md border px-1.5 text-[11px] tabular-nums ${dueBadgeStyles}`}
            >
              <Calendar className="h-3 w-3 shrink-0" />
              <span>{dueDateFormatted}</span>
            </span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          {totalSteps > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012]/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#9CA3AF] tabular-nums">
              <ListChecks className="h-3 w-3 shrink-0" />
              <span>
                {doneSteps}/{totalSteps}
              </span>
            </span>
          )}

          <span className="inline-flex items-center gap-1 px-1 py-0.5 text-[10px] font-semibold text-[#9CA3AF] tabular-nums">
            <MessageSquare className="h-3 w-3 shrink-0" />
            <span>{job.updatesCount}</span>
          </span>

          {job.assignee && (
            <UserAvatar
              id={job.assignee.id}
              name={job.assignee.name}
              avatarUrl={job.assignee.avatarUrl}
              size="sm"
            />
          )}
        </div>
      </div>
    </div>
  );
}
