import {
  isManagerRole,
  type BoardColumnItem,
  type BoardColumnType,
  type BoardDetail,
  type BoardLabelKind,
  type BoardSummary,
  type BoardUserSummary,
  type BulkJobsBody,
  type JobItem,
  type JobPriority,
  type JobStatus,
  type JobStepItem,
} from '@9board/shared';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { FolderPlus, Loader2, RotateCcw, SearchX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../features/auth';
import { ConfirmModal } from '../../features/admin/components/ConfirmModal';
import { ApiError } from '../../lib/api';
import {
  buildBoardSections,
  calculateJobInsertPosition,
  getBoardLabelsByKind,
  hasActiveFilters,
  INITIAL_BOARD_FILTERS,
  mergeColumnValues,
  omitColumnValue,
  sortJobsByPosition,
  type BoardFiltersState,
  type BoardViewKey,
  type GroupByMode,
  type TableSectionView,
} from './board.utils';
import {
  bulkUpdateJobs,
  createBoardColumn,
  createBoardGroup,
  createBoardLabel,
  createJob,
  createJobStep,
  deleteBoardColumn,
  deleteBoardGroup,
  deleteBoardLabel,
  deleteJob,
  deleteJobStep,
  getBoardById,
  updateBoard,
  updateBoardColumn,
  updateBoardGroup,
  updateBoardLabel,
  updateJob,
  updateJobStep,
} from './boards.api';
import { BoardDashboardView } from './components/BoardDashboardView';
import { BoardGroupSection } from './components/BoardGroupSection';
import { BoardHeader } from './components/BoardHeader';
import { BoardKanbanView, type KanbanMoveCommitPayload } from './components/BoardKanbanView';
import { BoardTimelineView } from './components/BoardTimelineView';
import { BulkActionsBar } from './components/BulkActionsBar';
import { JobDetailsDrawer } from './components/JobDetailsDrawer';
import { JobDragOverlay, type JobUpdatePatch, type StepUpdatePatch } from './components/JobRow';
import { ToastList, type BoardToastItem } from './components/ToastList';

interface BoardPageProps {
  boardId: string;
  users: BoardUserSummary[];
  activeView: BoardViewKey;
  focusQuickAddSignal: number;
  onChangeView: (view: BoardViewKey) => void;
  onBoardSummaryUpdated: (board: BoardSummary) => void;
  onFallbackToFirstBoard?: () => void;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  return fallback;
}

const GROUP_DROPPABLE_PREFIX = 'group:';

function isGroupDroppableId(id: string): boolean {
  return id.startsWith(GROUP_DROPPABLE_PREFIX);
}

function extractGroupIdFromDroppable(id: string): string {
  return id.slice(GROUP_DROPPABLE_PREFIX.length);
}

function findGroupContainingJob(board: BoardDetail, jobId: string) {
  return board.groups.find((g) => g.jobs.some((j) => j.id === jobId)) ?? null;
}

export function BoardPage({
  boardId,
  users,
  activeView,
  focusQuickAddSignal,
  onChangeView,
  onBoardSummaryUpdated,
  onFallbackToFirstBoard,
}: BoardPageProps) {
  const { user: currentUser } = useAuth();
  const canManageStructure = isManagerRole(currentUser?.role);
  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filters, setFilters] = useState<BoardFiltersState>(INITIAL_BOARD_FILTERS);
  const [groupBy, setGroupBy] = useState<GroupByMode>('group');
  const [virtualCollapsedMap, setVirtualCollapsedMap] = useState<Record<string, boolean>>({});
  const [expandedJobIds, setExpandedJobIds] = useState<Set<string>>(() => new Set());

  // Drawer & selection states
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(() => new Set());
  const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);
  const [isBulkDeleteConfirmOpen, setIsBulkDeleteConfirmOpen] = useState(false);

  // Drag-and-drop state
  const [activeDragJobId, setActiveDragJobId] = useState<string | null>(null);
  const dragSnapshotRef = useRef<BoardDetail | null>(null);

  const [toasts, setToasts] = useState<BoardToastItem[]>([]);

  // Delete confirmations
  const [jobToDelete, setJobToDelete] = useState<JobItem | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<{
    id: string;
    name: string;
    jobsCount: number;
  } | null>(null);
  const [columnToDelete, setColumnToDelete] = useState<BoardColumnItem | null>(null);

  const firstQuickAddInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledQuickAddSignalRef = useRef(0);
  const latestJobMutationSeqRef = useRef<Map<string, number>>(new Map());
  const [kanbanQuickAddSignal, setKanbanQuickAddSignal] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const collisionDetectionStrategy: CollisionDetection = useCallback((args) => {
    const pointerCollisions = pointerWithin(args);
    const intersections = pointerCollisions.length > 0 ? pointerCollisions : rectIntersection(args);

    const jobCollisions = intersections.filter((c) => !isGroupDroppableId(String(c.id)));
    if (jobCollisions.length > 0) {
      return closestCorners({
        ...args,
        droppableContainers: args.droppableContainers.filter((dc) =>
          jobCollisions.some((c) => c.id === dc.id),
        ),
      });
    }

    const groupCollisions = intersections.filter((c) => isGroupDroppableId(String(c.id)));
    const firstGroupCollision = groupCollisions[0];
    if (firstGroupCollision) {
      return [firstGroupCollision];
    }

    return closestCorners(args);
  }, []);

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
    setSelectedJobIds(new Set());
    setOpenJobId(null);
    setIsBulkDeleteConfirmOpen(false);
    setActiveDragJobId(null);
    dragSnapshotRef.current = null;
    void fetchBoard();
  }, [fetchBoard]);

  // Clear table row selection when switching away from Table view
  useEffect(() => {
    if (activeView !== 'table') {
      setSelectedJobIds(new Set());
    }
  }, [activeView]);

  // Focus first group's quick-add input (Table) or first column quick-add (Kanban) when triggered from Topbar / Sidebar "+"
  useEffect(() => {
    if (
      focusQuickAddSignal === 0 ||
      focusQuickAddSignal === lastHandledQuickAddSignalRef.current ||
      !board
    ) {
      return;
    }
    lastHandledQuickAddSignalRef.current = focusQuickAddSignal;

    const firstGroup = board.groups[0];
    if (!firstGroup) {
      pushToast('error', 'Crie um grupo antes de adicionar o primeiro job.');
      return;
    }

    if (activeView === 'kanban') {
      setKanbanQuickAddSignal((prev) => prev + 1);
      return;
    }

    if (activeView !== 'table') {
      onChangeView('table');
    }

    if (groupBy !== 'group') {
      setGroupBy('group');
    }
    if (firstGroup.isCollapsed) {
      setBoard((prev) =>
        prev
          ? {
              ...prev,
              groups: prev.groups.map((g, idx) => (idx === 0 ? { ...g, isCollapsed: false } : g)),
            }
          : prev,
      );
      if (canManageStructure) {
        void updateBoardGroup(firstGroup.id, { isCollapsed: false }).catch(() => undefined);
      }
    }
    setTimeout(() => {
      firstQuickAddInputRef.current?.focus();
      firstQuickAddInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [
    focusQuickAddSignal,
    board,
    activeView,
    groupBy,
    canManageStructure,
    onChangeView,
    pushToast,
  ]);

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

  const openJobContext = useMemo(() => {
    if (!board || !openJobId) return null;
    for (const group of board.groups) {
      const found = group.jobs.find((j) => j.id === openJobId);
      if (found) {
        return {
          job: found,
          group: { id: group.id, name: group.name, color: group.color },
        };
      }
    }
    return null;
  }, [board, openJobId]);

  const activeDragContext = useMemo(() => {
    if (!board || !activeDragJobId) return null;
    for (const group of board.groups) {
      const found = group.jobs.find((j) => j.id === activeDragJobId);
      if (found) {
        return { job: found, groupColor: group.color };
      }
    }
    return null;
  }, [board, activeDragJobId]);

  const bulkTargetGroups = useMemo(() => {
    if (!board) return [];
    return board.groups.map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      jobsCount: g.jobs.length,
    }));
  }, [board]);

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

    if (canManageStructure) {
      void updateBoardGroup(section.id, { isCollapsed: nextCollapsed }).catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao salvar estado do grupo.'));
      });
    }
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

    const removedJobIds = new Set(
      board.groups.find((g) => g.id === target.id)?.jobs.map((j) => j.id) ?? [],
    );

    const snapshot = board;
    const optimistic: BoardDetail = {
      ...board,
      groups: board.groups.filter((g) => g.id !== target.id),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    if (removedJobIds.size > 0) {
      setSelectedJobIds((prev) => {
        const next = new Set(prev);
        for (const id of removedJobIds) next.delete(id);
        return next;
      });
      if (openJobId && removedJobIds.has(openJobId)) {
        setOpenJobId(null);
      }
    }

    void deleteBoardGroup(target.id).catch((err: unknown) => {
      setBoard(snapshot);
      syncSidebarSummary(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir grupo. Alteração revertida.'));
    });
  }

  // --- Board Columns & Labels Actions ---

  function handleCreateColumn(name: string, type: BoardColumnType) {
    if (!board) return;
    const snapshot = board;
    const tempId = `temp-col-${String(Date.now())}`;
    const nowIso = new Date().toISOString();
    const optimisticCol: BoardColumnItem = {
      id: tempId,
      boardId: board.id,
      name,
      type,
      position: board.columns.length,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setBoard({
      ...board,
      columns: [...board.columns, optimisticCol],
    });

    void createBoardColumn(board.id, { name, type })
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                columns: current.columns.map((col) => (col.id === tempId ? res.column : col)),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao criar coluna. Alteração revertida.'));
      });
  }

  function handleUpdateColumn(columnId: string, patch: { name?: string; position?: number }) {
    if (!board) return;
    const snapshot = board;

    setBoard((current) => {
      if (!current) return current;
      let nextColumns = current.columns.map((col) =>
        col.id === columnId
          ? { ...col, ...(patch.name !== undefined ? { name: patch.name } : {}) }
          : col,
      );

      if (patch.position !== undefined) {
        const oldIdx = nextColumns.findIndex((c) => c.id === columnId);
        if (oldIdx !== -1) {
          const clampedIdx = Math.max(0, Math.min(patch.position, nextColumns.length - 1));
          nextColumns = arrayMove(nextColumns, oldIdx, clampedIdx).map((col, idx) => ({
            ...col,
            position: idx,
          }));
        }
      }

      return { ...current, columns: nextColumns };
    });

    void updateBoardColumn(columnId, patch)
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                columns: current.columns
                  .map((col) => (col.id === columnId ? res.column : col))
                  .sort(
                    (a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt),
                  ),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar coluna. Alteração revertida.'));
      });
  }

  function handleConfirmDeleteColumn() {
    if (!board || !columnToDelete) return;
    const target = columnToDelete;
    setColumnToDelete(null);

    const snapshot = board;
    setBoard({
      ...board,
      columns: board.columns.filter((c) => c.id !== target.id),
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((job) => ({
          ...job,
          columnValues: omitColumnValue(job.columnValues, target.id),
        })),
      })),
    });

    void deleteBoardColumn(target.id).catch((err: unknown) => {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir coluna. Alteração revertida.'));
    });
  }

  async function handleCreateLabel(input: {
    kind: BoardLabelKind;
    label: string;
    color: string;
    isDone?: boolean;
  }): Promise<void> {
    if (!board) return;
    try {
      const res = await createBoardLabel(board.id, input);
      setBoard((current) =>
        current
          ? {
              ...current,
              labels: [...current.labels, res.label],
            }
          : current,
      );
    } catch (err: unknown) {
      pushToast('error', getErrorMessage(err, 'Erro ao criar etiqueta.'));
    }
  }

  async function handleUpdateLabel(
    labelId: string,
    patch: { label?: string; color?: string; isDone?: boolean },
  ): Promise<void> {
    if (!board) return;
    const snapshot = board;

    setBoard((current) =>
      current
        ? {
            ...current,
            labels: current.labels.map((lbl) =>
              lbl.id === labelId
                ? {
                    ...lbl,
                    ...(patch.label !== undefined ? { label: patch.label } : {}),
                    ...(patch.color !== undefined ? { color: patch.color } : {}),
                    ...(patch.isDone !== undefined ? { isDone: patch.isDone } : {}),
                  }
                : lbl,
            ),
          }
        : current,
    );

    try {
      const res = await updateBoardLabel(labelId, patch);
      setBoard((current) =>
        current
          ? {
              ...current,
              labels: current.labels.map((lbl) => (lbl.id === labelId ? res.label : lbl)),
            }
          : current,
      );
    } catch (err: unknown) {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao atualizar etiqueta. Alteração revertida.'));
    }
  }

  async function handleDeleteLabel(labelId: string): Promise<void> {
    if (!board) return;
    const target = board.labels.find((l) => l.id === labelId);
    if (!target) return;

    const siblings = getBoardLabelsByKind(board.labels, target.kind).filter(
      (l) => l.id !== labelId,
    );
    const localFallback = siblings[0];
    if (!localFallback) {
      pushToast('error', 'Não é possível excluir a última etiqueta deste tipo.');
      return;
    }

    const snapshot = board;
    setBoard((current) => {
      if (!current) return current;
      return {
        ...current,
        labels: current.labels.filter((l) => l.id !== labelId),
        groups: current.groups.map((g) => ({
          ...g,
          jobs: g.jobs.map((job) => {
            if (target.kind === 'STATUS' && job.status === target.key) {
              return { ...job, status: localFallback.key };
            }
            if (target.kind === 'PRIORITY' && job.priority === target.key) {
              return { ...job, priority: localFallback.key };
            }
            return job;
          }),
        })),
      };
    });

    if (target.kind === 'STATUS' && filters.status === target.key) {
      setFilters((prev) => ({ ...prev, status: 'ALL' }));
    }
    if (target.kind === 'PRIORITY' && filters.priority === target.key) {
      setFilters((prev) => ({ ...prev, priority: 'ALL' }));
    }

    try {
      const res = await deleteBoardLabel(labelId);
      if (res.fallbackKey !== localFallback.key) {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((job) => {
                    if (
                      target.kind === 'STATUS' &&
                      job.status === localFallback.key &&
                      snapshot.groups.some((sg) =>
                        sg.jobs.some((sj) => sj.id === job.id && sj.status === target.key),
                      )
                    ) {
                      return { ...job, status: res.fallbackKey };
                    }
                    if (
                      target.kind === 'PRIORITY' &&
                      job.priority === localFallback.key &&
                      snapshot.groups.some((sg) =>
                        sg.jobs.some((sj) => sj.id === job.id && sj.priority === target.key),
                      )
                    ) {
                      return { ...job, priority: res.fallbackKey };
                    }
                    return job;
                  }),
                })),
              }
            : current,
        );
      }
    } catch (err: unknown) {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir etiqueta. Alteração revertida.'));
    }
  }

  // --- Job Actions (Optimistic + Rollback) ---

  function createJobInGroup(
    groupId: string,
    title: string,
    options?: { status?: JobStatus; position?: number },
  ) {
    if (!board) return;
    const targetGroup = board.groups.find((g) => g.id === groupId);
    if (!targetGroup) return;

    const snapshot = board;
    const tempId = `temp-job-${String(Date.now())}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const statusLabels = getBoardLabelsByKind(board.labels, 'STATUS');
    const priorityLabels = getBoardLabelsByKind(board.labels, 'PRIORITY');
    const statusKeys = new Set(statusLabels.map((l) => l.key));
    const normalizedGroupName = targetGroup.name.toLowerCase();
    const inferredStatus =
      options?.status ??
      (normalizedGroupName.includes('produ') && statusKeys.has('IN_PROGRESS')
        ? 'IN_PROGRESS'
        : normalizedGroupName.includes('revis') && statusKeys.has('IN_REVIEW')
          ? 'IN_REVIEW'
          : normalizedGroupName.includes('conclu')
            ? (statusLabels.find((l) => l.isDone)?.key ?? statusLabels[0]?.key ?? 'DONE')
            : statusKeys.has('BACKLOG')
              ? 'BACKLOG'
              : (statusLabels[0]?.key ?? 'BACKLOG'));
    const defaultPriority = priorityLabels.some((l) => l.key === 'MEDIUM')
      ? 'MEDIUM'
      : (priorityLabels[0]?.key ?? 'MEDIUM');

    const maxPos = targetGroup.jobs.reduce(
      (max, job) => (job.position > max ? job.position : max),
      -1,
    );
    const nextPosition = options?.position ?? maxPos + 1;

    const optimisticAssignees: BoardUserSummary[] =
      !canManageStructure && currentUser
        ? [
            {
              id: currentUser.id,
              name: currentUser.name,
              email: currentUser.email,
              avatarUrl: currentUser.avatarUrl,
            },
          ]
        : [];

    const optimisticJob: JobItem = {
      id: tempId,
      boardId: board.id,
      groupId,
      title,
      description: null,
      status: inferredStatus,
      priority: defaultPriority,
      assignees: optimisticAssignees,
      estimatedHours: null,
      dailyHours: null,
      sectorId: null,
      sector: null,
      startDate: null,
      dueDate: null,
      position: nextPosition,
      createdById: currentUser?.id ?? board.createdById,
      createdAt: nowIso,
      updatedAt: nowIso,
      steps: [],
      updatesCount: 0,
      columnValues: {},
    };

    const optimistic: BoardDetail = {
      ...board,
      groups: board.groups.map((g) =>
        g.id === groupId ? { ...g, jobs: [...g.jobs, optimisticJob] } : g,
      ),
    };
    setBoard(optimistic);
    syncSidebarSummary(optimistic);

    void createJob(board.id, {
      title,
      groupId,
      priority: defaultPriority,
      ...(options?.status !== undefined ? { status: options.status } : {}),
      ...(options?.position !== undefined ? { position: options.position } : {}),
    })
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

  function handleCreateJob(groupId: string, title: string) {
    createJobInGroup(groupId, title);
  }

  function handleCreateJobInStatus(status: JobStatus, title: string) {
    if (!board) return;
    const firstGroup = board.groups[0];
    if (!firstGroup) {
      pushToast('error', 'Crie um grupo antes de adicionar o primeiro job.');
      return;
    }
    let maxPosInStatus: number | null = null;
    for (const group of board.groups) {
      for (const job of group.jobs) {
        if (job.status === status && (maxPosInStatus === null || job.position > maxPosInStatus)) {
          maxPosInStatus = job.position;
        }
      }
    }
    const nextPosition = maxPosInStatus === null ? 0 : maxPosInStatus + 1000;
    createJobInGroup(firstGroup.id, title, { status, position: nextPosition });
  }

  function handleCommitKanbanMove(payload: KanbanMoveCommitPayload) {
    setBoard(payload.nextBoard);

    const requests = [
      updateJob(payload.movedJobId, {
        status: payload.nextStatus,
        position: payload.nextPosition,
      }),
      ...payload.extraPositionUpdates.map((u) => updateJob(u.jobId, { position: u.position })),
    ];

    void Promise.all(requests)
      .then((results) => {
        const updatedById = new Map(results.map((res) => [res.job.id, res.job]));
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((j) => updatedById.get(j.id) ?? j),
                })),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(payload.snapshot);
        pushToast(
          'error',
          getErrorMessage(err, 'Erro ao mover job no Kanban. Alteração revertida.'),
        );
      });
  }

  function handleUpdateJob(jobId: string, patch: JobUpdatePatch) {
    if (!board) return;
    const snapshot = board;
    const mutationSeq = (latestJobMutationSeqRef.current.get(jobId) ?? 0) + 1;
    latestJobMutationSeqRef.current.set(jobId, mutationSeq);

    let previousJob: JobItem | null = null;
    for (const group of board.groups) {
      const match = group.jobs.find((j) => j.id === jobId);
      if (match) {
        previousJob = match;
        break;
      }
    }

    setBoard((current) => {
      if (!current) return current;
      let updatedJob: JobItem | null = null;
      let sourceGroupId: string | null = null;

      for (const group of current.groups) {
        const existing = group.jobs.find((j) => j.id === jobId);
        if (existing) {
          sourceGroupId = group.id;
          const nextColumnValues = patch.columnValues
            ? mergeColumnValues(existing.columnValues, patch.columnValues)
            : existing.columnValues;
          const nextEstimatedHours =
            patch.estimatedHours !== undefined
              ? patch.estimatedHours
              : patch.dailyHours !== undefined && patch.dailyHours !== null
                ? Math.round(
                    Object.values(patch.dailyHours).reduce((acc, val) => acc + val, 0) * 100,
                  ) / 100
                : existing.estimatedHours;
          const nextDailyHours =
            patch.dailyHours !== undefined
              ? patch.dailyHours
              : patch.estimatedHours !== undefined
                ? null
                : existing.dailyHours;
          updatedJob = {
            ...existing,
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
          break;
        }
      }

      if (!updatedJob || !sourceGroupId) return current;

      const targetGroupId = patch.groupId ?? sourceGroupId;
      const targetExists =
        targetGroupId !== sourceGroupId && current.groups.some((g) => g.id === targetGroupId);

      if (!targetExists) {
        const finalJob = updatedJob;
        return {
          ...current,
          groups: current.groups.map((g) =>
            g.id === sourceGroupId
              ? { ...g, jobs: g.jobs.map((j) => (j.id === jobId ? finalJob : j)) }
              : g,
          ),
        };
      }

      const movedJob = updatedJob;
      return {
        ...current,
        groups: current.groups.map((g) => {
          if (g.id === sourceGroupId) {
            return { ...g, jobs: g.jobs.filter((j) => j.id !== jobId) };
          }
          if (g.id === targetGroupId) {
            return { ...g, jobs: sortJobsByPosition([...g.jobs, movedJob]) };
          }
          return g;
        }),
      };
    });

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
        setBoard((current) => {
          if (!current) return current;
          const serverJob = res.job;
          const currentGroup = findGroupContainingJob(current, jobId);
          const targetExists = current.groups.some((g) => g.id === serverJob.groupId);

          if (!currentGroup || !targetExists || currentGroup.id === serverJob.groupId) {
            return {
              ...current,
              groups: current.groups.map((g) => ({
                ...g,
                jobs: g.jobs.map((j) => (j.id === jobId ? serverJob : j)),
              })),
            };
          }

          return {
            ...current,
            groups: current.groups.map((g) => {
              if (g.id === currentGroup.id) {
                return { ...g, jobs: g.jobs.filter((j) => j.id !== jobId) };
              }
              if (g.id === serverJob.groupId) {
                return { ...g, jobs: sortJobsByPosition([...g.jobs, serverJob]) };
              }
              return g;
            }),
          };
        });
      })
      .catch((err: unknown) => {
        if (latestJobMutationSeqRef.current.get(jobId) !== mutationSeq) {
          pushToast('error', getErrorMessage(err, 'Erro ao atualizar job.'));
          return;
        }
        if (previousJob) {
          const restored = previousJob;
          setBoard((current) => {
            if (!current) return snapshot;
            const currentGroup = findGroupContainingJob(current, jobId);
            if (!currentGroup || currentGroup.id === restored.groupId) {
              return {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((j) => (j.id === jobId ? restored : j)),
                })),
              };
            }
            return {
              ...current,
              groups: current.groups.map((g) => {
                if (g.id === currentGroup.id) {
                  return { ...g, jobs: g.jobs.filter((j) => j.id !== jobId) };
                }
                if (g.id === restored.groupId) {
                  return { ...g, jobs: sortJobsByPosition([...g.jobs, restored]) };
                }
                return g;
              }),
            };
          });
        } else {
          setBoard(snapshot);
        }
        pushToast('error', getErrorMessage(err, 'Erro ao atualizar job. Alteração revertida.'));
      });
  }

  async function handleSaveJobDescription(
    jobId: string,
    description: string | null,
  ): Promise<boolean> {
    if (!board) return false;
    const snapshot = board;

    setBoard((current) =>
      current
        ? {
            ...current,
            groups: current.groups.map((g) => ({
              ...g,
              jobs: g.jobs.map((job) => (job.id === jobId ? { ...job, description } : job)),
            })),
          }
        : current,
    );

    try {
      const res = await updateJob(jobId, { description });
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
      return true;
    } catch (err: unknown) {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao salvar briefing. Alteração revertida.'));
      return false;
    }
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

    setSelectedJobIds((prev) => {
      if (!prev.has(target.id)) return prev;
      const next = new Set(prev);
      next.delete(target.id);
      return next;
    });
    if (openJobId === target.id) {
      setOpenJobId(null);
    }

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

    setBoard((current) =>
      current
        ? {
            ...current,
            groups: current.groups.map((g) => ({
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
          }
        : current,
    );

    void createJobStep(jobId, { title, status: 'TODO' })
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

    setBoard((current) =>
      current
        ? {
            ...current,
            groups: current.groups.map((g) => ({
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
          }
        : current,
    );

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
        pushToast(
          'error',
          getErrorMessage(err, 'Erro ao atualizar subetapa. Alteração revertida.'),
        );
      });
  }

  function handleDeleteStep(jobId: string, stepId: string) {
    if (!board) return;
    const snapshot = board;

    setBoard((current) =>
      current
        ? {
            ...current,
            groups: current.groups.map((g) => ({
              ...g,
              jobs: g.jobs.map((job) =>
                job.id === jobId
                  ? { ...job, steps: job.steps.filter((s) => s.id !== stepId) }
                  : job,
              ),
            })),
          }
        : current,
    );

    void deleteJobStep(stepId).catch((err: unknown) => {
      setBoard(snapshot);
      pushToast('error', getErrorMessage(err, 'Erro ao excluir subetapa. Alteração revertida.'));
    });
  }

  // --- Drawer Details & Updates Counter Sync ---

  function handleOpenJobDetails(job: JobItem) {
    if (job.id.startsWith('temp-')) return;
    setOpenJobId(job.id);
  }

  const handleSyncUpdatesCount = useCallback((jobId: string, updatesCount: number) => {
    setBoard((current) => {
      if (!current) return current;
      const needsUpdate = current.groups.some((g) =>
        g.jobs.some((job) => job.id === jobId && job.updatesCount !== updatesCount),
      );
      if (!needsUpdate) return current;
      return {
        ...current,
        groups: current.groups.map((g) => ({
          ...g,
          jobs: g.jobs.map((job) => (job.id === jobId ? { ...job, updatesCount } : job)),
        })),
      };
    });
  }, []);

  // --- Drag-and-Drop Handlers ---

  function handleDragStart(event: DragStartEvent) {
    if (!board || groupBy !== 'group') return;
    const activeId = String(event.active.id);
    dragSnapshotRef.current = board;
    setActiveDragJobId(activeId);
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over || !board || groupBy !== 'group') return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const sourceGroup = findGroupContainingJob(board, activeId);
    if (!sourceGroup) return;

    const targetGroupId = isGroupDroppableId(overId)
      ? extractGroupIdFromDroppable(overId)
      : findGroupContainingJob(board, overId)?.id;

    if (!targetGroupId || sourceGroup.id === targetGroupId) return;

    const activeJob = sourceGroup.jobs.find((j) => j.id === activeId);
    if (!activeJob) return;

    const targetGroup = board.groups.find((g) => g.id === targetGroupId);
    if (!targetGroup) return;

    let insertIndex = targetGroup.jobs.length;
    if (!isGroupDroppableId(overId)) {
      const overIndex = targetGroup.jobs.findIndex((j) => j.id === overId);
      if (overIndex >= 0) {
        const translatedRect = active.rect.current.translated;
        const isBelowOverItem =
          translatedRect !== null && translatedRect.top > over.rect.top + over.rect.height / 2;
        insertIndex = overIndex + (isBelowOverItem ? 1 : 0);
      }
    }

    const movedJob: JobItem = { ...activeJob, groupId: targetGroupId };

    setBoard((current) => {
      if (!current) return current;
      const currentSource = findGroupContainingJob(current, activeId);
      if (!currentSource || currentSource.id === targetGroupId) return current;

      return {
        ...current,
        groups: current.groups.map((g) => {
          if (g.id === currentSource.id) {
            return { ...g, jobs: g.jobs.filter((j) => j.id !== activeId) };
          }
          if (g.id === targetGroupId) {
            const withoutActive = g.jobs.filter((j) => j.id !== activeId);
            const clamped = Math.max(0, Math.min(insertIndex, withoutActive.length));
            const nextJobs = [
              ...withoutActive.slice(0, clamped),
              movedJob,
              ...withoutActive.slice(clamped),
            ];
            return { ...g, jobs: nextJobs };
          }
          return g;
        }),
      };
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const snapshot = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveDragJobId(null);

    if (!snapshot || !board) return;

    const { active, over } = event;
    if (!over) {
      setBoard(snapshot);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);

    const currentGroup = findGroupContainingJob(board, activeId);
    if (!currentGroup) {
      setBoard(snapshot);
      return;
    }

    let nextBoard = board;

    if (!isGroupDroppableId(overId) && activeId !== overId) {
      const oldIndex = currentGroup.jobs.findIndex((j) => j.id === activeId);
      const newIndex = currentGroup.jobs.findIndex((j) => j.id === overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        const reorderedJobs = arrayMove(currentGroup.jobs, oldIndex, newIndex);
        nextBoard = {
          ...board,
          groups: board.groups.map((g) =>
            g.id === currentGroup.id ? { ...g, jobs: reorderedJobs } : g,
          ),
        };
      }
    }

    const origGroup = findGroupContainingJob(snapshot, activeId);
    const finalGroup = findGroupContainingJob(nextBoard, activeId);
    if (!origGroup || !finalGroup) {
      setBoard(snapshot);
      return;
    }

    const origIndex = origGroup.jobs.findIndex((j) => j.id === activeId);
    const finalIndex = finalGroup.jobs.findIndex((j) => j.id === activeId);

    if (origGroup.id === finalGroup.id && origIndex === finalIndex) {
      setBoard(snapshot);
      return;
    }

    const siblings = finalGroup.jobs.filter((j) => j.id !== activeId);
    const newPosition = calculateJobInsertPosition(siblings, finalIndex);

    const optimisticWithPos: BoardDetail = {
      ...nextBoard,
      groups: nextBoard.groups.map((g) =>
        g.id === finalGroup.id
          ? {
              ...g,
              jobs: g.jobs.map((j) =>
                j.id === activeId ? { ...j, groupId: finalGroup.id, position: newPosition } : j,
              ),
            }
          : g,
      ),
    };

    setBoard(optimisticWithPos);

    void updateJob(activeId, {
      groupId: finalGroup.id,
      position: newPosition,
    })
      .then((res) => {
        setBoard((current) =>
          current
            ? {
                ...current,
                groups: current.groups.map((g) => ({
                  ...g,
                  jobs: g.jobs.map((j) => (j.id === activeId ? res.job : j)),
                })),
              }
            : current,
        );
      })
      .catch((err: unknown) => {
        setBoard(snapshot);
        pushToast('error', getErrorMessage(err, 'Erro ao mover job. Posição revertida.'));
      });
  }

  function handleDragCancel() {
    if (dragSnapshotRef.current) {
      setBoard(dragSnapshotRef.current);
      dragSnapshotRef.current = null;
    }
    setActiveDragJobId(null);
  }

  // --- Selection & Bulk Actions ---

  function handleToggleSelectJob(jobId: string) {
    if (jobId.startsWith('temp-')) return;
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  }

  function handleToggleSelectGroup(jobIds: string[], selectAll: boolean) {
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      for (const id of jobIds) {
        if (id.startsWith('temp-')) continue;
        if (selectAll) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  }

  async function executeBulkAction(
    buildBody: (jobIds: string[]) => BulkJobsBody,
    applyOptimistic: (prev: BoardDetail, idsSet: Set<string>) => BoardDetail,
    errorFallback: string,
  ) {
    if (!board || selectedJobIds.size === 0 || isBulkSubmitting) return;

    const jobIds = Array.from(selectedJobIds).filter((id) => !id.startsWith('temp-'));
    if (jobIds.length === 0) {
      setSelectedJobIds(new Set());
      return;
    }

    const idsSet = new Set(jobIds);
    const snapshot = board;
    const prevSelected = new Set(selectedJobIds);

    const optimistic = applyOptimistic(board, idsSet);
    setBoard(optimistic);
    syncSidebarSummary(optimistic);
    setIsBulkSubmitting(true);

    try {
      const body = buildBody(jobIds);
      await bulkUpdateJobs(body);
      setSelectedJobIds(new Set());

      if (body.action === 'delete') {
        setExpandedJobIds((prev) => {
          const next = new Set(prev);
          for (const id of idsSet) next.delete(id);
          return next;
        });
        if (openJobId && idsSet.has(openJobId)) {
          setOpenJobId(null);
        }
      }
    } catch (err: unknown) {
      setBoard(snapshot);
      syncSidebarSummary(snapshot);
      setSelectedJobIds(prevSelected);
      pushToast('error', getErrorMessage(err, errorFallback));
    } finally {
      setIsBulkSubmitting(false);
    }
  }

  function handleBulkStatus(status: JobStatus) {
    void executeBulkAction(
      (jobIds) => ({ jobIds, action: 'updateStatus', status }),
      (prev, idsSet) => ({
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          jobs: g.jobs.map((j) => (idsSet.has(j.id) ? { ...j, status } : j)),
        })),
      }),
      'Erro ao atualizar status dos jobs selecionados.',
    );
  }

  function handleBulkPriority(priority: JobPriority) {
    void executeBulkAction(
      (jobIds) => ({ jobIds, action: 'updatePriority', priority }),
      (prev, idsSet) => ({
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          jobs: g.jobs.map((j) => (idsSet.has(j.id) ? { ...j, priority } : j)),
        })),
      }),
      'Erro ao atualizar prioridade dos jobs selecionados.',
    );
  }

  function handleBulkAssignees(nextAssignees: BoardUserSummary[]) {
    const assigneeIds = nextAssignees.map((u) => u.id);
    void executeBulkAction(
      (jobIds) => ({ jobIds, action: 'updateAssignee', assigneeIds }),
      (prev, idsSet) => ({
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          jobs: g.jobs.map((j) => (idsSet.has(j.id) ? { ...j, assignees: nextAssignees } : j)),
        })),
      }),
      'Erro ao atribuir responsáveis aos jobs selecionados.',
    );
  }

  function handleBulkMoveToGroup(targetGroupId: string) {
    void executeBulkAction(
      (jobIds) => ({ jobIds, action: 'moveToGroup', groupId: targetGroupId }),
      (prev, idsSet) => {
        const movedJobs: JobItem[] = [];
        for (const g of prev.groups) {
          if (g.id === targetGroupId) continue;
          for (const j of g.jobs) {
            if (idsSet.has(j.id)) {
              movedJobs.push({ ...j, groupId: targetGroupId });
            }
          }
        }
        return {
          ...prev,
          groups: prev.groups.map((g) => {
            if (g.id === targetGroupId) {
              return { ...g, jobs: sortJobsByPosition([...g.jobs, ...movedJobs]) };
            }
            return { ...g, jobs: g.jobs.filter((j) => !idsSet.has(j.id)) };
          }),
        };
      },
      'Erro ao mover os jobs selecionados.',
    );
  }

  function handleConfirmBulkDelete() {
    setIsBulkDeleteConfirmOpen(false);
    void executeBulkAction(
      (jobIds) => ({ jobIds, action: 'delete' }),
      (prev, idsSet) => ({
        ...prev,
        groups: prev.groups.map((g) => ({
          ...g,
          jobs: g.jobs.filter((j) => !idsSet.has(j.id)),
        })),
      }),
      'Erro ao excluir os jobs selecionados.',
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
  const isDndEnabled = groupBy === 'group';
  const selectedCount = activeView === 'table' ? selectedJobIds.size : 0;

  return (
    <div className={`mx-auto max-w-[1600px] space-y-6 ${selectedCount > 0 ? 'pb-24' : ''}`}>
      <BoardHeader
        board={board}
        users={users}
        activeView={activeView}
        filters={filters}
        groupBy={groupBy}
        totalJobsCount={totalJobsCount}
        filteredJobsCount={filteredJobsCount}
        canManageStructure={canManageStructure}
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
            {canManageStructure
              ? 'Crie seções para organizar os jobs da pauta, como “A Fazer”, “Em Produção” e “Concluído”.'
              : 'Aguarde um administrador ou gestor criar os grupos deste board.'}
          </p>
          {canManageStructure && (
            <button
              type="button"
              onClick={() => {
                handleCreateGroup('A Fazer', '#579BFC');
              }}
              className="mt-4 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
            >
              Criar primeiro grupo
            </button>
          )}
        </div>
      ) : activeView === 'dashboard' ? (
        <BoardDashboardView
          board={board}
          filters={filters}
          onClearFilters={() => {
            setFilters(INITIAL_BOARD_FILTERS);
          }}
          onOpenJobDetails={handleOpenJobDetails}
        />
      ) : activeView === 'kanban' ? (
        <BoardKanbanView
          board={board}
          filters={filters}
          users={users}
          canManageLabels={canManageStructure}
          quickAddSignal={kanbanQuickAddSignal}
          onClearFilters={() => {
            setFilters(INITIAL_BOARD_FILTERS);
          }}
          onUpdateJob={handleUpdateJob}
          onCreateJobInStatus={handleCreateJobInStatus}
          onOpenJobDetails={handleOpenJobDetails}
          onPreviewBoardUpdate={setBoard}
          onCommitKanbanMove={handleCommitKanbanMove}
          onCreateLabel={handleCreateLabel}
          onUpdateLabel={handleUpdateLabel}
          onDeleteLabel={handleDeleteLabel}
        />
      ) : activeView === 'float' ? (
        <BoardTimelineView
          board={board}
          users={users}
          filters={filters}
          canManageStructure={canManageStructure}
          currentUserId={currentUser?.id ?? null}
          onClearFilters={() => {
            setFilters(INITIAL_BOARD_FILTERS);
          }}
          onOpenJobDetails={handleOpenJobDetails}
          onUpdateJob={handleUpdateJob}
          onToast={pushToast}
        />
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
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetectionStrategy}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="space-y-6">
            {sections.map((section, index) => (
              <BoardGroupSection
                key={section.id}
                section={section}
                columns={board.columns}
                labels={board.labels}
                users={users}
                expandedJobIds={expandedJobIds}
                selectedJobIds={selectedJobIds}
                isDndEnabled={isDndEnabled}
                canManageStructure={canManageStructure}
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
                onCreateColumn={handleCreateColumn}
                onUpdateColumn={handleUpdateColumn}
                onRequestDeleteColumn={(column) => {
                  setColumnToDelete(column);
                }}
                onCreateLabel={handleCreateLabel}
                onUpdateLabel={handleUpdateLabel}
                onDeleteLabel={handleDeleteLabel}
                onCreateJob={handleCreateJob}
                onToggleExpandJob={handleToggleExpandJob}
                onToggleSelectJob={handleToggleSelectJob}
                onToggleSelectGroup={handleToggleSelectGroup}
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

          <DragOverlay dropAnimation={null}>
            {activeDragContext ? (
              <JobDragOverlay
                job={activeDragContext.job}
                groupColor={activeDragContext.groupColor}
                labels={board.labels}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Job Details Drawer */}
      <JobDetailsDrawer
        job={openJobContext?.job ?? null}
        group={openJobContext?.group ?? null}
        columns={board.columns}
        labels={board.labels}
        canManageLabels={canManageStructure}
        users={users}
        isModalBlockingEscape={
          jobToDelete !== null || isBulkDeleteConfirmOpen || columnToDelete !== null
        }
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
        onCreateLabel={handleCreateLabel}
        onUpdateLabel={handleUpdateLabel}
        onDeleteLabel={handleDeleteLabel}
        onSyncUpdatesCount={handleSyncUpdatesCount}
        onToast={pushToast}
      />

      {/* Floating Bulk Actions Bar */}
      <BulkActionsBar
        selectedCount={selectedCount}
        groups={bulkTargetGroups}
        labels={board.labels}
        users={users}
        isSubmitting={isBulkSubmitting}
        onClearSelection={() => {
          setSelectedJobIds(new Set());
        }}
        onBulkStatus={handleBulkStatus}
        onBulkPriority={handleBulkPriority}
        onBulkAssignees={handleBulkAssignees}
        onBulkMoveToGroup={handleBulkMoveToGroup}
        onRequestBulkDelete={() => {
          setIsBulkDeleteConfirmOpen(true);
        }}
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

      {/* Bulk Delete Jobs Confirmation */}
      <ConfirmModal
        isOpen={isBulkDeleteConfirmOpen}
        title={`Excluir ${String(selectedCount)} ${selectedCount === 1 ? 'job selecionado' : 'jobs selecionados'}?`}
        description={
          <p>
            Esta ação removerá{' '}
            <strong className="text-[#F3F4F6]">
              {selectedCount} {selectedCount === 1 ? 'job' : 'jobs'}
            </strong>{' '}
            e todas as suas subetapas e comentários permanentemente.
          </p>
        }
        confirmLabel={
          selectedCount === 1 ? 'Excluir 1 job' : `Excluir ${String(selectedCount)} jobs`
        }
        variant="danger"
        isLoading={isBulkSubmitting}
        onConfirm={handleConfirmBulkDelete}
        onClose={() => {
          setIsBulkDeleteConfirmOpen(false);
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
                {groupToDelete.jobsCount} {groupToDelete.jobsCount === 1 ? 'job' : 'jobs'}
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

      {/* Delete Column Confirmation */}
      <ConfirmModal
        isOpen={columnToDelete !== null}
        title={columnToDelete ? `Excluir coluna "${columnToDelete.name}"?` : 'Excluir coluna'}
        description={
          <p>
            Esta ação removerá a coluna e todos os valores preenchidos nela nos jobs deste board
            permanentemente.
          </p>
        }
        confirmLabel="Excluir coluna"
        variant="danger"
        onConfirm={handleConfirmDeleteColumn}
        onClose={() => {
          setColumnToDelete(null);
        }}
      />

      <ToastList toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
