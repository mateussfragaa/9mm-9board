import type {
  BoardDetail,
  BoardLabelItem,
  BoardUserSummary,
  JobItem,
  JobStatus,
} from '@9board/shared';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Plus, RotateCcw, SearchX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  buildKanbanColumns,
  calculateJobInsertPosition,
  computeKanbanPositionPlacement,
  hasActiveFilters,
  type BoardFiltersState,
  type KanbanColumnView,
} from '../board.utils';
import type { JobUpdatePatch } from './JobRow';
import { KanbanJobCard, KanbanJobCardOverlay } from './KanbanJobCard';
import type { LabelManagementHandlers } from './LabelEditorPopover';

const STATUS_DROPPABLE_PREFIX = 'kanban-status:';

function toStatusDroppableId(status: JobStatus): string {
  return `${STATUS_DROPPABLE_PREFIX}${status}`;
}

function isStatusDroppableId(id: string): boolean {
  return id.startsWith(STATUS_DROPPABLE_PREFIX);
}

function extractStatusFromDroppable(id: string): JobStatus | null {
  const raw = id.slice(STATUS_DROPPABLE_PREFIX.length);
  return raw.length > 0 ? raw : null;
}

function findJobInBoard(board: BoardDetail, jobId: string) {
  for (const group of board.groups) {
    const job = group.jobs.find((j) => j.id === jobId);
    if (job) {
      return {
        job,
        group: { id: group.id, name: group.name, color: group.color },
      };
    }
  }
  return null;
}

function getColumnJobsFromBoard(board: BoardDetail, status: JobStatus): JobItem[] {
  const jobs: JobItem[] = [];
  for (const group of board.groups) {
    for (const job of group.jobs) {
      if (job.status === status) {
        jobs.push(job);
      }
    }
  }
  jobs.sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  return jobs;
}

export interface KanbanMoveCommitPayload {
  snapshot: BoardDetail;
  nextBoard: BoardDetail;
  movedJobId: string;
  nextStatus: JobStatus;
  nextPosition: number;
  extraPositionUpdates: Array<{ jobId: string; position: number }>;
}

interface BoardKanbanViewProps extends LabelManagementHandlers {
  board: BoardDetail;
  filters: BoardFiltersState;
  users: BoardUserSummary[];
  canManageLabels: boolean;
  quickAddSignal: number;
  onClearFilters: () => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onCreateJobInStatus: (status: JobStatus, title: string) => void;
  onOpenJobDetails: (job: JobItem) => void;
  onPreviewBoardUpdate: (nextBoard: BoardDetail) => void;
  onCommitKanbanMove: (payload: KanbanMoveCommitPayload) => void;
}

interface KanbanColumnProps extends LabelManagementHandlers {
  column: KanbanColumnView;
  labels: BoardLabelItem[];
  canManageLabels: boolean;
  users: BoardUserSummary[];
  isQuickAddOpen: boolean;
  onOpenQuickAdd: (status: JobStatus) => void;
  onCloseQuickAdd: () => void;
  onCreateJobInStatus: (status: JobStatus, title: string) => void;
  onUpdateJob: (jobId: string, patch: JobUpdatePatch) => void;
  onOpenJobDetails: (job: JobItem) => void;
}

