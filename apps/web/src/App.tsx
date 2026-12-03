import {
  isManagerRole,
  type BoardSummary,
  type BoardUserSummary,
  type BoardView,
} from '@9board/shared';
import { LayoutGrid, ListChecks, Loader2, Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AdminPage } from './features/admin';
import { AuthProvider, useAuth } from './features/auth';
import { LoginPage } from './features/auth/LoginPage';
import {
  BoardPage,
  CreateBoardModal,
  listBoards,
  listWorkspaceUsers,
  MyWorkPage,
} from './modules/boards';

type AppRoute = { view: 'my-work' } | { view: 'admin' } | { view: 'board'; boardId: string | null };

function parseLocationRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { view: 'board', boardId: null };
  }
  const { pathname, hash } = window.location;
  if (hash === '#admin' || pathname === '/admin' || pathname.startsWith('/admin/')) {
    return { view: 'admin' };
  }
  if (hash === '#my-work' || pathname === '/my-work' || pathname.startsWith('/my-work/')) {
    return { view: 'my-work' };
  }
  const boardMatch = /^\/boards\/([^/]+)\/?$/.exec(pathname);
  if (boardMatch?.[1]) {
    return { view: 'board', boardId: decodeURIComponent(boardMatch[1]) };
  }
  return { view: 'board', boardId: null };
}

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0E1012] text-[#F3F4F6]">
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-12 w-12 animate-pulse items-center justify-center rounded-xl bg-[#FACC15] text-xl font-black text-[#0E1012] shadow-lg">
          9
        </div>
        <div className="space-y-1 text-center">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            CONTROLE CENTRAL
          </p>
          <p className="text-xs text-[#9CA3AF]">Carregando 9Board...</p>
        </div>
      </div>
    </div>
  );
}

function EmptyBoardsState({
  canManageStructure,
  onCreateBoard,
  onOpenMyWork,
}: {
  canManageStructure: boolean;
  onCreateBoard: () => void;
  onOpenMyWork: () => void;
}) {
  return (
    <div className="mx-auto mt-14 max-w-lg rounded-2xl border border-[#26292E] bg-[#16181A] p-8 text-center shadow-xl">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#FACC15]/30 bg-[#FACC15]/10 text-[#FACC15]">
        <LayoutGrid className="h-7 w-7" />
      </div>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
        9BOARD WORKSPACE
      </p>
      <h2 className="mt-1 text-xl font-bold text-[#F3F4F6]">
        {canManageStructure ? 'Crie o seu primeiro board' : 'Nenhum board atribuído ainda'}
      </h2>
      <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
        {canManageStructure
          ? 'Organize pautas, campanhas, clientes e demandas da 9mm em tabelas colaborativas com grupos, subetapas e responsáveis.'
          : 'Assim que um job ou subetapa for atribuído a você, o board correspondente aparecerá automaticamente aqui.'}
      </p>
      {canManageStructure ? (
        <button
          type="button"
          onClick={onCreateBoard}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#FACC15] px-5 py-2.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
        >
          <Plus className="h-4 w-4" />
          Criar primeiro board
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenMyWork}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#FACC15] px-5 py-2.5 text-xs font-semibold text-[#0E1012] transition-colors hover:bg-[#EAB308]"
        >
          <ListChecks className="h-4 w-4" />
          Ir para Meu Trabalho
        </button>
      )}
    </div>
  );
}

