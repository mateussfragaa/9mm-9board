import { BOARD_VIEWS, isManagerRole, type BoardSummary, type BoardView } from '@9board/shared';
import {
  LayoutGrid,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '../features/auth';

interface AppShellProps {
  children: ReactNode;
  boards: BoardSummary[];
  isLoadingBoards?: boolean;
  activeBoardId: string | null;
  activeView: BoardView;
  onChangeView: (view: BoardView) => void;
  onSelectBoard: (boardId: string) => void;
  onOpenCreateBoard: () => void;
  onQuickNewJob: () => void;
  isMyWorkActive?: boolean;
  onOpenMyWork?: () => void;
  isSettingsActive?: boolean;
  onOpenSettings?: () => void;
  onBackToBoard?: () => void;
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) {
    return '9';
  }
  if (!last || parts.length === 1) {
    return first.slice(0, 2).toUpperCase();
  }
  const firstChar = first[0] ?? '';
  const lastChar = last[0] ?? '';
  return `${firstChar}${lastChar}`.toUpperCase();
}

function RoleBadge({ role }: { role: 'ADMIN' | 'GESTOR' | 'COLABORADOR' }) {
  if (role === 'ADMIN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#FACC15]/30 bg-[#FACC15]/10 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#FACC15]">
        <ShieldCheck className="h-3.5 w-3.5" />
        ADMIN
      </span>
    );
  }

  if (role === 'GESTOR') {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#60A5FA]">
        GESTOR
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1 text-[11px] font-medium tracking-wider text-[#9CA3AF]">
      COLABORADOR
    </span>
  );
}

