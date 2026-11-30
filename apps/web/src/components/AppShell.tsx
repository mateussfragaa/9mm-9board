import { BOARD_VIEWS, type BoardView } from '@9board/shared';
import { Plus, Settings, ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [activeView, setActiveView] = useState<BoardView>('Tabela');

  return (
    <div className="flex min-h-screen bg-[#0E1012] text-[#F3F4F6]">
      <aside
        aria-label="Navegação principal"
        className="flex w-14 shrink-0 flex-col items-center gap-3 border-r border-[#26292E] bg-[#16181A] py-3"
      >
        <div
          className="flex h-8 w-8 items-center justify-center rounded-md bg-[#FACC15] text-sm font-extrabold text-[#0E1012] shadow-sm"
          title="9Board"
        >
          9
        </div>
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
            <span className="text-xs font-medium text-[#9CA3AF]">Visualização de pauta</span>
            <span className="h-4 w-px bg-[#26292E]" aria-hidden="true" />
            <h1 className="text-sm font-semibold tracking-tight text-[#F3F4F6]">
              9Board - Área Central
            </h1>
          </div>

          <div className="flex items-center gap-2">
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

            <button
              type="button"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#26292E] bg-[#0E1012] px-2.5 py-1.5 text-xs font-medium text-[#9CA3AF] transition-colors hover:border-[#3A3F47] hover:text-[#F3F4F6]"
            >
              <Settings className="h-3.5 w-3.5" />
              Configurações
            </button>

            <span className="inline-flex items-center gap-1 rounded-md border border-[#FACC15]/30 bg-[#FACC15]/10 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#FACC15]">
              <ShieldCheck className="h-3.5 w-3.5" />
              ADMIN
            </span>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