function AppContent() {
  const { user, isLoading: isAuthLoading, isAuthenticated } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseLocationRoute());
  const [activeView, setActiveView] = useState<BoardView>('Tabela');

  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [isLoadingBoards, setIsLoadingBoards] = useState(false);
  const [hasLoadedBoards, setHasLoadedBoards] = useState(false);

  const [workspaceUsers, setWorkspaceUsers] = useState<BoardUserSummary[]>([]);
  const [isCreateBoardOpen, setIsCreateBoardOpen] = useState(false);
  const [focusQuickAddSignal, setFocusQuickAddSignal] = useState(0);

  const isAdmin = user?.role === 'ADMIN';
  const canManageStructure = isManagerRole(user?.role);

  const navigateTo = useCallback((path: string, nextRoute: AppRoute, replace = false) => {
    if (typeof window !== 'undefined') {
      if (replace) {
        window.history.replaceState(null, '', path);
      } else {
        window.history.pushState(null, '', path);
      }
    }
    setRoute(nextRoute);
  }, []);

  // Listen to browser Back / Forward
  useEffect(() => {
    function handlePopState() {
      setRoute(parseLocationRoute());
    }
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Fallback to board if non-admin tries to open admin
  useEffect(() => {
    if (!isAdmin && route.view === 'admin') {
      const firstId = boards[0]?.id ?? null;
      navigateTo(firstId ? `/boards/${firstId}` : '/', { view: 'board', boardId: firstId }, true);
    }
  }, [isAdmin, route.view, boards, navigateTo]);

  // Load boards & workspace users after authentication
  useEffect(() => {
    if (!isAuthenticated) {
      setBoards([]);
      setWorkspaceUsers([]);
      setHasLoadedBoards(false);
      return;
    }

    let cancelled = false;
    setIsLoadingBoards(true);

    void Promise.all([listBoards(), listWorkspaceUsers()])
      .then(([boardsRes, usersRes]) => {
        if (cancelled) return;
        setBoards(boardsRes.boards);
        setWorkspaceUsers(usersRes.users);
        setHasLoadedBoards(true);
      })
      .catch((err: unknown) => {
        console.error('Erro ao carregar dados iniciais de boards:', err);
        if (!cancelled) {
          setHasLoadedBoards(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingBoards(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // Redirect automatically to first board when in board area without ID in URL
  useEffect(() => {
    if (!isAuthenticated || !hasLoadedBoards) return;
    if (route.view === 'board' && route.boardId === null && boards.length > 0) {
      const firstBoard = boards[0];
      if (firstBoard) {
        navigateTo(`/boards/${firstBoard.id}`, { view: 'board', boardId: firstBoard.id }, true);
      }
    }
  }, [isAuthenticated, hasLoadedBoards, route, boards, navigateTo]);

  const refreshBoards = useCallback(() => {
    if (!isAuthenticated) return;
    void listBoards()
      .then((boardsRes) => {
        setBoards(boardsRes.boards);
      })
      .catch((err: unknown) => {
        console.error('Erro ao atualizar lista de boards:', err);
      });
  }, [isAuthenticated]);

  const handleBoardSummaryUpdated = useCallback((updated: BoardSummary) => {
    setBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  }, []);

  function handleSelectBoard(boardId: string) {
    setActiveView('Tabela');
    navigateTo(`/boards/${boardId}`, { view: 'board', boardId });
  }

  function handleOpenMyWork() {
    navigateTo('/my-work', { view: 'my-work' });
  }

  function handleBoardCreated(newBoard: BoardSummary) {
    setBoards((prev) => [...prev, newBoard]);
    setActiveView('Tabela');
    navigateTo(`/boards/${newBoard.id}`, { view: 'board', boardId: newBoard.id });
  }

  function handleNavigateAdmin() {
    if (isAdmin) {
      navigateTo('/admin', { view: 'admin' });
    }
  }

  function handleBackToBoard() {
    const targetId = boards[0]?.id ?? null;
    navigateTo(targetId ? `/boards/${targetId}` : '/', { view: 'board', boardId: targetId });
  }

  function handleQuickNewJob() {
    if (boards.length === 0) {
      if (canManageStructure) {
        setIsCreateBoardOpen(true);
      }
      return;
    }
    if (route.view !== 'board' || !route.boardId) {
      const firstId = boards[0]?.id;
      if (firstId) {
        navigateTo(`/boards/${firstId}`, { view: 'board', boardId: firstId });
      }
    }
    if (activeView !== 'Tabela') {
      setActiveView('Tabela');
    }
    setFocusQuickAddSignal((prev) => prev + 1);
  }

  if (isAuthLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const isSettingsActive = route.view === 'admin' && isAdmin;
  const isMyWorkActive = route.view === 'my-work';
  const activeBoardId = route.view === 'board' ? route.boardId : null;

  return (
    <>
      <AppShell
        boards={boards}
        isLoadingBoards={isLoadingBoards}
        activeBoardId={activeBoardId}
        activeView={activeView}
        onChangeView={setActiveView}
        onSelectBoard={handleSelectBoard}
        onOpenCreateBoard={() => {
          if (canManageStructure) {
            setIsCreateBoardOpen(true);
          }
        }}
        onQuickNewJob={handleQuickNewJob}
        isMyWorkActive={isMyWorkActive}
        onOpenMyWork={handleOpenMyWork}
        isSettingsActive={isSettingsActive}
        onOpenSettings={handleNavigateAdmin}
        onBackToBoard={handleBackToBoard}
      >
        {isSettingsActive ? (
          <AdminPage onBackToBoard={handleBackToBoard} />
        ) : isMyWorkActive ? (
          <MyWorkPage
            users={workspaceUsers}
            onNavigateToBoard={handleSelectBoard}
            onBoardsChanged={refreshBoards}
          />
        ) : !hasLoadedBoards ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-[#9CA3AF]">
            <Loader2 className="h-6 w-6 animate-spin text-[#FACC15]" />
            <p className="text-xs">Carregando boards...</p>
          </div>
        ) : activeBoardId === null ? (
          <EmptyBoardsState
            canManageStructure={canManageStructure}
            onCreateBoard={() => {
              if (canManageStructure) {
                setIsCreateBoardOpen(true);
              }
            }}
            onOpenMyWork={handleOpenMyWork}
          />
        ) : activeView !== 'Tabela' ? (
          <div className="mx-auto mt-14 max-w-md rounded-2xl border border-[#26292E] bg-[#16181A] p-7 text-center">
            <p className="text-[10px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
              MÓDULO 5 · EM BREVE
            </p>
            <h2 className="mt-1 text-base font-semibold text-[#F3F4F6]">
              Visualização {activeView}
            </h2>
            <p className="mt-1.5 text-xs text-[#9CA3AF]">
              Esta visualização será habilitada nas próximas etapas. Utilize a visão Tabela para
              gerenciar o board completo.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveView('Tabela');
              }}
              className="mt-5 rounded-lg bg-[#FACC15] px-4 py-2 text-xs font-semibold text-[#0E1012] hover:bg-[#EAB308]"
            >
              Voltar para Tabela
            </button>
          </div>
        ) : (
          <BoardPage
            boardId={activeBoardId}
            users={workspaceUsers}
            focusQuickAddSignal={focusQuickAddSignal}
            onBoardSummaryUpdated={handleBoardSummaryUpdated}
            onFallbackToFirstBoard={() => {
              const firstId = boards[0]?.id ?? null;
              navigateTo(
                firstId ? `/boards/${firstId}` : '/',
                { view: 'board', boardId: firstId },
                true,
              );
            }}
          />
        )}
      </AppShell>

      {canManageStructure && (
        <CreateBoardModal
          isOpen={isCreateBoardOpen}
          onClose={() => {
            setIsCreateBoardOpen(false);
          }}
          onCreated={handleBoardCreated}
        />
      )}
    </>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