function KanbanColumn({
  column,
  labels,
  canManageLabels,
  users,
  isQuickAddOpen,
  onOpenQuickAdd,
  onCloseQuickAdd,
  onCreateJobInStatus,
  onUpdateJob,
  onOpenJobDetails,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: KanbanColumnProps) {
  const [draftTitle, setDraftTitle] = useState('');
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  const { setNodeRef: setColumnDropRef, isOver: isOverColumn } = useDroppable({
    id: toStatusDroppableId(column.status),
    data: {
      type: 'kanban-status',
      status: column.status,
    },
  });

  useEffect(() => {
    if (isQuickAddOpen) {
      setDraftTitle('');
      const timerId = window.setTimeout(() => {
        quickInputRef.current?.focus();
        quickInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 20);
      return () => {
        window.clearTimeout(timerId);
      };
    }
    return undefined;
  }, [isQuickAddOpen]);

  function submitDraft() {
    const trimmed = draftTitle.trim();
    if (!trimmed) return;
    onCreateJobInStatus(column.status, trimmed);
    setDraftTitle('');
    quickInputRef.current?.focus();
  }

  function handleQuickKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitDraft();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraftTitle('');
      onCloseQuickAdd();
    }
  }

  const jobIds = useMemo(() => column.items.map((item) => item.job.id), [column.items]);

  return (
    <section
      className={`flex h-[calc(100vh-305px)] max-h-[760px] min-h-[420px] w-[296px] shrink-0 flex-col overflow-hidden rounded-xl border bg-[#131518] transition-colors sm:w-[308px] ${
        isOverColumn ? 'border-[#FACC15]/70 ring-1 ring-[#FACC15]/30' : 'border-[#26292E]'
      }`}
    >
      {/* Colored Status Accent Strip */}
      <div className="h-1 w-full shrink-0" style={{ backgroundColor: column.color }} />

      {/* Column Header */}
      <header
        style={{ backgroundColor: `${column.color}12` }}
        className="flex shrink-0 items-center justify-between gap-2 border-b border-[#26292E] px-3.5 py-2.5"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: column.color }}
          />
          <h3 className="truncate text-xs font-bold tracking-tight text-[#F3F4F6]">
            {column.label}
          </h3>
        </div>
        <span className="shrink-0 rounded-full border border-[#26292E] bg-[#0E1012]/90 px-2 py-0.5 text-[11px] font-semibold text-[#D1D5DB] tabular-nums">
          {column.items.length}
        </span>
      </header>

      {/* Cards Droppable Body */}
      <div
        ref={setColumnDropRef}
        className={`flex-1 space-y-2.5 overflow-y-auto p-2.5 transition-colors ${
          isOverColumn ? 'bg-[#FACC15]/[0.03]' : ''
        }`}
      >
        <SortableContext items={jobIds} strategy={verticalListSortingStrategy}>
          {column.items.length === 0 ? (
            <div
              className={`flex min-h-[96px] items-center justify-center rounded-xl border border-dashed px-3 py-6 text-center text-xs transition-colors ${
                isOverColumn
                  ? 'border-[#FACC15]/60 bg-[#FACC15]/8 font-medium text-[#FACC15]'
                  : 'border-[#26292E] bg-[#0E1012]/40 text-[#6B7280]'
              }`}
            >
              {isOverColumn ? 'Solte aqui para mover' : 'Nenhum job neste status'}
            </div>
          ) : (
            column.items.map(({ job, group }) => (
              <KanbanJobCard
                key={job.id}
                job={job}
                group={group}
                labels={labels}
                canManageLabels={canManageLabels}
                users={users}
                onUpdateJob={onUpdateJob}
                onOpenJobDetails={onOpenJobDetails}
                onCreateLabel={onCreateLabel}
                onUpdateLabel={onUpdateLabel}
                onDeleteLabel={onDeleteLabel}
              />
            ))
          )}
        </SortableContext>
      </div>

      {/* Column Footer: Quick Add Job */}
      <div className="shrink-0 border-t border-[#26292E] bg-[#16181A]/80 p-2">
        {isQuickAddOpen ? (
          <div className="space-y-1.5 rounded-lg border border-[#FACC15]/60 bg-[#0E1012] p-2">
            <input
              ref={quickInputRef}
              type="text"
              value={draftTitle}
              onChange={(e) => {
                setDraftTitle(e.target.value);
              }}
              onKeyDown={handleQuickKeyDown}
              onBlur={() => {
                if (draftTitle.trim().length === 0) {
                  onCloseQuickAdd();
                }
              }}
              placeholder="Título do job..."
              className="w-full bg-transparent text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:outline-hidden"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-[#6B7280]">Enter para criar · Esc cancela</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={() => {
                    setDraftTitle('');
                    onCloseQuickAdd();
                  }}
                  aria-label="Cancelar"
                  className="rounded p-1 text-[#6B7280] hover:bg-[#1D2024] hover:text-[#F3F4F6]"
                >
                  <X className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={draftTitle.trim().length === 0}
                  onMouseDown={(e) => {
                    e.preventDefault();
                  }}
                  onClick={submitDraft}
                  className="rounded bg-[#FACC15] px-2 py-0.5 text-[10px] font-semibold text-[#0E1012] hover:bg-[#EAB308] disabled:opacity-40"
                >
                  Adicionar
                </button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              onOpenQuickAdd(column.status);
            }}
            className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-[#1D2024] hover:text-[#FACC15]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Adicionar job</span>
          </button>
        )}
      </div>
    </section>
  );
}

