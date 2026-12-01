import type {
  BoardDetail,
  BoardSummary,
  BoardUserSummary,
  JobItem,
  JobStepItem,
} from '@9board/shared';
import { FolderPlus, Loader2, RotateCcw, SearchX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmModal } from '../../features/admin/components/ConfirmModal';
import { ApiError } from '../../lib/api';
import {
  buildBoardSections,
  hasActiveFilters,
  INITIAL_BOARD_FILTERS,
  type BoardFiltersState,
  type GroupByMode,
  type TableSectionView,
} from './board.utils';
import {
  createBoardGroup,
  createJob,
  createJobStep,
  deleteBoardGroup,
  deleteJob,
  deleteJobStep,
  getBoardById,
  updateBoard,
  updateBoardGroup,
  updateJob,
  updateJobStep,
} from './boards.api';
import { BoardGroupSection } from './components/BoardGroupSection';
import { BoardHeader } from './components/BoardHeader';
import type { JobUpdatePatch, StepUpdatePatch } from './components/JobRow';
import { ToastList, type BoardToastItem } from './components/ToastList';

interface BoardPageProps {
  boardId: string;
  users: BoardUserSummary[];
  focusQuickAddSignal: number;
  onBoardSummaryUpdated: (board: BoardSummary) => void;
  onFallbackToFirstBoard?: () => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

export function BoardPage({
  boardId,
  users,
  focusQuickAddSignal,
  onBoardSummaryUpdated,
  onFallbackToFirstBoard,
}: BoardPageProps) {
  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<BoardFiltersState>(INITIAL_BOARD_FILTERS);
  const [groupBy, setGroupBy] = useState<GroupByMode>('group');
  const [virtualCollapsedMap, setVirtualCollapsedMap] = useState<Record<string, boolean>>({});
  const [expandedJobIds, setExpandedJobIds] = useState<Set<string>>(() => new Set());

  const [toasts, setToasts] = useState<BoardToastItem[]>([]);

  // Delete confirmations
  const [jobToDelete, setJobToDelete] = useState<JobItem | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<{
    id: string;
    name: string;
    jobsCount: number;
  } | null>(null);

  const firstQuickAddInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledQuickAddSignalRef = useRef(0);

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

  const fetchBoard = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await getBoardById(boardId);
      setBoard(res.board);
    } catch (err) {
      setBoard(null);
      setLoadError(getErrorMessage(err, 'Não foi possível carregar este board.'));
    } finally {
      setIsLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    setFilters(INITIAL_BOARD_FILTERS);
    setGroupBy('group');
    setExpandedJobIds(new Set());
    void fetchBoard();
  }, [fetchBoard]);

  // Focus first group's quick-add input when triggered from Topbar / Sidebar "+"
  useEffect(() => {
    if (
      focusQuickAddSignal === 0 ||
      focusQuickAddSignal === lastHandledQuickAddSignalRef.current ||
      !board
    ) {
      return;
    }
    lastHandledQuickAddSignalRef.current = focusQuickAddSignal;

    if (groupBy !== 'group') {
      setGroupBy('group');
    }
    const firstGroup = board.groups[0];
    if (!firstGroup) {
      pushToast('error', 'Crie um grupo antes de adicionar o primeiro job.');
      return;
    }
    if (firstGroup.isCollapsed) {
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              groups: prev.groups.map((g, idx) =>
                idx === 0 ? { ...g, isCollapsed: false } : g,
              ),
            }
          : prev,
      );
      void updateBoardGroup(firstGroup.id, { isCollapsed: false }).catch(() => undefined);
    }
    setTimeout(() => {
      firstQuickAddInputRef.current?.focus();
      firstQuickAddInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  }, [focusQuickAddSignal, board, groupBy, pushToast]);

  const sections = useMemo(() => {
    if (!board) return [];
    return buildBoardSections(board, filters, groupBy, virtualCollapsedMap);
  }, [board, filters, groupBy, virtualCollapsedMap]);

  const totalJobsCount = useMemo(() => {
    if (!board) return 0;
    return board.groups.reduce((acc, g) => acc + g.jobs.length, 0);
  }, [board]);

  const filteredJobsCount = useMemo(() => {
    return sections.reduce((acc, s) => acc + s.jobs.length, 0);
  }, [sections]);

  // Sync sidebar summary count/name whenever board changes
  const syncSidebarSummary = useCallback(
    (nextBoard: BoardDetail) => {
      const jobsCount = nextBoard.groups.reduce((acc, g) => acc + g.jobs.length, 0);
      onBoardSummaryUpdated({
        id: nextBoard.id,
        name: nextBoard.name,
        description: nextBoard.description,
        color: nextBoard.color,
        icon: nextBoard.icon,
        type: nextBoard.type,
        isArchived: nextBoard.isArchived,
        position: nextBoard.position,
        createdById: nextBoard.createdById,
        createdAt: nextBoard.createdAt,
        updatedAt: nextBoard.updatedAt,
        jobsCount,
      });
    },
    [onBoardSummaryUpdated],
  );

  // --- Board Actions (Optimistic + Rollback) ---

  function handleUpdateBoard(patch: { name?: string; description?: string | null }) {
    if (!board) return;
    const snapshot = board;
    const optimistic: BoardDetail = {
      ...board,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    void updateBoard(board.id, patch)
      .then((res) => {
        onBoardSummaryUpdated(res.board);
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        syncSidebarSummary(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar o board. Alteração revertida.'));
      });
  }

  function handleCreateGroup(name: string, color: string) {
    if (!board) return;
    const snapshot = board;
    const tempId = `temp-group-${String(Date.now())}`;
    const nowIso = new Date().toISOString();
    const optimisticGroup = {
      id: tempId,
      boardId: board.id,
      name,
      color,
      position: board.groups.length,
      isCollapsed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      jobs: [],
    };
    setBoard({ ...board, groups: [...board.groups, optimisticGroup] });
    if (groupBy !== 'group') {
      setGroupBy('group');
    }

    void createBoardGroup(board.id, { name, color })
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) =>
                  g.id === tempId ? { ...res.group, jobs: g.jobs } : g,
                ),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao criar grupo. Alteração revertida.'));
      });
  }

  function handleToggleCollapseSection(section: TableSectionView) {
    if (!section.isRealGroup) {
      setVirtualCollapsedMap((prev) => ({
        ...prev,
        [section.id]: !prev[section.id],
      }));
      return;
    }

    if (!board) return;
    const snapshot = board;
    const nextCollapsed = !section.isCollapsed;
    setBoard({
      ...board,
      groups: board.groups.map((g) =>
        g.id === section.id ? { ...g, isCollapsed: nextCollapsed } : g,
      ),
    });

    void updateBoardGroup(section.id, { isCollapsed: nextCollapsed }).catch((err: unknown) => {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao salvar estado do grupo.'));
    });
  }

  function handleUpdateGroup(groupId: string, patch: { name?: string; color?: string }) {
    if (!board) return;
    const snapshot = board;
    setBoard({
      ...board,
      groups: board.groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              ...(patch.name !== undefined ? { name: patch.name } : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {}),
            }
          : g,
      ),
    });

    void updateBoardGroup(groupId, patch).catch((err: unknown) => {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao atualizar grupo. Alteração revertida.'));
    });
  }

  function handleConfirmDeleteGroup() {
    if (!board || !groupToDelete) return;
    const target = groupToDelete;
    setGroupToDelete(null);

    const snapshot = board;
    const optimistic: BoardDetail = {
      ...board,
      groups: board.groups.filter((g) => g.id !== target.id),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    void deleteBoardGroup(target.id).catch((err: unknown) => {
      setBoard(snapshot);
      syncSidebarSummary(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir grupo. Alteração revertida.'));
    });
  }

  // --- Job Actions (Optimistic + Rollback) ---

  function handleCreateJob(groupId: string, title: string) {
    if (!board) return;
    const targetGroup = board.groups.find((g) => g.id === groupId);
    if (!targetGroup) return;

    const snapshot = board;
    const tempId = `temp-job-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const normalizedGroupName = targetGroup.name.toLowerCase();
    const inferredStatus = normalizedGroupName.includes('produ')
      ? 'IN_PROGRESS'
      : normalizedGroupName.includes('revis')
        ? 'IN_REVIEW'
        : normalizedGroupName.includes('conclu')
          ? 'DONE'
          : 'BACKLOG';

    const optimisticJob: JobItem = {
      id: tempId,
      boardId: board.id,
      groupId,
      title,
      description: null,
      status: inferredStatus,
      priority: 'MEDIUM',
      assigneeId: null,
      assignee: null,
      sectorId: null,
      sector: null,
      startDate: null,
      dueDate: null,
      position: targetGroup.jobs.length,
      createdById: board.createdById,
      createdAt: nowIso,
      updatedAt: nowIso,
      steps: [],
      updatesCount: 0,
    };

    const optimistic: BoardDetail = {
      ...board,
      groups: board.groups.map((g) =>
        g.id === groupId ? { ...g, jobs: [...g.jobs, optimisticJob] } : g,
      ),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    void createJob(board.id, { title, groupId })
      .then((res) => {
        setBoard((current) => {
          if (!current) return current;
          const updated: BoardDetail = {
            ...current,
            groups: current.groups.map((g) =>
              g.id === groupId
                ? { ...g, jobs: g.jobs.map((j) => (j.id === tempId ? res.job : j)) }
                : g,
            ),
          };
          syncSidebarSummary(updated);
          return updated;
        });
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        syncSidebarSummary(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao criar job. Alteração revertida.'));
      });
  }

  function handleUpdateJob(jobId: string, patch: JobUpdatePatch) {
    if (!board) return;
    const snapshot = board;

    setBoard({
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((job) => {
          if (job.id !== jobId) return job;
          return {
            ...job,
            ...(patch.title !== undefined ? { title: patch.title } : {}),
            ...(patch.status !== undefined ? { status: patch.status } : {}),
            ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
            ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
            ...(patch.assignee !== undefined ? { assignee: patch.assignee } : {}),
            ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
          };
        }),
      })),
    });

    const apiPayload = {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.priority !== undefined ? { priority: patch.priority } : {}),
      ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
    };

    void updateJob(jobId, apiPayload)
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((j) => (j.id === jobId ? res.job : j)),
                })),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar job. Alteração revertida.'));
      });
  }

  function handleConfirmDeleteJob() {
    if (!board || !jobToDelete) return;
    const target = jobToDelete;
    setJobToDelete(null);

    const snapshot = board;
    const optimistic: BoardDetail = {
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.filter((j) => j.id !== target.id),
      })),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    void deleteJob(target.id).catch((err: unknown) => {
      setBoard(snapshot);
      syncSidebarSummary(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir job. Alteração revertida.'));
    });
  }

  function handleToggleExpandJob(jobId: string) {
    setExpandedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  }

  // --- Job Step Actions (Optimistic + Rollback) ---

  function handleCreateStep(jobId: string, title: string) {
    if (!board) return;
    const snapshot = board;
    const tempId = `temp-step-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();

    setBoard({
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((job) => {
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
      })),
    });

    void createJobStep(jobId, { title })
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((job) =>
                    job.id === jobId
                      ? {
                          ...job,
                          steps: job.steps.map((s) => (s.id === tempId ? res.step : s)),
                        }
                      : job,
                  ),
                })),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao criar subetapa. Alteração revertida.'));
      });
  }

  function handleUpdateStep(jobId: string, stepId: string, patch: StepUpdatePatch) {
    if (!board) return;
    const snapshot = board;

    setBoard({
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((job) => {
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
      })),
    });

    const apiPayload = {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.assigneeId !== undefined ? { assigneeId: patch.assigneeId } : {}),
      ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
    };

    void updateJobStep(stepId, apiPayload)
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((job) =>
                    job.id === jobId
                      ? {
                          ...job,
                          steps: job.steps.map((s) => (s.id === stepId ? res.step : s)),
                        }
                      : job,
                  ),
                })),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar subetapa. Alteração revertida.'));
      });
  }

  function handleDeleteStep(jobId: string, stepId: string) {
    if (!board) return;
    const snapshot = board;

    setBoard({
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((job) =>
          job.id === jobId
            ? { ...job, steps: job.steps.filter((s) => s.id !== stepId) }
            : job,
        ),
      })),
    });

    void deleteJobStep(stepId).catch((err: unknown) => {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir subetapa. Alteração revertida.'));
    });
  }

  function handleOpenJobDetails(job: JobItem) {
    pushToast(
      'success',
      `Job "${job.title}" (${String(job.updatesCount)} ${
        job.updatesCount === 1 ? 'comentário' : 'comentários'
      }) — Drawer de detalhes chega na Etapa 3C.`,
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-[#9CA3AF]">
        <Loader2 className="h-6 w-6 animate-spin text-[#FACC15]" />
        <p className="text-xs font-medium">Carregando pauta do board...</p>
      </div>
    );
  }

  if (loadError || !board) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-2xl border border-[#26292E] bg-[#16181A] p-6 text-center">
        <p className="text-sm font-semibold text-[#F3F4F6]">Não foi possível abrir o board</p>
        <p className="mt-1 text-xs text-[#9CA3AF]">
          {loadError ?? 'Este board pode ter sido removido ou está indisponível.'}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              void fetchBoard();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] hover:border-[#3A3F47] hover:text-[#F3F4F6]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
          {onFallbackToFirstBoard && (
            <button
              type="button"
              onClick={onFallbackToFirstBoard}
              className="rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
            >
              Ir para primeiro board
            </button>
          )}
        </div>
      </div>
    );
  }

  const filtersActive = hasActiveFilters(filters);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <BoardHeader
        board={board}
        users={users}
        filters={filters}
        groupBy={groupBy}
        totalJobsCount={totalJobsCount}
        filteredJobsCount={filteredJobsCount}
        onUpdateBoard={handleUpdateBoard}
        onFiltersChange={setFilters}
        onGroupByChange={setGroupBy}
        onCreateGroup={handleCreateGroup}
      />

      {board.groups.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#26292E] bg-[#16181A]/60 px-6 py-16 text-center">
          <FolderPlus className="h-9 w-9 text-[#6B7280]" />
          <h3 className="mt-3 text-sm font-semibold text-[#F3F4F6]">
            Este board ainda não possui grupos
          </h3>
          <p className="mt-1 max-w-sm text-xs text-[#9CA3AF]">
            Crie seções para organizar os jobs da pauta, como “A Fazer”, “Em Produção” e
            “Concluído”.
          </p>
          <button
            type="button"
            onClick={() => {
              handleCreateGroup('A Fazer', '#579BFC');
            }}
            className="mt-4 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
          >
            Criar primeiro grupo
          </button>
        </div>
      ) : sections.length === 0 && filtersActive ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#26292E] bg-[#16181A]/60 px-6 py-14 text-center">
          <SearchX className="h-9 w-9 text-[#6B7280]" />
          <h3 className="mt-3 text-sm font-semibold text-[#F3F4F6]">
            Nenhum job corresponde aos filtros
          </h3>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Ajuste a busca ou limpe os filtros para visualizar todos os jobs do board.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilters(INITIAL_BOARD_FILTERS);
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-3.5 py-2 text-xs font-medium text-[#F3F4F6] hover:border-[#FACC15]/50 hover:text-[#FACC15]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar filtros
          </button>
        </div>
      ) : sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#26292E] bg-[#16181A]/60 px-6 py-14 text-center">
          <p className="text-sm font-semibold text-[#F3F4F6]">Nenhum job neste board ainda</p>
          <p className="mt-1 text-xs text-[#9CA3AF]">
            Volte ao agrupamento “Grupos do Board” para adicionar o primeiro job rapidamente.
          </p>
          <button
            type="button"
            onClick={() => {
              setGroupBy('group');
            }}
            className="mt-4 rounded-lg bg-[#FACC15] px-3.5 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
          >
            Ver Grupos do Board
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section, index) => (
            <BoardGroupSection
              key={section.id}
              section={section}
              users={users}
              expandedJobIds={expandedJobIds}
              quickAddInputRef={
                index === 0 && section.isRealGroup
                  ? (el) => {
                      firstQuickAddInputRef.current = el;
                    }
                  : undefined
              }
              onToggleCollapse={handleToggleCollapseSection}
              onUpdateGroup={handleUpdateGroup}
              onRequestDeleteGroup={(id, name, jobsCount) => {
                setGroupToDelete({ id, name, jobsCount });
              }}
              onCreateJob={handleCreateJob}
              onToggleExpandJob={handleToggleExpandJob}
              onUpdateJob={handleUpdateJob}
              onRequestDeleteJob={(job) => {
                setJobToDelete(job);
              }}
              onOpenJobDetails={handleOpenJobDetails}
              onCreateStep={handleCreateStep}
              onUpdateStep={handleUpdateStep}
              onDeleteStep={handleDeleteStep}
            />
          ))}
        </div>
      )}

      {/* Delete Job Confirmation */}
      <ConfirmModal
        isOpen={jobToDelete !== null}
        title={jobToDelete ? `Excluir job "${jobToDelete.title}"?` : 'Excluir job'}
        description={
          <p>
            Esta ação removerá o job e todas as suas subetapas e comentários permanentemente.
          </p>
        }
        confirmLabel="Excluir job"
        variant="danger"
        onConfirm={handleConfirmDeleteJob}
        onClose={() => {
          setJobToDelete(null);
        }}
      />

      {/* Delete Group Confirmation */}
      <ConfirmModal
        isOpen={groupToDelete !== null}
        title={groupToDelete ? `Excluir grupo "${groupToDelete.name}"?` : 'Excluir grupo'}
        description={
          groupToDelete && groupToDelete.jobsCount > 0 ? (
            <p>
              Este grupo contém{' '}
              <strong className="text-[#F3F4F6]">
                {groupToDelete.jobsCount}{' '}
                {groupToDelete.jobsCount === 1 ? 'job' : 'jobs'}
              </strong>
              . Ao excluir o grupo, todos os jobs dentro dele também serão removidos.
            </p>
          ) : (
            <p>O grupo será removido permanentemente deste board.</p>
          )
        }
        confirmLabel="Excluir grupo"
        variant="danger"
        onConfirm={handleConfirmDeleteGroup}
        onClose={() => {
          setGroupToDelete(null);
        }}
      />

      <ToastList toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
