import { AppShell } from './components/AppShell';

const SPRINT_MODULES = [
  { code: 'Sprint 0', title: 'Monorepo, Prisma Base & CI', status: 'Ativo' },
  { code: 'Módulo 1', title: 'Auth Slack OAuth 2.0 (@9mm.com.br)', status: 'Próximo' },
  { code: 'Módulo 2', title: 'Painel Admin, Grupos & Auditoria', status: 'Planejado' },
  { code: 'Módulo 3', title: 'Core 9Board: Pautas, Etapas & Drawer', status: 'Planejado' },
] as const;

export function App() {
  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#FACC15] uppercase">
            CONTROLE CENTRAL
          </p>
          <h2 className="text-xl font-semibold text-[#F3F4F6]">
            9Board — Estrutura Base (Sprint 0)
          </h2>
          <p className="text-sm text-[#9CA3AF]">
            Fundação modular pronta para autenticação Slack, painel administrativo e operação de
            pautas da 9mm.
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

export default App;