export function BoardKanbanView({
  board,
  filters,
  users,
  canManageLabels,
  quickAddSignal,
  onClearFilters,
  onUpdateJob,
  onCreateJobInStatus,
  onOpenJobDetails,
  onPreviewBoardUpdate,
  onCommitKanbanMove,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: BoardKanbanViewProps) {
  const [activeDragJobId, setActiveDragJobId] = useState<string | null>(null);
  const [quickAddStatus, setQuickAddStatus] = useState<JobStatus | null>(null);
  const dragSnapshotRef = useRef<BoardDetail | null>(null);
  const lastQuickSignalRef = useRef(quickAddSignal);

  const columns = useMemo(() => buildKanbanColumns(board, filters), [board, filters]);

  useEffect(() => {
    if (quickAddSignal !== lastQuickSignalRef.current) {
      lastQuickSignalRef.current = quickAddSignal;
      if (quickAddSignal > 0) {
        const firstStatus = columns[0]?.status ?? 'BACKLOG';
        setQuickAddStatus(firstStatus);
      }
    }
  }, [quickAddSignal, columns]);

  const totalFilteredJobs = useMemo(
    () => columns.reduce((acc, col) => acc + col.items.length, 0),
    [columns],
  );

  const activeDragContext = useMemo(() => {
    if (!activeDragJobId) return null;
    return findJobInBoard(board, activeDragJobId);
  }, [board, activeDragJobId]);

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

    const cardCollisions = intersections.filter((c) => !isStatusDroppableId(String(c.id)));
    if (cardCollisions.length > 0) {
      return closestCorners({
        ...args,
        droppableContainers: args.droppableContainers.filter((dc) =>
          cardCollisions.some((c) => c.id === dc.id),
        ),
      });
    }

    const columnCollisions = intersections.filter((c) => isStatusDroppableId(String(c.id)));
    const firstColumnCollision = columnCollisions[0];
    if (firstColumnCollision) {
      return [firstColumnCollision];
    }

    return closestCorners(args);
  }, []);

  function handleDragStart(event: DragStartEvent) {
    const activeId = String(event.active.id);
    dragSnapshotRef.current = board;
    setActiveDragJobId(activeId);
  }

  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    const activeCtx = findJobInBoard(board, activeId);
    if (!activeCtx) return;

    const targetStatus: JobStatus | null = isStatusDroppableId(overId)
      ? extractStatusFromDroppable(overId)
      : (findJobInBoard(board, overId)?.job.status ?? null);

    if (!targetStatus || activeCtx.job.status === targetStatus) {
      return;
    }

    const targetColumnJobs = getColumnJobsFromBoard(board, targetStatus).filter(
      (j) => j.id !== activeId,
    );

    let insertIndex = targetColumnJobs.length;
    if (!isStatusDroppableId(overId)) {
      const overIndex = targetColumnJobs.findIndex((j) => j.id === overId);
      if (overIndex >= 0) {
        const translatedRect = active.rect.current.translated;
        const isBelowOverItem =
          translatedRect !== null && translatedRect.top > over.rect.top + over.rect.height / 2;
        insertIndex = overIndex + (isBelowOverItem ? 1 : 0);
      }
    }

    const tempPosition = calculateJobInsertPosition(targetColumnJobs, insertIndex);

    const nextBoard: BoardDetail = {
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((j) =>
          j.id === activeId ? { ...j, status: targetStatus, position: tempPosition } : j,
        ),
      })),
    };

    onPreviewBoardUpdate(nextBoard);
  }

  function handleDragEnd(event: DragEndEvent) {
    const snapshot = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    setActiveDragJobId(null);

    if (!snapshot) return;

    const { active, over } = event;
    if (!over) {
      onPreviewBoardUpdate(snapshot);
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);

    const origCtx = findJobInBoard(snapshot, activeId);
    const currentCtx = findJobInBoard(board, activeId);
    if (!origCtx || !currentCtx) {
      onPreviewBoardUpdate(snapshot);
      return;
    }

    const origStatus = origCtx.job.status;
    const overStatus: JobStatus | null = isStatusDroppableId(overId)
      ? extractStatusFromDroppable(overId)
      : (findJobInBoard(board, overId)?.job.status ?? null);
    const finalStatus = overStatus ?? currentCtx.job.status;

    const origColumnJobs = getColumnJobsFromBoard(snapshot, origStatus);
    const origIndex = origColumnJobs.findIndex((j) => j.id === activeId);

    // Compute visible order in target column so intra-column arrayMove matches UI exactly
    const targetColumnView = columns.find((c) => c.status === finalStatus);
    let orderedColumnJobs = targetColumnView
      ? targetColumnView.items.map((item) => item.job)
      : getColumnJobsFromBoard(board, finalStatus);

    if (!orderedColumnJobs.some((j) => j.id === activeId)) {
      const overIndex = !isStatusDroppableId(overId)
        ? orderedColumnJobs.findIndex((j) => j.id === overId)
        : -1;
      const insertAt = overIndex >= 0 ? overIndex : orderedColumnJobs.length;
      orderedColumnJobs = [
        ...orderedColumnJobs.slice(0, insertAt),
        currentCtx.job,
        ...orderedColumnJobs.slice(insertAt),
      ];
    } else if (!isStatusDroppableId(overId) && activeId !== overId) {
      const oldIndex = orderedColumnJobs.findIndex((j) => j.id === activeId);
      const newIndex = orderedColumnJobs.findIndex((j) => j.id === overId);
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        orderedColumnJobs = arrayMove(orderedColumnJobs, oldIndex, newIndex);
      }
    }

    const finalIndex = orderedColumnJobs.findIndex((j) => j.id === activeId);
    if (finalIndex === -1) {
      onPreviewBoardUpdate(snapshot);
      return;
    }

    if (origStatus === finalStatus) {
      const origVisibleIdx = buildKanbanColumns(snapshot, filters)
        .find((c) => c.status === origStatus)
        ?.items.findIndex((item) => item.job.id === activeId);
      if (origVisibleIdx === finalIndex || origIndex === -1) {
        onPreviewBoardUpdate(snapshot);
        return;
      }
    }

    const siblings = orderedColumnJobs.filter((j) => j.id !== activeId);
    const { position: newPosition, extraUpdates } = computeKanbanPositionPlacement(
      siblings,
      finalIndex,
    );

    const extraPosMap = new Map(extraUpdates.map((u) => [u.jobId, u.position]));

    const nextBoard: BoardDetail = {
      ...board,
      groups: board.groups.map((g) => ({
        ...g,
        jobs: g.jobs.map((j) => {
          if (j.id === activeId) {
            return { ...j, status: finalStatus, position: newPosition };
          }
          const bumpedPos = extraPosMap.get(j.id);
          if (bumpedPos !== undefined) {
            return { ...j, position: bumpedPos };
          }
          return j;
        }),
      })),
    };

    onCommitKanbanMove({
      snapshot,
      nextBoard,
      movedJobId: activeId,
      nextStatus: finalStatus,
      nextPosition: newPosition,
      extraPositionUpdates: extraUpdates,
    });
  }

  function handleDragCancel() {
    if (dragSnapshotRef.current) {
      onPreviewBoardUpdate(dragSnapshotRef.current);
      dragSnapshotRef.current = null;
    }
    setActiveDragJobId(null);
  }

  const filtersActive = hasActiveFilters(filters);

  return (
    <div className="space-y-3">
      {filtersActive && totalFilteredJobs === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#26292E] bg-[#16181A]/80 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#9CA3AF]">
            <SearchX className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <span>Nenhum job corresponde aos filtros ativos nesta visualização.</span>
          </div>
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-xs font-medium text-[#F3F4F6] hover:border-[#FACC15]/50 hover:text-[#FACC15]"
          >
            <RotateCcw className="h-3 w-3" />
            Limpar filtros
          </button>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetectionStrategy}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex items-stretch gap-3.5 overflow-x-auto pb-3">
          {columns.map((column) => (
            <KanbanColumn
              key={column.status}
              column={column}
              labels={board.labels}
              canManageLabels={canManageLabels}
              users={users}
              isQuickAddOpen={quickAddStatus === column.status}
              onOpenQuickAdd={setQuickAddStatus}
              onCloseQuickAdd={() => {
                setQuickAddStatus(null);
              }}
              onCreateJobInStatus={onCreateJobInStatus}
              onUpdateJob={onUpdateJob}
              onOpenJobDetails={onOpenJobDetails}
              onCreateLabel={onCreateLabel}
              onUpdateLabel={onUpdateLabel}
              onDeleteLabel={onDeleteLabel}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDragContext ? (
            <KanbanJobCardOverlay
              job={activeDragContext.job}
              group={activeDragContext.group}
              labels={board.labels}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
