import type { BoardUserSummary, JobItem, JobPriority, JobStatus, StepStatus } from '@9board/shared';
import { ChevronDown, ChevronRight, MessageSquare, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { AssigneeCell } from './AssigneeCell';
import { DueDateCell } from './DueDateCell';
import { JobStepsPanel } from './JobStepsPanel';
import { PriorityCell } from './PriorityCell';
import { StatusCell } from './StatusCell';

export interface JobUpdatePatch {
  title?: string;
  status?: JobStatus;
  priority?: JobPriority;
  assigneeId?: string | null;
  assignee?: BoardUserSummary | null;
  dueDate?: string | null;
}

export interface StepUpdatePatch {
  title?: string;
  status?: StepStatus;
  assigneeId?: string | null;
  assignee?: BoardUserSummary | null;
  dueDate?: string | null;
}

interface JobRowProps {
  job: JobItem;
  groupColor: string;
  users: BoardUserSummary[];
  isExpanded: boolean;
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
  users,
  isExpanded,
  onToggleExpand,
  onUpdateJob,
  onRequestDeleteJob,
  onOpenJobDetails,
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
}: JobRowProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(job.title);
  const skipBlurRef = useRef(false);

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

  return (
    <>
      <tr className="group/row border-b border-[#26292E] bg-[#16181A] transition-colors hover:bg-[#1D2024]">
        {/* Sticky first column: Job title, expand steps, progress badge & updates count */}
        <td className="sticky left-0 z-10 border-r border-[#26292E] bg-[#16181A] px-3 py-1.5 transition-colors group-hover/row:bg-[#1D2024]">
          <div className="flex min-w-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onToggleExpand(job.id);
              }}
              aria-expanded={isExpanded}
              title={isExpanded ? 'Recolher subetapas' : 'Expandir subetapas'}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#6B7280] transition-colors hover:bg-[#26292E] hover:text-[#F3F4F6]"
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
                <button
                  type="button"
                  onClick={startEditTitle}
                  className="block w-full truncate rounded px-1.5 py-1 text-left text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-[#26292E]/70"
                  title={job.title}
                >
                  {job.title}
                </button>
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
              onClick={() => {
                onOpenJobDetails?.(job);
              }}
              title="Comentários e detalhes do job"
              aria-label={`Comentários do job ${job.title}`}
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] tabular-nums transition-colors ${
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

        {/* Responsável */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <AssigneeCell
            value={job.assignee}
            users={users}
            onChange={(user) => {
              onUpdateJob(job.id, {
                assigneeId: user ? user.id : null,
                assignee: user,
              });
            }}
          />
        </td>

        {/* Status */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <StatusCell
            value={job.status}
            onChange={(nextStatus) => {
              onUpdateJob(job.id, { status: nextStatus });
            }}
          />
        </td>

        {/* Prioridade */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <PriorityCell
            value={job.priority}
            onChange={(nextPriority) => {
              onUpdateJob(job.id, { priority: nextPriority });
            }}
          />
        </td>

        {/* Prazo */}
        <td className="border-r border-[#26292E]/60 px-2 py-1.5">
          <DueDateCell
            value={job.dueDate}
            isCompleted={job.status === 'DONE'}
            onChange={(nextDueDate) => {
              onUpdateJob(job.id, { dueDate: nextDueDate });
            }}
          />
        </td>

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

      {isExpanded && (
        <tr className="border-b border-[#26292E]">
          <td colSpan={6} className="p-0">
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
