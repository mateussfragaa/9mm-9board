import type { BoardUserSummary, JobStepItem, StepStatus } from '@9board/shared';
import { CheckCircle2, Circle, CornerDownRight, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { AssigneeCell } from './AssigneeCell';
import { DueDateCell } from './DueDateCell';
import { StepStatusCell } from './StatusCell';

interface StepRowProps {
  step: JobStepItem;
  users: BoardUserSummary[];
  variant: 'table' | 'drawer';
  onUpdateStep: (
    stepId: string,
    patch: {
      title?: string;
      status?: StepStatus;
      assigneeId?: string | null;
      assignee?: BoardUserSummary | null;
      dueDate?: string | null;
    },
  ) => void;
  onDeleteStep: (stepId: string) => void;
}

function StepRow({ step, users, variant, onUpdateStep, onDeleteStep }: StepRowProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(step.title);
  const skipBlurRef = useRef(false);

  const isDone = step.status === 'DONE';

  function startEdit() {
    setDraftTitle(step.title);
    setIsEditingTitle(true);
  }

  function commitTitle() {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim();
    setIsEditingTitle(false);
    if (trimmed && trimmed !== step.title) {
      onUpdateStep(step.id, { title: trimmed });
    } else {
      setDraftTitle(step.title);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      skipBlurRef.current = true;
      setDraftTitle(step.title);
      setIsEditingTitle(false);
    }
  }

  function toggleDone() {
    onUpdateStep(step.id, { status: isDone ? 'TODO' : 'DONE' });
  }

  if (variant === 'drawer') {
    return (
      <div className="group/step space-y-2 border-b border-[#26292E]/70 bg-[#121417] px-3 py-2.5 transition-colors last:border-b-0 hover:bg-[#191C21]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleDone}
            title={isDone ? 'Marcar como pendente' : 'Marcar como concluída'}
            aria-label={isDone ? `Reabrir etapa ${step.title}` : `Concluir etapa ${step.title}`}
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors ${
              isDone ? 'text-[#00C875] hover:text-[#22C55E]' : 'text-[#6B7280] hover:text-[#FACC15]'
            }`}
          >
            {isDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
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
                onKeyDown={handleKeyDown}
                className="w-full rounded border border-[#FACC15] bg-[#0E1012] px-2 py-0.5 text-xs text-[#F3F4F6] focus:outline-hidden"
              />
            ) : (
              <button
                type="button"
                onClick={startEdit}
                className={`block w-full truncate rounded px-1.5 py-0.5 text-left text-xs font-medium transition-colors hover:bg-[#1D2024] ${
                  isDone ? 'text-[#9CA3AF] line-through' : 'text-[#E5E7EB]'
                }`}
                title="Clique para editar título da etapa"
              >
                {step.title}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onDeleteStep(step.id);
            }}
            title="Excluir etapa"
            aria-label={`Excluir etapa ${step.title}`}
            className="rounded p-1 text-[#6B7280] opacity-0 transition-all group-hover/step:opacity-100 hover:bg-[#EF4444]/15 hover:text-[#EF4444] focus:opacity-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_104px_86px] items-center gap-2 pl-7">
          <AssigneeCell
            multiple={false}
            value={step.assignee}
            users={users}
            compact
            onChange={(user) => {
              onUpdateStep(step.id, {
                assigneeId: user ? user.id : null,
                assignee: user,
              });
            }}
          />
          <StepStatusCell
            value={step.status}
            onChange={(nextStatus) => {
              onUpdateStep(step.id, { status: nextStatus });
            }}
          />
          <DueDateCell
            value={step.dueDate}
            isCompleted={isDone}
            compact
            onChange={(nextDueDate) => {
              onUpdateStep(step.id, { dueDate: nextDueDate });
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="group/step grid grid-cols-[minmax(220px,1fr)_165px_124px_100px_36px] items-center gap-2 border-b border-[#26292E]/70 bg-[#121417] px-3 py-1.5 transition-colors last:border-b-0 hover:bg-[#191C21]">
      <div className="flex min-w-0 items-center gap-2">
        <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-[#4B5563]" />
        {isEditingTitle ? (
          <input
            type="text"
            autoFocus
            value={draftTitle}
            onChange={(e) => {
              setDraftTitle(e.target.value);
            }}
            onBlur={commitTitle}
            onKeyDown={handleKeyDown}
            className="w-full rounded border border-[#FACC15] bg-[#0E1012] px-2 py-0.5 text-xs text-[#F3F4F6] focus:outline-hidden"
          />
        ) : (
          <button
            type="button"
            onClick={startEdit}
            className={`min-w-0 flex-1 truncate rounded px-1.5 py-0.5 text-left text-xs transition-colors hover:bg-[#1D2024] ${
              isDone ? 'text-[#9CA3AF] line-through' : 'text-[#E5E7EB]'
            }`}
            title="Clique para editar título da etapa"
          >
            {step.title}
          </button>
        )}
      </div>

      <div>
        <AssigneeCell
          multiple={false}
          value={step.assignee}
          users={users}
          compact
          onChange={(user) => {
            onUpdateStep(step.id, {
              assigneeId: user ? user.id : null,
              assignee: user,
            });
          }}
        />
      </div>

      <div>
        <StepStatusCell
          value={step.status}
          onChange={(nextStatus) => {
            onUpdateStep(step.id, { status: nextStatus });
          }}
        />
      </div>

      <div>
        <DueDateCell
          value={step.dueDate}
          isCompleted={isDone}
          compact
          onChange={(nextDueDate) => {
            onUpdateStep(step.id, { dueDate: nextDueDate });
          }}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            onDeleteStep(step.id);
          }}
          title="Excluir etapa"
          aria-label={`Excluir etapa ${step.title}`}
          className="rounded p-1 text-[#6B7280] opacity-0 transition-all group-hover/step:opacity-100 hover:bg-[#EF4444]/15 hover:text-[#EF4444] focus:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

interface JobStepsPanelProps {
  jobId: string;
  steps: JobStepItem[];
  groupColor: string;
  users: BoardUserSummary[];
  variant?: 'table' | 'drawer';
  onCreateStep: (jobId: string, title: string) => void;
  onUpdateStep: (
    jobId: string,
    stepId: string,
    patch: {
      title?: string;
      status?: StepStatus;
      assigneeId?: string | null;
      assignee?: BoardUserSummary | null;
      dueDate?: string | null;
    },
  ) => void;
  onDeleteStep: (jobId: string, stepId: string) => void;
}

export function JobStepsPanel({
  jobId,
  steps,
  groupColor,
  users,
  variant = 'table',
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
}: JobStepsPanelProps) {
  const [newStepTitle, setNewStepTitle] = useState('');

  const doneCount = steps.filter((s) => s.status === 'DONE').length;
  const progressPercent = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  function handleAddStepKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = newStepTitle.trim();
      if (!trimmed) return;
      onCreateStep(jobId, trimmed);
      setNewStepTitle('');
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      setNewStepTitle('');
      e.currentTarget.blur();
    }
  }

  const cardContent = (
    <div
      style={{ borderLeftColor: groupColor }}
      className="overflow-hidden rounded-lg border border-[#26292E] border-l-[3px] bg-[#121417] shadow-inner"
    >
      {variant === 'drawer' ? (
        <div className="flex items-center justify-between gap-3 border-b border-[#26292E] bg-[#16181A] px-3 py-2">
          <span className="text-[10px] font-semibold tracking-[0.08em] text-[#9CA3AF] uppercase tabular-nums">
            Subetapas ({doneCount}/{steps.length})
          </span>
          {steps.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#0E1012]">
                <div
                  className="h-full rounded-full bg-[#00C875] transition-all duration-300"
                  style={{ width: `${String(progressPercent)}%` }}
                />
              </div>
              <span className="text-[10px] font-semibold text-[#9CA3AF] tabular-nums">
                {progressPercent}%
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(220px,1fr)_165px_124px_100px_36px] items-center gap-2 border-b border-[#26292E] bg-[#16181A] px-3 py-1.5 text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
          <span>Subetapas ({steps.length})</span>
          <span>Responsável</span>
          <span className="text-center">Status</span>
          <span className="text-center">Prazo</span>
          <span />
        </div>
      )}

      {steps.length === 0 ? (
        <div className="border-b border-[#26292E]/70 px-4 py-3 text-[11px] text-[#6B7280]">
          Nenhuma subetapa cadastrada ainda.
        </div>
      ) : (
        <div>
          {steps.map((step) => (
            <StepRow
              key={step.id}
              step={step}
              users={users}
              variant={variant}
              onUpdateStep={(stepId, patch) => {
                onUpdateStep(jobId, stepId, patch);
              }}
              onDeleteStep={(stepId) => {
                onDeleteStep(jobId, stepId);
              }}
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 bg-[#121417] px-3 py-2">
        <Plus className="h-3.5 w-3.5 shrink-0 text-[#6B7280]" />
        <input
          type="text"
          value={newStepTitle}
          onChange={(e) => {
            setNewStepTitle(e.target.value);
          }}
          onKeyDown={handleAddStepKeyDown}
          placeholder="+ Adicionar etapa..."
          className="w-full bg-transparent py-0.5 text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:outline-hidden"
        />
        {newStepTitle.trim().length > 0 && (
          <span className="shrink-0 rounded border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] text-[#9CA3AF]">
            Enter ↵
          </span>
        )}
      </div>
    </div>
  );

  if (variant === 'drawer') {
    return cardContent;
  }

  return <div className="bg-[#0E1012]/70 py-2.5 pr-4 pl-9">{cardContent}</div>;
}
