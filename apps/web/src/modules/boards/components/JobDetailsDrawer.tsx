import {
  isManagerRole,
  type BoardColumnItem,
  type BoardLabelItem,
  type BoardUserSummary,
  type JobItem,
  type JobUpdateItem,
} from '@9board/shared';
import { FileText, Loader2, MessageSquare, RotateCcw, Save, Send, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { useAuth } from '../../../features/auth';
import { ApiError } from '../../../lib/api';
import {
  extractDateKey,
  formatAbsoluteDateTime,
  formatRelativeDateTime,
  isJobStatusDone,
} from '../board.utils';
import { createJobUpdate, deleteJobUpdate, listJobUpdates } from '../boards.api';
import { AssigneeCell } from './AssigneeCell';
import { CustomColumnCell } from './CustomColumnCell';
import { DueDateCell } from './DueDateCell';
import { EstimatedHoursCell } from './EstimatedHoursCell';
import type { JobUpdatePatch, StepUpdatePatch } from './JobRow';
import { JobStepsPanel } from './JobStepsPanel';
import type { LabelManagementHandlers } from './LabelEditorPopover';
import { PriorityCell } from './PriorityCell';
import { StatusCell } from './StatusCell';
import { UserAvatar } from './UserAvatar';

type DrawerTab = 'updates' | 'briefing';

interface JobGroupBadgeInfo {
  id: string;
  name: string;
  color: string;
}

interface JobDetailsDrawerProps extends LabelManagementHandlers {
  job: JobItem | null;
  group: JobGroupBadgeInfo | null;
  columns?: BoardColumnItem[] | undefined;
  labels?: BoardLabelItem[] | undefined;
  canManageLabels?: boolean | undefined;
  users: BoardUserSummary[];
  isModalBlockingEscape?: boolean;
  onClose: () => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onSaveDescription: (jobId: string, description: string | null) => Promise<boolean>;
  onRequestDeleteJob: (job: JobItem) => void;
  onCreateStep: (jobId: string, title: string) => void;
  onUpdateStep: (jobId: string, stepId: string, patch: StepUpdatePatch) => void;
  onDeleteStep: (jobId: string, stepId: string) => void;
  onSyncUpdatesCount: (jobId: string, updatesCount: number) => void;
  onToast: (type: 'error' | 'success', message: string) => void;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

export function JobDetailsDrawer({
  job,
  group,
  columns = [],
  labels,
  canManageLabels = false,
  users,
  isModalBlockingEscape = false,
  onClose,
  onUpdateJob,
  onSaveDescription,
  onRequestDeleteJob,
  onCreateStep,
  onUpdateStep,
  onDeleteStep,
  onSyncUpdatesCount,
  onToast,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: JobDetailsDrawerProps) {
  const { user: currentUser } = useAuth();

  // Slide-in / slide-out transition state
  const [cachedJob, setCachedJob] = useState<JobItem | null>(job);
  const [cachedGroup, setCachedGroup] = useState<JobGroupBadgeInfo | null>(group);
  const [isVisible, setIsVisible] = useState(false);

  const [activeTab, setActiveTab] = useState<DrawerTab>('updates');

  // Inline title editing
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const skipTitleBlurRef = useRef(false);

  // Updates tab state
  const [updates, setUpdates] = useState<JobUpdateItem[]>([]);
  const [isLoadingUpdates, setIsLoadingUpdates] = useState(false);
  const [updatesError, setUpdatesError] = useState<string | null>(null);
  const [updatesReloadNonce, setUpdatesReloadNonce] = useState(0);
  const [draftUpdate, setDraftUpdate] = useState('');
  const [isComposerExpanded, setIsComposerExpanded] = useState(false);
  const [isSubmittingUpdate, setIsSubmittingUpdate] = useState(false);
  const [, setRelativeTimeTick] = useState(0);

  // Briefing / description state
  const [draftDescription, setDraftDescription] = useState('');
  const [isSavingDescription, setIsSavingDescription] = useState(false);
  const [descriptionSavedFeedback, setDescriptionSavedFeedback] = useState(false);
  const isDescriptionFocusedRef = useRef(false);
  const isSavingDescriptionRef = useRef(false);
  const savedFeedbackTimerRef = useRef<number | null>(null);

  const currentJob = job ?? cachedJob;
  const currentGroup = group ?? cachedGroup;
  const openJobId = job?.id ?? null;
  const openJobDescription = job?.description ?? null;

  // Handle open/close animation frames
  useEffect(() => {
    if (job) {
      setCachedJob(job);
      setCachedGroup(group);
      const rafId = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => {
        window.cancelAnimationFrame(rafId);
      };
    }

    setIsVisible(false);
    const timeoutId = window.setTimeout(() => {
      setCachedJob(null);
      setCachedGroup(null);
    }, 220);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [job, group]);

  // Reset per-job UI state when switching to a different job
  useEffect(() => {
    if (!openJobId) return;
    setActiveTab('updates');
    setIsEditingTitle(false);
    setDraftUpdate('');
    setIsComposerExpanded(false);
    setDescriptionSavedFeedback(false);
  }, [openJobId]);

  // Sync draft description when job switches or external description changes while unfocused
  useEffect(() => {
    if (!openJobId) return;
    if (!isDescriptionFocusedRef.current && !isSavingDescriptionRef.current) {
      setDraftDescription(openJobDescription ?? '');
    }
  }, [openJobId, openJobDescription]);

  // Fetch updates timeline for open job
  useEffect(() => {
    if (!openJobId) return;
    let cancelled = false;
    setIsLoadingUpdates(true);
    setUpdatesError(null);
    setUpdates([]);

    void listJobUpdates(openJobId)
      .then((res) => {
        if (cancelled) return;
        setUpdates(res.updates);
        onSyncUpdatesCount(openJobId, res.updates.length);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setUpdatesError(getApiErrorMessage(err, 'Não foi possível carregar os updates.'));
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingUpdates(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [openJobId, updatesReloadNonce, onSyncUpdatesCount]);

  // Keep relative timestamps fresh every minute while drawer is open
  useEffect(() => {
    if (!openJobId || activeTab !== 'updates') return;
    const intervalId = window.setInterval(() => {
      setRelativeTimeTick((t) => t + 1);
    }, 60_000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [openJobId, activeTab]);

  // Close drawer with Escape (bubble phase so FloatingPopover capture-phase Esc closes popover first)
  useEffect(() => {
    if (!openJobId) return;

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape' && !isModalBlockingEscape) {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openJobId, isModalBlockingEscape, onClose]);

  useEffect(() => {
    return () => {
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, []);

  if (!currentJob) return null;

  const jobForRender = currentJob;
  const totalSteps = jobForRender.steps.length;
  const doneSteps = jobForRender.steps.filter((s) => s.status === 'DONE').length;

  const trimmedDraftDesc = draftDescription.trim();
  const normalizedDraftDesc = trimmedDraftDesc.length > 0 ? trimmedDraftDesc : null;
  const isDescriptionDirty = normalizedDraftDesc !== (jobForRender.description ?? null);

  function startTitleEdit() {
    setDraftTitle(jobForRender.title);
    setIsEditingTitle(true);
  }

  function commitTitleEdit() {
    if (skipTitleBlurRef.current) {
      skipTitleBlurRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim();
    setIsEditingTitle(false);
    if (trimmed && trimmed !== jobForRender.title) {
      onUpdateJob(jobForRender.id, { title: trimmed });
    } else {
      setDraftTitle(jobForRender.title);
    }
  }

  function handleTitleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      skipTitleBlurRef.current = true;
      setDraftTitle(jobForRender.title);
      setIsEditingTitle(false);
    }
  }

  async function handleSubmitUpdate() {
    const content = draftUpdate.trim();
    if (!content || isSubmittingUpdate) return;

    setIsSubmittingUpdate(true);
    try {
      const res = await createJobUpdate(jobForRender.id, { content });
      setUpdates((prev) => {
        const next = [res.update, ...prev];
        onSyncUpdatesCount(jobForRender.id, next.length);
        return next;
      });
      setDraftUpdate('');
      setIsComposerExpanded(false);
    } catch (err: unknown) {
      onToast('error', getApiErrorMessage(err, 'Erro ao publicar update.'));
    } finally {
      setIsSubmittingUpdate(false);
    }
  }

  function handleUpdateComposerKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmitUpdate();
    } else if (e.key === 'Escape' && draftUpdate.trim().length === 0) {
      e.stopPropagation();
      setIsComposerExpanded(false);
      e.currentTarget.blur();
    }
  }

  function handleComposerWrapperBlur(e: FocusEvent<HTMLDivElement>) {
    if (
      !e.currentTarget.contains(e.relatedTarget) &&
      draftUpdate.trim().length === 0 &&
      !isSubmittingUpdate
    ) {
      setIsComposerExpanded(false);
    }
  }

  function handleDeleteUpdate(updateId: string) {
    const previous = updates;
    const next = previous.filter((u) => u.id !== updateId);
    setUpdates(next);
    onSyncUpdatesCount(jobForRender.id, next.length);

    void deleteJobUpdate(updateId).catch((err: unknown) => {
      setUpdates(previous);
      onSyncUpdatesCount(jobForRender.id, previous.length);
      onToast('error', getApiErrorMessage(err, 'Erro ao excluir update.'));
    });
  }

  async function handleSaveBriefing() {
    if (!isDescriptionDirty || isSavingDescriptionRef.current) return;
    const targetJobId = jobForRender.id;
    const targetDescription = normalizedDraftDesc;
    isSavingDescriptionRef.current = true;
    setIsSavingDescription(true);
    let saved = false;
    try {
      saved = await onSaveDescription(targetJobId, targetDescription);
    } finally {
      isSavingDescriptionRef.current = false;
      setIsSavingDescription(false);
    }

    if (saved) {
      if (openJobId === targetJobId) {
        setDraftDescription(targetDescription ?? '');
      }
      setDescriptionSavedFeedback(true);
      if (savedFeedbackTimerRef.current !== null) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
      savedFeedbackTimerRef.current = window.setTimeout(() => {
        setDescriptionSavedFeedback(false);
      }, 2200);
    }
  }

  function handleBriefingKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSaveBriefing();
    }
  }

  const startDateKey = extractDateKey(jobForRender.startDate);
  const dueDateKey = extractDateKey(jobForRender.dueDate);
  const hasInvertedDates =
    startDateKey !== null && dueDateKey !== null && startDateKey > dueDateKey;

  const isExpandedUI = isComposerExpanded || draftUpdate.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes do job ${jobForRender.title}`}
      className="fixed inset-0 z-40 flex justify-end"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-black/60 backdrop-blur-[1px] transition-opacity duration-200 ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Drawer Panel */}
      <aside
        className={`relative z-10 flex h-full w-full max-w-[540px] flex-col border-l border-[#26292E] bg-[#16181A] shadow-2xl transition-transform duration-200 ease-out ${
          isVisible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <header className="shrink-0 space-y-3.5 border-b border-[#26292E] bg-[#16181A] px-5 pt-4 pb-3.5">
          {/* Top overline + Group badge + Close/Delete */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Detalhes do Job
              </span>
              {currentGroup && (
                <span
                  style={{
                    backgroundColor: `${currentGroup.color}18`,
                    borderColor: `${currentGroup.color}4D`,
                  }}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium text-[#E5E7EB]"
                >
                  <span
                    style={{ backgroundColor: currentGroup.color }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                  <span className="truncate">{currentGroup.name}</span>
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onRequestDeleteJob(jobForRender);
                }}
                title="Excluir job"
                aria-label={`Excluir job ${jobForRender.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA3AF] transition-colors hover:bg-[#EF4444]/15 hover:text-[#EF4444]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                title="Fechar (Esc)"
                aria-label="Fechar detalhes do job"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Inline Editable Title */}
          <div>
            {isEditingTitle ? (
              <input
                type="text"
                autoFocus
                maxLength={200}
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                }}
                onBlur={commitTitleEdit}
                onKeyDown={handleTitleKeyDown}
                className="w-full rounded-lg border border-[#FACC15] bg-[#0E1012] px-2.5 py-1.5 text-base font-bold text-[#F3F4F6] focus:outline-hidden"
              />
            ) : (
              <button
                type="button"
                onClick={startTitleEdit}
                title="Clique para editar o título"
                className="-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-1 text-left text-base font-bold leading-snug text-[#F3F4F6] transition-colors hover:bg-[#1D2024]"
              >
                {jobForRender.title}
              </button>
            )}
          </div>

          {/* Compact Metadata Grid (Status, Prioridade, Início, Prazo, Responsável) */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#26292E] bg-[#121417] p-3">
            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Status
              </span>
              <StatusCell
                value={jobForRender.status}
                labels={labels}
                canManageLabels={canManageLabels}
                onChange={(nextStatus) => {
                  onUpdateJob(jobForRender.id, { status: nextStatus });
                }}
                onCreateLabel={onCreateLabel}
                onUpdateLabel={onUpdateLabel}
                onDeleteLabel={onDeleteLabel}
              />
            </div>

            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Prioridade
              </span>
              <PriorityCell
                value={jobForRender.priority}
                labels={labels}
                canManageLabels={canManageLabels}
                onChange={(nextPriority) => {
                  onUpdateJob(jobForRender.id, { priority: nextPriority });
                }}
                onCreateLabel={onCreateLabel}
                onUpdateLabel={onUpdateLabel}
                onDeleteLabel={onDeleteLabel}
              />
            </div>

            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Início
              </span>
              <DueDateCell
                value={jobForRender.startDate}
                isCompleted={isJobStatusDone(jobForRender.status, labels)}
                mode="start"
                onChange={(nextStartDate) => {
                  onUpdateJob(jobForRender.id, { startDate: nextStartDate });
                }}
              />
            </div>

            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Prazo
              </span>
              <DueDateCell
                value={jobForRender.dueDate}
                isCompleted={isJobStatusDone(jobForRender.status, labels)}
                onChange={(nextDueDate) => {
                  onUpdateJob(jobForRender.id, { dueDate: nextDueDate });
                }}
              />
            </div>

            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Responsáveis
              </span>
              <AssigneeCell
                value={jobForRender.assignees}
                users={users}
                onChange={(nextAssignees) => {
                  onUpdateJob(jobForRender.id, {
                    assigneeIds: nextAssignees.map((u) => u.id),
                    assignees: nextAssignees,
                  });
                }}
              />
            </div>

            <div className="space-y-1">
              <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                Horas estimadas
              </span>
              <EstimatedHoursCell
                value={jobForRender.estimatedHours}
                variant="drawer"
                onChange={(nextHours) => {
                  onUpdateJob(jobForRender.id, { estimatedHours: nextHours });
                }}
              />
            </div>

            {hasInvertedDates && (
              <p className="col-span-2 px-0.5 text-[11px] font-medium text-[#FCD34D]">
                A data de início está posterior ao prazo definido.
              </p>
            )}
          </div>

          {/* Drawer Tabs */}
          <div className="-mb-3.5 flex items-center gap-1 border-t border-[#26292E]/70 pt-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('updates');
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'updates'
                  ? 'border-[#FACC15] text-[#FACC15]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Updates</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  activeTab === 'updates'
                    ? 'bg-[#FACC15]/15 text-[#FACC15]'
                    : 'bg-[#0E1012] text-[#9CA3AF]'
                }`}
              >
                {jobForRender.updatesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('briefing');
              }}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors ${
                activeTab === 'briefing'
                  ? 'border-[#FACC15] text-[#FACC15]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Briefing & Etapas</span>
              {totalSteps > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    activeTab === 'briefing'
                      ? 'bg-[#FACC15]/15 text-[#FACC15]'
                      : 'bg-[#0E1012] text-[#9CA3AF]'
                  }`}
                >
                  {doneSteps}/{totalSteps}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {activeTab === 'updates' ? (
            <div className="space-y-5">
              {/* Expandable Update Composer */}
              <div
                onBlur={handleComposerWrapperBlur}
                className={`overflow-hidden rounded-xl border bg-[#0E1012] transition-colors ${
                  isExpandedUI
                    ? 'border-[#FACC15]/70 ring-1 ring-[#FACC15]/20'
                    : 'border-[#26292E] hover:border-[#3A3F47]'
                }`}
              >
                <textarea
                  value={draftUpdate}
                  onChange={(e) => {
                    setDraftUpdate(e.target.value);
                  }}
                  onFocus={() => {
                    setIsComposerExpanded(true);
                  }}
                  onKeyDown={handleUpdateComposerKeyDown}
                  maxLength={5000}
                  rows={isExpandedUI ? 4 : 2}
                  disabled={isSubmittingUpdate}
                  placeholder="Escreva um update sobre o andamento deste job..."
                  className={`w-full resize-none bg-transparent px-3.5 py-2.5 text-xs leading-relaxed text-[#F3F4F6] placeholder-[#6B7280] transition-all focus:outline-hidden ${
                    isExpandedUI ? 'min-h-[104px]' : 'min-h-[46px]'
                  }`}
                />

                {isExpandedUI && (
                  <div className="flex items-center justify-between gap-2 border-t border-[#26292E] bg-[#121417] px-3 py-2">
                    <span className="text-[10px] text-[#6B7280]">
                      Pressione{' '}
                      <kbd className="rounded border border-[#26292E] bg-[#0E1012] px-1 py-0.5 text-[9px] text-[#9CA3AF]">
                        Ctrl
                      </kbd>{' '}
                      +{' '}
                      <kbd className="rounded border border-[#26292E] bg-[#0E1012] px-1 py-0.5 text-[9px] text-[#9CA3AF]">
                        Enter
                      </kbd>{' '}
                      para publicar
                    </span>

                    <button
                      type="button"
                      disabled={draftUpdate.trim().length === 0 || isSubmittingUpdate}
                      onClick={() => {
                        void handleSubmitUpdate();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSubmittingUpdate ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Publicar
                    </button>
                  </div>
                )}
              </div>

              {/* Updates Timeline */}
              {isLoadingUpdates ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-[#9CA3AF]">
                  <Loader2 className="h-5 w-5 animate-spin text-[#FACC15]" />
                  <p className="text-xs">Carregando updates...</p>
                </div>
              ) : updatesError ? (
                <div className="rounded-xl border border-[#EF4444]/30 bg-[#1A1315] p-4 text-center">
                  <p className="text-xs font-medium text-[#FCA5A5]">{updatesError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setUpdatesReloadNonce((n) => n + 1);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-3 py-1.5 text-xs text-[#D1D5DB] hover:border-[#3A3F47]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tentar novamente
                  </button>
                </div>
              ) : updates.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#26292E] bg-[#121417]/60 px-6 py-12 text-center">
                  <MessageSquare className="h-7 w-7 text-[#4B5563]" />
                  <p className="mt-2.5 text-xs font-medium text-[#D1D5DB]">Nenhum update ainda</p>
                  <p className="mt-1 max-w-xs text-[11px] text-[#6B7280]">
                    Use o campo acima para registrar aprovações, feedbacks ou atualizações da
                    equipe.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {updates.map((update) => {
                    const canDelete =
                      currentUser !== null &&
                      (update.authorId === currentUser.id || isManagerRole(currentUser.role));

                    return (
                      <article
                        key={update.id}
                        className="group/update rounded-xl border border-[#26292E] bg-[#121417] p-3.5 transition-colors hover:border-[#32363E]"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar
                              id={update.author.id}
                              name={update.author.name}
                              avatarUrl={update.author.avatarUrl}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#F3F4F6]">
                                {update.author.name}
                              </p>
                              <p
                                title={formatAbsoluteDateTime(update.createdAt)}
                                className="text-[11px] text-[#6B7280]"
                              >
                                {formatRelativeDateTime(update.createdAt)}
                              </p>
                            </div>
                          </div>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => {
                                handleDeleteUpdate(update.id);
                              }}
                              title="Excluir update"
                              aria-label="Excluir update"
                              className="rounded-md p-1.5 text-[#6B7280] opacity-0 transition-all group-hover/update:opacity-100 hover:bg-[#EF4444]/15 hover:text-[#EF4444] focus:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed break-words whitespace-pre-wrap text-[#E5E7EB]">
                          {update.content}
                        </p>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Custom Columns & Links Section */}
              {columns.length > 0 && (
                <section className="space-y-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                    Links & Campos do Board
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#26292E] bg-[#121417] p-3 sm:grid-cols-2">
                    {columns.map((column) => (
                      <div key={column.id} className="space-y-1">
                        <span className="block px-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#9CA3AF] uppercase">
                          {column.name}
                        </span>
                        <CustomColumnCell
                          column={column}
                          value={jobForRender.columnValues[column.id]}
                          variant="drawer"
                          onChange={(nextValue) => {
                            onUpdateJob(jobForRender.id, {
                              columnValues: { [column.id]: nextValue },
                            });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Briefing / Description Section */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="job-briefing-textarea"
                    className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase"
                  >
                    Briefing / Descrição
                  </label>

                  <div className="flex items-center gap-2">
                    {isSavingDescription && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Salvando...
                      </span>
                    )}
                    {!isSavingDescription && descriptionSavedFeedback && !isDescriptionDirty && (
                      <span className="text-[11px] font-medium text-[#00C875]">Salvo</span>
                    )}
                    {isDescriptionDirty && (
                      <button
                        type="button"
                        disabled={isSavingDescription}
                        onMouseDown={(e) => {
                          e.preventDefault();
                        }}
                        onClick={() => {
                          void handleSaveBriefing();
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-[#FACC15] px-2.5 py-1 text-[11px] font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308] disabled:opacity-50"
                      >
                        <Save className="h-3 w-3" />
                        Salvar
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  id="job-briefing-textarea"
                  value={draftDescription}
                  maxLength={5000}
                  rows={5}
                  onFocus={() => {
                    isDescriptionFocusedRef.current = true;
                  }}
                  onBlur={() => {
                    isDescriptionFocusedRef.current = false;
                    if (isDescriptionDirty) {
                      void handleSaveBriefing();
                    }
                  }}
                  onChange={(e) => {
                    setDraftDescription(e.target.value);
                  }}
                  onKeyDown={handleBriefingKeyDown}
                  placeholder="Adicione o briefing completo, links de referência, entregáveis ou observações..."
                  className="min-h-[128px] w-full resize-y rounded-xl border border-[#26292E] bg-[#0E1012] px-3.5 py-2.5 text-xs leading-relaxed text-[#F3F4F6] placeholder-[#6B7280] transition-colors focus:border-[#FACC15] focus:outline-hidden"
                />
                <p className="text-[10px] text-[#6B7280]">
                  Salva automaticamente ao sair do campo (ou use Ctrl+Enter).
                </p>
              </section>

              {/* Subetapas Section */}
              <section className="space-y-2">
                <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                  Checklist de Subetapas
                </p>
                <JobStepsPanel
                  jobId={jobForRender.id}
                  steps={jobForRender.steps}
                  groupColor={currentGroup?.color ?? '#FACC15'}
                  users={users}
                  variant="drawer"
                  onCreateStep={onCreateStep}
                  onUpdateStep={onUpdateStep}
                  onDeleteStep={onDeleteStep}
                />
              </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
