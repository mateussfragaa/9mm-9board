import type { BoardUserSummary, JobStepItem, StepStatus } from '@9board/shared';
import { CornerDownRight, Plus, Trash2 } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { AssigneeCell } from './AssigneeCell';
import { DueDateCell } from './DueDateCell';
import { StepStatusCell } from './StatusCell';

interface StepRowProps {
  step: JobStepItem;
  users: BoardUserSummary[];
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

function StepRow({ step, users, onUpdateStep, onDeleteStep }: StepRowProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(step.title);
  const skipBlurRef = useRef(false);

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
      skipBlurRef.current = true;
      setDraftTitle(step.title);
      setIsEditingTitle(false);
    }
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
              step.status === 'DONE' ? 'text-[#9CA3AF] line-through' : 'text-[#E5E7EB]'
            }`}
            title="Clique para editar título da etapa"
          >
            {step.title}
          </button>
        )}
      </div>

      <div>
        <AssigneeCell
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
          isCompleted={step.status === 'DONE'}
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
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
}: JobStepsPanelProps) {
  const [newStepTitle, setNewStepTitle] = useState('');

  function handleAddStepKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = newStepTitle.trim();
      if (!trimmed) return;
      onCreateStep(jobId, trimmed);
      setNewStepTitle('');
    } else if (e.key === 'Escape') {
      setNewStepTitle('');
      e.currentTarget.blur();
    }
  }

  return (
    <div className="bg-[#0E1012]/70 py-2.5 pr-4 pl-9">
      <div
        style={{ borderLeftColor: groupColor }}
        className="overflow-hidden rounded-lg border border-[#26292E] border-l-[3px] bg-[#121417] shadow-inner"
      >
        <div className="grid grid-cols-[minmax(220px,1fr)_165px_124px_100px_36px] items-center gap-2 border-b border-[#26292E] bg-[#16181A] px-3 py-1.5 text-[10px] font-semibold tracking-wider text-[#6B7280] uppercase">
          <span>Subetapas ({steps.length})</span>
          <span>Responsável</span>
          <span className="text-center">Status</span>
          <span className="text-center">Prazo</span>
          <span />
        </div>

        {steps.length === 0 ? (
          <div className="border-b border-[#26292E]/70 px-4 py-2.5 text-[11px] text-[#6B7280]">
            Nenhuma subetapa cadastrada ainda.
          </div>
        ) : (
          <div>
            {steps.map((step) => (
              <StepRow
                key={step.id}
                step={step}
                users={users}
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

        <div className="flex items-center gap-2 bg-[#121417] px-3 py-1.5">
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
        </div>
      </div>
    </div>
  );
}
