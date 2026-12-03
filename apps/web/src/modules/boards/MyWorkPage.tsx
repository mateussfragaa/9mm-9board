import type { BoardUserSummary, JobItem, JobStepItem, MyWorkJobItem } from '@9board/shared';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Inbox,
  ListChecks,
  Loader2,
  Maximize2,
  MessageSquare,
  RotateCcw,
  Search,
  SearchX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmModal } from '../../features/admin/components/ConfirmModal';
import { useAuth } from '../../features/auth';
import { ApiError } from '../../lib/api';
import {
  addDaysDateKey,
  extractDateKey,
  formatEstimatedHours,
  getTodayDateKey,
  isJobStatusDone,
  mergeColumnValues,
} from './board.utils';
import {
  createJobStep,
  deleteJob,
  deleteJobStep,
  getMyWork,
  updateJob,
  updateJobStep,
} from './boards.api';
import { DueDateCell } from './components/DueDateCell';
import { JobDetailsDrawer } from './components/JobDetailsDrawer';
import type { JobUpdatePatch, StepUpdatePatch } from './components/JobRow';
import { PriorityCell } from './components/PriorityCell';
import { StatusCell } from './components/StatusCell';
import { ToastList, type BoardToastItem } from './components/ToastList';

interface MyWorkPageProps {
  users: BoardUserSummary[];
  onNavigateToBoard: (boardId: string) => void;
  onBoardsChanged?: () => void;
}

type UrgencyBucketKey = 'overdue' | 'today' | 'thisWeek' | 'upcoming' | 'completed';

interface UrgencySectionConfig {
  key: UrgencyBucketKey;
  title: string;
  color: string;
  isOverdue?: boolean;
}

const URGENCY_SECTIONS: ReadonlyArray<UrgencySectionConfig> = [
  { key: 'overdue', title: 'Atrasados', color: '#EF4444', isOverdue: true },
  { key: 'today', title: 'Hoje', color: '#FACC15' },
  { key: 'thisWeek', title: 'Esta Semana', color: '#3B82F6' },
  { key: 'upcoming', title: 'Próximos / Sem Prazo', color: '#9CA3AF' },
  { key: 'completed', title: 'Concluídos', color: '#00C875' },
];

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

function isJobAssignedToUser(job: MyWorkJobItem, userId: string): boolean {
  return (
    job.assignees.some((assignee) => assignee.id === userId) ||
    job.steps.some((step) => step.assigneeId === userId)
  );
}

function classifyJobUrgency(
  job: MyWorkJobItem,
  todayKey: string,
  weekEndKey: string,
): UrgencyBucketKey {
  if (isJobStatusDone(job.status, job.board.labels)) {
    return 'completed';
  }

  const dueKey = extractDateKey(job.dueDate);
  if (!dueKey) {
    return 'upcoming';
  }
  if (dueKey < todayKey) {
    return 'overdue';
  }
  if (dueKey === todayKey) {
    return 'today';
  }
  if (dueKey <= weekEndKey) {
    return 'thisWeek';
  }
  return 'upcoming';
}