export function AppShell({
  children,
  boards,
  isLoadingBoards = false,
  activeBoardId,
  activeView,
  onChangeView,
  onSelectBoard,
  onOpenCreateBoard,
  onQuickNewJob,
  isMyWorkActive = false,
  onOpenMyWork,
  isSettingsActive = false,
  onOpenSettings,
  onBackToBoard,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const isAdmin = user?.role === 'ADMIN';
  const canManageStructure = isManagerRole(user?.role);
  const canQuickAddJob = canManageStructure || boards.length > 0;
  const activeBoard = boards.find((b) => b.id === activeBoardId) ?? null;

  function renderSidebarContent(isMobile: boolean) {
    const collapsed = !isMobile && isSidebarCollapsed;

    return (
      <div className="flex h-full flex-col">
        {/* Brand + Quick Add */}
        <div
          className={`flex items-center border-b border-[#26292E] px-3 py-3 ${
            collapsed ? 'flex-col gap-2.5' : 'justify-between gap-2'
          }`}
        >
          <div className={`flex items-center gap-2.5 ${collapsed ? 'flex-col' : ''}`}>
            <button
              type="button"
              onClick={() => {
                onBackToBoard?.();
                setIsMobileSidebarOpen(false);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#FACC15] text-sm font-extrabold text-[#0E1012] shadow-sm transition-transform hover:scale-105"
              title="9Board - Voltar à visão principal"
            >
              9
            </button>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-tight text-[#F3F4F6]">9Board</p>
                <p className="text-[10px] text-[#6B7280]">Workspace 9mm</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            {canQuickAddJob && (
              <button
                type="button"
                onClick={() => {
                  onQuickNewJob();
                  setIsMobileSidebarOpen(false);
                }}
                title="Novo job"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-[#26292E] bg-[#0E1012] text-[#9CA3AF] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}

            {isMobile ? (
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                }}
                aria-label="Fechar menu"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#9CA3AF] hover:bg-[#1D2024] hover:text-[#F3F4F6]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsSidebarCollapsed((prev) => !prev);
                }}
                title={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#1D2024] hover:text-[#F3F4F6]"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Primary Navigation + Boards Section */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3">
          {/* Top-level Meu Trabalho Item */}
          {onOpenMyWork && (
            <div className="mb-4 border-b border-[#26292E] pb-3">
              {collapsed ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenMyWork();
                    setIsMobileSidebarOpen(false);
                  }}
                  title="Meu Trabalho"
                  aria-label="Meu Trabalho"
                  className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    isMyWorkActive
                      ? 'border-[#FACC15]/50 bg-[#FACC15]/15 text-[#FACC15]'
                      : 'border-transparent text-[#9CA3AF] hover:bg-[#1D2024] hover:text-[#F3F4F6]'
                  }`}
                >
                  <ListChecks className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenMyWork();
                    setIsMobileSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    isMyWorkActive
                      ? 'border-[#FACC15]/35 bg-[#1D2024] text-[#FACC15] shadow-xs'
                      : 'border-transparent text-[#D1D5DB] hover:bg-[#1D2024]/60 hover:text-[#F3F4F6]'
                  }`}
                >
                  <ListChecks className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold">
                    Meu Trabalho
                  </span>
                </button>
              )}
            </div>
          )}

          {!collapsed ? (
            <div className="mb-2 flex items-center justify-between px-1.5">
              <span className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
                Boards
              </span>
              {canManageStructure && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenCreateBoard();
                    setIsMobileSidebarOpen(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2 py-0.5 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#FACC15]/60 hover:text-[#FACC15]"
                >
                  <Plus className="h-3 w-3" />
                  Novo Board
                </button>
              )}
            </div>
          ) : (
            canManageStructure && (
              <div className="mb-2 flex justify-center">
                <button
                  type="button"
                  onClick={onOpenCreateBoard}
                  title="Novo Board"
                  aria-label="Novo Board"
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-[#3A3F47] text-[#9CA3AF] transition-colors hover:border-[#FACC15] hover:text-[#FACC15]"
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          )}

          {isLoadingBoards && boards.length === 0 ? (
            <div className="flex items-center justify-center py-6 text-[#6B7280]">
              <Loader2 className="h-4 w-4 animate-spin text-[#FACC15]" />
            </div>
          ) : boards.length === 0 ? (
            !collapsed && (
              <div className="rounded-lg border border-dashed border-[#26292E] bg-[#0E1012]/60 p-3 text-center">
                <p className="text-[11px] text-[#9CA3AF]">
                  {canManageStructure ? 'Nenhum board criado.' : 'Nenhum board atribuído ainda.'}
                </p>
                {canManageStructure && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCreateBoard();
                      setIsMobileSidebarOpen(false);
                    }}
                    className="mt-2 inline-flex items-center gap-1 rounded-md bg-[#FACC15] px-2.5 py-1 text-[11px] font-semibold text-[#0E1012] hover:bg-[#EAB308]"
                  >
                    <Plus className="h-3 w-3" />
                    Novo Board
                  </button>
                )}
              </div>
            )
          ) : (
            <nav aria-label="Lista de boards" className="space-y-1">
              {boards.map((board) => {
                const isActive = !isSettingsActive && !isMyWorkActive && activeBoardId === board.id;

                if (collapsed) {
                  return (
                    <button
                      key={board.id}
                      type="button"
                      onClick={() => {
                        onSelectBoard(board.id);
                      }}
                      title={board.name}
                      style={
                        isActive
                          ? { borderColor: board.color, backgroundColor: `${board.color}1F` }
                          : undefined
                      }
                      className={`mx-auto flex h-9 w-9 items-center justify-center rounded-lg border text-xs font-bold transition-colors ${
                        isActive
                          ? 'text-[#F3F4F6]'
                          : 'border-transparent text-[#9CA3AF] hover:bg-[#1D2024] hover:text-[#F3F4F6]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: board.color }}
                      />
                    </button>
                  );
                }

                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => {
                      onSelectBoard(board.id);
                      setIsMobileSidebarOpen(false);
                    }}
                    className={`group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'border-[#FACC15]/35 bg-[#1D2024] text-[#F3F4F6] shadow-xs'
                        : 'border-transparent text-[#9CA3AF] hover:bg-[#1D2024]/60 hover:text-[#F3F4F6]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-[#0E1012]"
                      style={{ backgroundColor: board.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">
                      {board.name}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] tabular-nums ${
                        isActive
                          ? 'bg-[#0E1012] font-semibold text-[#FACC15]'
                          : 'text-[#6B7280] group-hover:text-[#9CA3AF]'
                      }`}
                    >
                      {board.jobsCount}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#0E1012] text-[#F3F4F6]">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Navegação principal"
        className={`hidden shrink-0 flex-col border-r border-[#26292E] bg-[#16181A] transition-[width] duration-200 lg:flex ${
          isSidebarCollapsed ? 'w-14' : 'w-60'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => {
              setIsMobileSidebarOpen(false);
            }}
          />
          <aside
            aria-label="Menu lateral"
            className="relative z-10 flex w-64 flex-col border-r border-[#26292E] bg-[#16181A] shadow-2xl"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-[#26292E] bg-[#16181A] px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsMobileSidebarOpen(true);
              }}
              aria-label="Abrir navegação"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#26292E] bg-[#0E1012] text-[#9CA3AF] hover:text-[#F3F4F6] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <span className="hidden text-xs font-medium text-[#9CA3AF] sm:inline">
              {isSettingsActive
                ? 'Configurações do sistema'
                : isMyWorkActive
                  ? 'Visão pessoal'
                  : 'Visualização de pauta'}
            </span>
            <span className="hidden h-4 w-px bg-[#26292E] sm:inline-block" aria-hidden="true" />
            <h1 className="truncate text-sm font-semibold tracking-tight text-[#F3F4F6]">
              {isSettingsActive
                ? '9Board - Painel Administrativo'
                : isMyWorkActive
                  ? '9Board - Meu Trabalho'
                  : activeBoard
                    ? `9Board - ${activeBoard.name}`
                    : '9Board - Área Central'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {!isSettingsActive && !isMyWorkActive && activeBoardId !== null && (
              <>
                <nav
                  aria-label="Modos de visualização"
                  className="hidden items-center gap-1.5 md:flex"
                >
                  {BOARD_VIEWS.map((view) => {
                    const isActive = activeView === view;
                    return (
                      <button
                        key={view}
                        type="button"
                        onClick={() => {
                          onChangeView(view);
                        }}
                        className={
                          isActive
                            ? 'rounded-md bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors'
                            : 'rounded-md border border-[#26292E] bg-[#0E1012] px-3 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]'
                        }
                      >
                        {view}
                      </button>
                    );
                  })}
                </nav>

                {canQuickAddJob && (
                  <button
                    type="button"
                    onClick={onQuickNewJob}
                    className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-[#26292E] bg-[#0E1012] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Novo job</span>
                  </button>
                )}
              </>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={isSettingsActive ? onBackToBoard : onOpenSettings}
                className={
                  isSettingsActive
                    ? 'inline-flex items-center gap-1.5 rounded-md bg-[#FACC15] px-2.5 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors'
                    : 'inline-flex items-center gap-1.5 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]'
                }
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isSettingsActive ? 'Voltar ao 9Board' : 'Configurações'}
                </span>
              </button>
            )}

            {user && (
              <div className="ml-1 flex items-center gap-2.5 border-l border-[#26292E] pl-2.5 sm:ml-2 sm:gap-3 sm:pl-3">
                <div className="hidden xl:block">
                  <RoleBadge role={user.role} />
                </div>

                <div className="flex items-center gap-2">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="h-7 w-7 rounded-full border border-[#26292E] object-cover"
                    />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#26292E] bg-[#1D2024] text-[11px] font-semibold text-[#F3F4F6]">
                      {getUserInitials(user.name)}
                    </div>
                  )}
                  <span
                    className="hidden max-w-[130px] truncate text-xs font-medium text-[#F3F4F6] sm:inline"
                    title={user.name}
                  >
                    {user.name}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void logout();
                  }}
                  title="Sair da conta"
                  className="inline-flex items-center gap-1 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#EF4444]/40 hover:text-[#EF4444]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {!isSettingsActive && !isMyWorkActive && activeBoardId !== null && (
          <nav
            aria-label="Modos de visualização mobile"
            className="flex items-center gap-1.5 overflow-x-auto border-b border-[#26292E] bg-[#16181A]/90 px-4 py-2 md:hidden"
          >
            {BOARD_VIEWS.map((view) => {
              const isActive = activeView === view;
              return (
                <button
                  key={view}
                  type="button"
                  onClick={() => {
                    onChangeView(view);
                  }}
                  className={
                    isActive
                      ? 'shrink-0 rounded-md bg-[#FACC15] px-3 py-1.5 text-xs font-semibold text-[#0E1012] transition-colors'
                      : 'shrink-0 rounded-md border border-[#26292E] bg-[#0E1012] px-3 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]'
                  }
                >
                  {view}
                </button>
              );
            })}
          </nav>
        )}

        <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
