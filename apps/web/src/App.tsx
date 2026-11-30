import { AppShell } from './components/AppShell';
import { AuthProvider, useAuth } from './features/auth';
import { LoginPage } from './features/auth/LoginPage';

const SPRINT_MODULES = [
  { code: 'Sprint 0', title: 'Monorepo, Prisma Base & CI', status: 'Concluído' },
  { code: 'Módulo 1', title: 'Auth Slack OAuth 2.0 (@9mm.com.br)', status: 'Ativo' },
  { code: 'Módulo 2', title: 'Painel Admin, Grupos & Auditoria', status: 'Planejado' },
  { code: 'Módulo 3', title: 'Core 9Board: Pautas, Etapas & Drawer', status: 'Planejado' },
] as const;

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

function MainDashboard() {
  const { user } = useAuth();

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            CONTROLE CENTRAL
          </p>
          <h2 className="text-xl font-semibold text-[#F3F4F6]">9Board — Área de Pautas & Jobs</h2>
          <p className="text-sm text-[#9CA3AF]">
            Bem-vindo(a), <span className="font-medium text-[#F3F4F6]">{user?.name}</span>. Sistema
            operacional de pautas e demandas da 9mm Propaganda.
          </p>
        </div>

        <section className="rounded-xl border border-[#26292E] bg-[#16181A] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-[#26292E] pb-3">
            <div className="flex items-center gap-2.5">
              <span className="h-4 w-1 rounded-full bg-[#FACC15]" aria-hidden="true" />
              <span className="text-xs font-semibold tracking-wider text-[#F3F4F6] uppercase">
                ROADMAP DE IMPLEMENTAÇÃO
              </span>
            </div>
            <span className="rounded bg-[#0E1012] px-2 py-0.5 font-mono text-xs text-[#9CA3AF]">
              #0E1012 · #16181A · #FACC15
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {SPRINT_MODULES.map((item) => (
              <div
                key={item.code}
                className="flex items-center justify-between rounded-lg border border-[#26292E] bg-[#0E1012] px-4 py-3"
              >
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-[#FACC15] uppercase">
                    {item.code}
                  </p>
                  <p className="text-sm font-medium text-[#F3F4F6]">{item.title}</p>
                </div>
                <span className="rounded-full border border-[#26292E] bg-[#16181A] px-2.5 py-0.5 text-xs text-[#9CA3AF]">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  return <MainDashboard />;
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
