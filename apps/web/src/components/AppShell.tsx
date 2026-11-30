import { BOARD_VIEWS, type BoardView } from '@9board/shared';
import { LogOut, Plus, Settings, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '../features/auth';

interface AppShellProps {
  children: ReactNode;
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
  isSettingsActive = false,
  onOpenSettings,
  onBackToBoard,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [activeView, setActiveView] = useState<BoardView>('Tabela');

  const isAdmin = user?.role === 'ADMIN';

  return (
    <div className="flex min-h-screen bg-[#0E1012] text-[#F3F4F6]">
      <aside
        aria-label="Navegação principal"
        className="flex w-14 shrink-0 flex-col items-center gap-3 border-r border-[#26292E] bg-[#16181A] py-3"
      >
        <button
          type="button"
          onClick={onBackToBoard}
          className="flex h-8 w-8 items-center justify-center rounded-md bg-[#FACC15] text-sm font-extrabold text-[#0E1012] shadow-sm transition-transform hover:scale-105"
          title="9Board - Voltar à visão principal"
        >
          9
        </button>
        <button
          type="button"
          title="Novo job"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#26292E] bg-[#0E1012] text-[#9CA3AF] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
        >
          <Plus className="h-4 w-4" />
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-4 border-b border-[#26292E] bg-[#16181A] px-5">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[#9CA3AF]">
              {isSettingsActive ? 'Configurações do sistema' : 'Visualização de pauta'}
            </span>
            <span className="h-4 w-px bg-[#26292E]" aria-hidden="true" />
            <h1 className="text-sm font-semibold tracking-tight text-[#F3F4F6]">
              {isSettingsActive ? '9Board - Painel Administrativo' : '9Board - Área Central'}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {!isSettingsActive && (
              <>
                <nav aria-label="Modos de visualização" className="flex items-center gap-1.5">
                  {BOARD_VIEWS.map((view) => {
                    const isActive = activeView === view;
                    return (
                      <button
                        key={view}
                        type="button"
                        onClick={() => {
                          setActiveView(view);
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

                <button
                  type="button"
                  className="ml-1 inline-flex items-center gap-1.5 rounded-md border border-[#26292E] bg-[#0E1012] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-[#FACC15]/50 hover:text-[#FACC15]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo job
                </button>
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
                {isSettingsActive ? 'Voltar ao 9Board' : 'Configurações'}
              </button>
            )}

            {user && (
              <div className="ml-2 flex items-center gap-3 border-l border-[#26292E] pl-3">
                <RoleBadge role={user.role} />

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
                    className="max-w-[130px] truncate text-xs font-medium text-[#F3F4F6]"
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
                  <span>Sair</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