function sortByDueDateAsc(jobs: ReadonlyArray<MyWorkJobItem>): MyWorkJobItem[] {
  return [...jobs].sort((a, b) => {
    const keyA = extractDateKey(a.dueDate);
    const keyB = extractDateKey(b.dueDate);
    if (keyA && keyB) {
      const cmp = keyA.localeCompare(keyB);
      if (cmp !== 0) return cmp;
    } else if (keyA && !keyB) {
      return -1;
    } else if (!keyA && keyB) {
      return 1;
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function MyWorkPage({ users, onNavigateToBoard, onBoardsChanged }: MyWorkPageProps) {
  const { user: currentUser } = useAuth();
  const [jobs, setJobs] = useState<MyWorkJobItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [hideCompleted, setHideCompleted] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState<Record<UrgencyBucketKey, boolean>>({
    overdue: false,
    today: false,
    thisWeek: false,
    upcoming: false,
    completed: true,
  });

  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [jobToDelete, setJobToDelete] = useState<JobItem | null>(null);
  const [toasts, setToasts] = useState<BoardToastItem[]>([]);
  const latestJobMutationSeqRef = useRef<Map<string, number>>(new Map());

  const pushToast = useCallback((type: BoardToastItem['type'], message: string) => {
    const id = `${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const fetchMyWork = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await getMyWork();
      setJobs(res.jobs);
    } catch (err) {
      setJobs([]);
      setLoadError(getErrorMessage(err, 'Não foi possível carregar suas demandas.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMyWork();
  }, [fetchMyWork]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      if (hideCompleted && isJobStatusDone(job.status, job.board.labels)) {
        return false;
      }
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.board.name.toLowerCase().includes(q) ||
        job.group.name.toLowerCase().includes(q)
      );
    });
  }, [jobs, searchQuery, hideCompleted]);

  const groupedSections = useMemo(() => {
    const todayKey = getTodayDateKey();
    const weekEndKey = addDaysDateKey(7);

    const buckets: Record<UrgencyBucketKey, MyWorkJobItem[]> = {
      overdue: [],
      today: [],
      thisWeek: [],
      upcoming: [],
      completed: [],
    };

    for (const job of filteredJobs) {
      const bucket = classifyJobUrgency(job, todayKey, weekEndKey);
      buckets[bucket].push(job);
    }

    return URGENCY_SECTIONS.map((config) => ({
      ...config,
      jobs: sortByDueDateAsc(buckets[config.key]),
    })).filter((section) => section.jobs.length > 0);
  }, [filteredJobs]);

  const stats = useMemo(() => {
    const todayKey = getTodayDateKey();
    let overdue = 0;
    let today = 0;
    let completed = 0;
    let active = 0;

    for (const job of jobs) {
      if (isJobStatusDone(job.status, job.board.labels)) {
        completed += 1;
        continue;
      }
      active += 1;
      const dueKey = extractDateKey(job.dueDate);
      if (dueKey && dueKey < todayKey) {
        overdue += 1;
      } else if (dueKey === todayKey) {
        today += 1;
      }
    }

    return { overdue, today, completed, active };
  }, [jobs]);

  const openJob = useMemo(
    () => (openJobId ? (jobs.find((j) => j.id === openJobId) ?? null) : null),
    [jobs, openJobId],
  );

  function toggleSection(key: UrgencyBucketKey) {
    setCollapsedSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  // --- Optimistic Job & Step Mutations ---

  function handleUpdateJob(jobId: string, patch: JobUpdatePatch) {
    const snapshot = jobs;
    const assigneeChanged = patch.assigneeIds !== undefined;
    const mutationSeq = (latestJobMutationSeqRef.current.get(jobId) ?? 0) + 1;
    latestJobMutationSeqRef.current.set(jobId, mutationSeq);

    setJobs((current) =>
      current.map((job) => {
        if (job.id !== jobId) return job;
        const nextColumnValues = patch.columnValues
          ? mergeColumnValues(job.columnValues, patch.columnValues)
          : job.columnValues;
        const nextEstimatedHours =
          patch.estimatedHours !== undefined
            ? patch.estimatedHours
            : patch.dailyHours !== undefined && patch.dailyHours !== null
              ? Math.round(
                  Object.values(patch.dailyHours).reduce((acc, val) => acc + val, 0) * 100,
                ) / 100
              : job.estimatedHours;
        const nextDailyHours =
          patch.dailyHours !== undefined
            ? patch.dailyHours
            : patch.estimatedHours !== undefined
              ? null
              : job.dailyHours;
        return {
          ...job,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.description !== undefined ? { description: patch.description } : {}),
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
          ...(patch.assignees !== undefined ? { assignees: patch.assignees } : {}),
          estimatedHours: nextEstimatedHours,
          dailyHours: nextDailyHours,
          ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
          ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
          ...(patch.groupId !== undefined ? { groupId: patch.groupId } : {}),
          ...(patch.position !== undefined ? { position: patch.position } : {}),
          ...(patch.columnValues !== undefined ? { columnValues: nextColumnValues } : {}),
        };
      }),
    );

    const apiPayload = {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
      ...(patch.assigneeIds !== undefined ? { assigneeIds: patch.assigneeIds } : {}),
      ...(patch.estimatedHours !== undefined ? { estimatedHours: patch.estimatedHours } : {}),
      ...(patch.dailyHours !== undefined ? { dailyHours: patch.dailyHours } : {}),
      ...(patch.startDate !== undefined ? { startDate: patch.startDate } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
      ...(patch.groupId !== undefined ? { groupId: patch.groupId } : {}),
      ...(patch.position !== undefined ? { position: patch.position } : {}),
      ...(patch.columnValues !== undefined ? { columnValues: patch.columnValues } : {}),
    };

    void updateJob(jobId, apiPayload)
      .then((res) => {
        if (latestJobMutationSeqRef.current.get(jobId) !== mutationSeq) {
          return;
        }
        setJobs((current) => {
          const updatedList = current.map((existing) =>
            existing.id === jobId
              ? {
                  ...res.job,
                  board: existing.board,
                  group: existing.group,
                }
              : existing,
          );
          if (currentUser) {
            return updatedList.filter((item) => isJobAssignedToUser(item, currentUser.id));
          }
          return updatedList;
        });
        if (assigneeChanged) {
          onBoardsChanged?.();
        }
      })
      .catch((err: unknown) => {
        if (latestJobMutationSeqRef.current.get(jobId) !== mutationSeq) {
          pushToast('error', getErrorMessage(err, 'Erro ao atualizar job.'));
          return;
        }
        setJobs(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar job. Alteração revertida.'));
      });
  }

  async function handleSaveJobDescription(
    jobId: string,
    description: string | null,
  ): Promise<boolean> {
    const snapshot = jobs;

    setJobs((current) => current.map((job) => (job.id === jobId ? { ...job, description } : job)));

    try {
      const res = await updateJob(jobId, { description });
      setJobs((current) =>
        current.map((existing) =>
          existing.id === jobId
            ? {
                ...res.job,
                board: existing.board,
                group: existing.group,
              }
            : existing,
        ),
      );
      return true;
    } catch (err: unknown) {
      setJobs(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao salvar briefing. Alteração revertida.'));
      return false;
    }
  }

  function handleConfirmDeleteJob() {
    if (!jobToDelete) return;
    const target = jobToDelete;
    setJobToDelete(null);

    const snapshot = jobs;
    setJobs((current) => current.filter((j) => j.id !== target.id));
    if (openJobId === target.id) {
      setOpenJobId(null);
    }

    void deleteJob(target.id)
      .then(() => {
        onBoardsChanged?.();
      })
      .catch((err: unknown) => {
        setJobs(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao excluir job. Alteração revertida.'));
      });
  }

  function handleCreateStep(jobId: string, title: string) {
    const snapshot = jobs;
    const tempId = `temp-step-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    setJobs((current) =>
      current.map((job) => {
        if (job.id !== jobId) return job;
        const optimisticStep: JobStepItem = {
          id: tempId,
          jobId,
          title,
          status: 'TODO',
          assigneeId: null,
          assignee: null,
          dueDate: null,
          position: job.steps.length,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return { ...job, steps: [...job.steps, optimisticStep] };
      }),
    );

    void createJobStep(jobId, { title, status: 'TODO' })
      .then((res) => {
        setJobs((current) =>
          current.map((job) =>
            job.id === jobId
              ? {
                  ...job,
                  steps: job.steps.map((s) => (s.id === tempId ? res.step : s)),
                }
              : job,
          ),
        );
      })
      .catch((err: unknown) => {
        setJobs(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao criar subetapa. Alteração revertida.'));
      });
  }

  function handleUpdateStep(jobId: string, stepId: string, patch: StepUpdatePatch) {
    const snapshot = jobs;
    const assigneeChanged = patch.assigneeId !== undefined;

    setJobs((current) =>
      current.map((job) => {
        if (job.id !== jobId) return job;
        return {
          ...job,
          steps: job.steps.map((step) => {
            if (step.id !== stepId) return step;
            return {
              ...step,
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
              ...(patch.assignee !== undefined ? { assignee: patch.assignee } : {}),
              ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
            };
          }),
        };
      }),
    );

    const apiPayload = {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
    };

    void updateJobStep(stepId, apiPayload)
      .then((res) => {
        setJobs((current) => {
          const next = current.map((job) =>
            job.id === jobId
              ? {
                  ...job,
                  steps: job.steps.map((s) => (s.id === stepId ? res.step : s)),
                }
              : job,
          );
          if (currentUser) {
            return next.filter((item) => isJobAssignedToUser(item, currentUser.id));
          }
          return next;
        });
        if (assigneeChanged) {
          onBoardsChanged?.();
        }
      })
      .catch((err: unknown) => {
        setJobs(snapshot);
        pushToast(
          'error',
          getErrorMessage(err, 'Erro ao atualizar subetapa. Alteração revertida.'),
        );
      });
  }

  function handleDeleteStep(jobId: string, stepId: string) {
    const snapshot = jobs;

    setJobs((current) =>
      current.map((job) =>
        job.id === jobId ? { ...job, steps: job.steps.filter((s) => s.id !== stepId) } : job,
      ),
    );

    void deleteJobStep(stepId)
      .then(() => {
        if (currentUser) {
          setJobs((current) => current.filter((item) => isJobAssignedToUser(item, currentUser.id)));
        }
        onBoardsChanged?.();
      })
      .catch((err: unknown) => {
        setJobs(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao excluir subetapa. Alteração revertida.'));
      });
  }

  const handleSyncUpdatesCount = useCallback((jobId: string, updatesCount: number) => {
    setJobs((current) => {
      const target = current.find((j) => j.id === jobId);
      if (!target || target.updatesCount === updatesCount) return current;
      return current.map((j) => (j.id === jobId ? { ...j, updatesCount } : j));
    });
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-[#9CA3AF]">
        <Loader2 className="h-6 w-6 animate-spin text-[#FACC15]" />
        <p className="text-xs font-medium">Carregando suas demandas...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-2xl border border-[#26292E] bg-[#16181A] p-6 text-center">
        <p className="text-sm font-semibold text-[#F3F4F6]">Erro ao carregar Meu Trabalho</p>
        <p className="mt-1 text-xs text-[#9CA3AF]">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            void fetchMyWork();
          }}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
      </div>
    );
  }

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Header */}
      <header className="space-y-4 border-b border-[#26292E] pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FACC15]/40 bg-[#FACC15]/10 text-[#FACC15] shadow-sm">
              <ListChecks className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                MEU TRABALHO
              </p>
              <h2 className="text-xl font-bold tracking-tight text-[#F3F4F6]">
                Minhas demandas e prazos
              </h2>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">
                Jobs e subetapas atribuídos a você em todos os boards, ordenados por urgência.
              </p>
            </div>
          </div>

          {/* Quick Summary Counters */}
          <div className="flex flex-wrap items-center gap-2">
            {stats.overdue > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/15 px-2.5 py-1.5 text-xs font-semibold text-[#FCA5A5] tabular-nums">
                <AlertTriangle className="h-3.5 w-3.5 text-[#EF4444]" />
                {stats.overdue} {stats.overdue === 1 ? 'atrasado' : 'atrasados'}
              </span>
            )}
            {stats.today > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#FACC15]/40 bg-[#FACC15]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FACC15] tabular-nums">
                <CalendarClock className="h-3.5 w-3.5" />
                {stats.today} para hoje
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#16181A] px-2.5 py-1.5 text-xs font-medium text-[#D1D5DB] tabular-nums">
              {stats.active} {stats.active === 1 ? 'em aberto' : 'em aberto'}
            </span>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative min-w-[240px] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-[#6B7280]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              placeholder="Buscar por título, board ou grupo..."
              className="w-full rounded-lg border border-[#26292E] bg-[#16181A] py-1.5 pr-8 pl-8 text-xs text-[#F3F4F6] placeholder-[#6B7280] transition-colors focus:border-[#FACC15] focus:bg-[#0E1012] focus:outline-hidden"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                }}
                aria-label="Limpar busca"
                className="absolute top-2 right-2 rounded p-0.5 text-[#6B7280] hover:text-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setHideCompleted((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                hideCompleted
                  ? 'border-[#FACC15]/50 bg-[#FACC15]/10 text-[#FACC15]'
                  : 'border-[#26292E] bg-[#16181A] text-[#D1D5DB] hover:border-[#3A3F47] hover:text-[#F3F4F6]'
              }`}
            >
              {hideCompleted ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Mostrar concluídos ({stats.completed})</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5 text-[#9CA3AF]" />
                  <span>Ocultar concluídos ({stats.completed})</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void fetchMyWork();
              }}
              title="Atualizar lista"
              aria-label="Atualizar lista"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#26292E] bg-[#16181A] text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Content */}
      {jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#26292E] bg-[#16181A]/60 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#26292E] bg-[#0E1012] text-[#FACC15]">
            <Inbox className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[#F3F4F6]">Tudo limpo por aqui</h3>
          <p className="mt-1 max-w-sm text-xs text-[#9CA3AF]">
            Nenhum job ou subetapa está atribuído a você no momento.
          </p>
        </div>
      ) : groupedSections.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#26292E] bg-[#16181A]/60 px-6 py-14 text-center">
          {hasSearch ? (
            <SearchX className="h-9 w-9 text-[#6B7280]" />
          ) : (
            <CheckCircle2 className="h-9 w-9 text-[#00C875]" />
          )}
          <h3 className="mt-3 text-sm font-semibold text-[#F3F4F6]">
            {hasSearch
              ? 'Nenhuma demanda encontrada para a busca'
              : 'Todas as suas demandas visíveis estão concluídas'}
          </h3>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            {hasSearch
              ? 'Tente buscar por outro termo ou limpe o campo de busca.'
              : 'Ative "Mostrar concluídos" para visualizar os jobs já finalizados.'}
          </p>
          <div className="mt-4 flex items-center gap-2">
            {hasSearch && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-3.5 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#FACC15]/50 hover:text-[#FACC15]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpar busca
              </button>
            )}
            {hideCompleted && stats.completed > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHideCompleted(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
              >
                <Eye className="h-3.5 w-3.5" />
                Mostrar concluídos
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => {
            const isCollapsed = collapsedSections[section.key];
            const countLabel =
              section.jobs.length === 1 ? '1 job' : `${String(section.jobs.length)} jobs`;

            return (
              <section key={section.key} className="space-y-2">
                {/* Section Header */}
                <div className="flex items-center justify-between gap-3 px-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        toggleSection(section.key);
                      }}
                      aria-expanded={!isCollapsed}
                      title={isCollapsed ? 'Expandir seção' : 'Recolher seção'}
                      style={{ color: section.color }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[#1D2024]"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {section.isOverdue ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
                    ) : (
                      <span
                        style={{ backgroundColor: section.color }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        toggleSection(section.key);
                      }}
                      style={{ color: section.color }}
                      className="text-left text-sm font-bold tracking-tight transition-opacity hover:opacity-85"
                    >
                      {section.title}
                    </button>

                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        section.isOverdue
                          ? 'border-[#EF4444]/40 bg-[#EF4444]/15 text-[#FCA5A5]'
                          : 'border-[#26292E] bg-[#16181A] text-[#9CA3AF]'
                      }`}
                    >
                      {countLabel}
                    </span>
                  </div>
                </div>

                {/* Collapsed Summary vs Expanded Table */}
                {isCollapsed ? (
                  <button
                    type="button"
                    onClick={() => {
                      toggleSection(section.key);
                    }}
                    style={{ borderLeftColor: section.color }}
                    className={`flex w-full items-center justify-between rounded-xl border border-l-4 bg-[#16181A] px-4 py-2.5 text-left transition-colors hover:bg-[#1D2024] ${
                      section.isOverdue ? 'border-[#EF4444]/35' : 'border-[#26292E]'
                    }`}
                  >
                    <span className="text-xs text-[#9CA3AF]">
                      Seção recolhida ·{' '}
                      <span className="font-medium text-[#F3F4F6] tabular-nums">{countLabel}</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280]">
                      Clique para expandir
                    </span>
                  </button>
                ) : (
                  <div
                    style={{ borderLeftColor: section.color }}
                    className={`overflow-hidden rounded-xl border border-l-4 bg-[#16181A] shadow-sm ${
                      section.isOverdue ? 'border-[#EF4444]/40' : 'border-[#26292E]'
                    }`}
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[880px] table-fixed border-collapse text-left">
                        <colgroup>
                          <col className="w-[40%]" />
                          <col className="w-[180px]" />
                          <col className="w-[152px]" />
                          <col className="w-[130px]" />
                          <col className="w-[104px]" />
                          <col className="w-[82px]" />
                        </colgroup>

                        <thead>
                          <tr
                            className={`border-b border-[#26292E] text-[11px] font-semibold tracking-wider uppercase ${
                              section.isOverdue
                                ? 'bg-[#1F1517] text-[#FCA5A5]'
                                : 'bg-[#1A1D21] text-[#9CA3AF]'
                            }`}
                          >
                            <th className="border-r border-[#26292E] px-3.5 py-2.5">Job</th>
                            <th className="border-r border-[#26292E]/60 px-3 py-2.5">Board</th>
                            <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">
                              Status
                            </th>
                            <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">
                              Prioridade
                            </th>
                            <th className="border-r border-[#26292E]/60 px-3 py-2.5 text-center">
                              Prazo
                            </th>
                            <th className="px-2.5 py-2.5 text-center">Detalhes</th>
                          </tr>
                        </thead>

                        <tbody>
                          {section.jobs.map((job) => {
                            const totalSteps = job.steps.length;
                            const doneSteps = job.steps.filter((s) => s.status === 'DONE').length;
                            const allStepsDone = totalSteps > 0 && doneSteps === totalSteps;
                            const isViaStep =
                              currentUser !== null &&
                              !job.assignees.some((assignee) => assignee.id === currentUser.id);

                            return (
                              <tr
                                key={job.id}
                                className={`group/row border-b border-[#26292E] transition-colors last:border-b-0 ${
                                  section.isOverdue
                                    ? 'bg-[#16181A] hover:bg-[#1F1719]'
                                    : 'bg-[#16181A] hover:bg-[#1D2024]'
                                }`}
                              >
                                {/* Job Title + Meta */}
                                <td className="border-r border-[#26292E] px-3.5 py-2">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenJobId(job.id);
                                      }}
                                      className="min-w-0 flex-1 truncate text-left text-xs font-medium text-[#F3F4F6] transition-colors hover:text-[#FACC15]"
                                      title={job.title}
                                    >
                                      {job.title}
                                    </button>

                                    {isViaStep && (
                                      <span
                                        title="Você está atribuído a uma subetapa deste job"
                                        className="shrink-0 rounded border border-[#3B82F6]/35 bg-[#3B82F6]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#60A5FA]"
                                      >
                                        Subetapa
                                      </span>
                                    )}

                                    {job.estimatedHours !== null && (
                                      <span
                                        title="Horas estimadas"
                                        className="shrink-0 rounded border border-[#26292E] bg-[#0E1012] px-1.5 py-0.5 text-[10px] font-semibold text-[#D1D5DB] tabular-nums"
                                      >
                                        {formatEstimatedHours(job.estimatedHours)}
                                      </span>
                                    )}

                                    {totalSteps > 0 && (
                                      <span
                                        title={`${String(doneSteps)} de ${String(totalSteps)} subetapas concluídas`}
                                        className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                          allStepsDone
                                            ? 'border-[#00C875]/40 bg-[#00C875]/15 text-[#00C875]'
                                            : 'border-[#26292E] bg-[#0E1012] text-[#9CA3AF]'
                                        }`}
                                      >
                                        {doneSteps}/{totalSteps}
                                      </span>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenJobId(job.id);
                                      }}
                                      title="Comentários e detalhes"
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

                                {/* Clickable Colored Board Badge */}
                                <td className="border-r border-[#26292E]/60 px-2.5 py-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onNavigateToBoard(job.board.id);
                                    }}
                                    style={{
                                      backgroundColor: `${job.board.color}1A`,
                                      borderColor: `${job.board.color}4D`,
                                    }}
                                    title={`Abrir board "${job.board.name}" (Grupo: ${job.group.name})`}
                                    className="inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left text-[11px] font-semibold text-[#F3F4F6] transition-all hover:brightness-125"
                                  >
                                    <span
                                      style={{ backgroundColor: job.board.color }}
                                      className="h-2 w-2 shrink-0 rounded-full"
                                    />
                                    <span className="truncate">{job.board.name}</span>
                                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" />
                                  </button>
                                </td>

                                {/* Status */}
                                <td className="border-r border-[#26292E]/60 px-2 py-1.5">
                                  <StatusCell
                                    value={job.status}
                                    labels={job.board.labels}
                                    onChange={(nextStatus) => {
                                      handleUpdateJob(job.id, { status: nextStatus });
                                    }}
                                  />
                                </td>

                                {/* Prioridade */}
                                <td className="border-r border-[#26292E]/60 px-2 py-1.5">
                                  <PriorityCell
                                    value={job.priority}
                                    labels={job.board.labels}
                                    onChange={(nextPriority) => {
                                      handleUpdateJob(job.id, { priority: nextPriority });
                                    }}
                                  />
                                </td>

                                {/* Prazo */}
                                <td className="border-r border-[#26292E]/60 px-2 py-1.5">
                                  <DueDateCell
                                    value={job.dueDate}
                                    isCompleted={isJobStatusDone(job.status, job.board.labels)}
                                    onChange={(nextDueDate) => {
                                      handleUpdateJob(job.id, { dueDate: nextDueDate });
                                    }}
                                  />
                                </td>

                                {/* Open Drawer Button */}
                                <td className="px-2 py-1.5 text-center">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenJobId(job.id);
                                    }}
                                    title="Abrir detalhes do job"
                                    aria-label={`Abrir detalhes do job ${job.title}`}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-1 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15]/60 hover:text-[#FACC15]"
                                  >
                                    <Maximize2 className="h-3 w-3" />
                                    <span>Abrir</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Job Details Drawer */}
      <JobDetailsDrawer
        job={openJob}
        group={openJob?.group ?? null}
        columns={openJob?.board.columns}
        labels={openJob?.board.labels}
        users={users}
        isModalBlockingEscape={jobToDelete !== null}
        onClose={() => {
          setOpenJobId(null);
        }}
        onUpdateJob={handleUpdateJob}
        onSaveDescription={handleSaveJobDescription}
        onRequestDeleteJob={(job) => {
          setJobToDelete(job);
        }}
        onCreateStep={handleCreateStep}
        onUpdateStep={handleUpdateStep}
        onDeleteStep={handleDeleteStep}
        onSyncUpdatesCount={handleSyncUpdatesCount}
        onToast={pushToast}
      />

      {/* Delete Job Confirmation */}
      <ConfirmModal
        isOpen={jobToDelete !== null}
        title={jobToDelete ? `Excluir job "${jobToDelete.title}"?` : 'Excluir job'}
        description={
          <p>Esta ação removerá o job e todas as suas subetapas e comentários permanentemente.</p>
        }
        confirmLabel="Excluir job"
        variant="danger"
        onConfirm={handleConfirmDeleteJob}
        onClose={() => {
          setJobToDelete(null);
        }}
      />

      <ToastList toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
