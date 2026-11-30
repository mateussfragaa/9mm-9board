# Arquitetura do 9Board

O **9Board** é a plataforma web interna da **9mm** projetada para substituir o Monday na gestão de pautas, jobs, alocação de equipe e integração operacional com o Slack.

---

## 1. Visão Geral e Stack Tecnológica

- **Monorepo:** `pnpm` workspaces (`apps/*`, `packages/*`)
- **Backend (`apps/api`):** Node.js 22+ · TypeScript (strict) · Fastify · Prisma ORM · PostgreSQL 16 · Zod
- **Frontend (`apps/web`):** React 19 · TypeScript (strict) · Vite · Tailwind CSS
- **Pacote Compartilhado (`packages/shared`):** Tipos de domínio, enums, constantes e schemas Zod compartilhados entre API e Web
- **Infraestrutura Local / VPS:** Docker Compose (`docker/docker-compose.yml`) com PostgreSQL 16
- **CI (GitHub Actions):** `.github/workflows/ci.yml` executando ESLint, Prettier, `tsc --noEmit` e build em Pull Requests para `main` e `develop`

---

## 2. Estrutura de Pastas do Monorepo

```text
9mm-9board/
├── .agents/
│   └── skills/                 # Agent Skills do projeto (git-workflow, 9board-ui, prisma-postgres, pre-commit-check)
├── .github/
│   └── workflows/
│       └── ci.yml              # Pipeline de validação em PRs para main e develop
├── apps/
│   ├── api/                    # Backend Fastify + Prisma + Zod
│   │   ├── prisma/
│   │   │   └── schema.prisma   # Schema PostgreSQL (Sistema Base no Sprint 0)
│   │   └── src/
│   │       ├── config/         # Validação de variáveis de ambiente (Zod)
│   │       ├── lib/            # Instância singleton do PrismaClient
│   │       ├── app.ts          # Construção da instância Fastify e rotas base (/health)
│   │       └── server.ts       # Bootstrap HTTP e graceful shutdown
│   └── web/                    # Frontend React + Vite + Tailwind CSS
│       └── src/
│           ├── components/     # Shell visual do 9Board (Sidebar, Topbar, etc.)
│           ├── App.tsx
│           ├── main.tsx
│           └── index.css       # Tokens e tema dark (#0E1012 / #16181A / #26292E / #FACC15)
├── docker/
│   └── docker-compose.yml      # PostgreSQL 16 local / base para VPS
├── docs/
│   └── ARCHITECTURE.md         # Documentação arquitetural e roadmap
├── packages/
│   └── shared/                 # Contratos Zod, enums de papéis e constantes visuais/domínio
├── .env.example                # Variáveis de ambiente documentadas
├── .gitignore
├── .prettierrc.json
├── eslint.config.mjs           # Configuração flat do ESLint para todo o monorepo
├── package.json                # Scripts globais do workspace
├── pnpm-workspace.yaml
├── README.md
└── tsconfig.base.json          # Configuração base TypeScript strict
```

---

## 3. Modelo de Dados Base (Sprint 0)

No Sprint 0, o `apps/api/prisma/schema.prisma` cobre exclusivamente o **Sistema Base** de identidade, organização, configuração, sessões e auditoria:

- **`User`**: usuários internos autenticados via Slack OAuth, vinculados ao `slackUserId`, e-mail corporativo (`@9mm.com.br`), papel (`ADMIN`, `GESTOR`, `COLABORADOR`) e status de ativação.
- **`Group` & `GroupMember`**: setores/equipes operacionais da 9mm (ex.: Direção de Arte, Redação, Produção, Mídia) e vínculo N:N com usuários.
- **`WorkspaceSetting`**: configurações globais chave-valor do workspace (ex.: domínio permitido, parâmetros de pauta e notificações).
- **`Session`**: controle explícito de sessões ativas, expiração, IP, User-Agent e revogação administrativa.
- **`AuditLog`**: trilha imutável de auditoria registrando ator, ação, entidade afetada, metadados JSON e IP.

---

## 4. Roadmap por Módulos

| Fase         | Escopo Principal                                                                                                                              | Status                 |
| :----------- | :-------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------- |
| **Sprint 0** | Agent Skills, estrutura do monorepo, Docker Compose, CI, schema Prisma base e setup Git (`main` + `develop`)                                  | Concluído / Base atual |
| **Módulo 1** | Autenticação via Slack OAuth 2.0 com trava de domínio (`@9mm.com.br`), persistência de `slack_user_id` e gestão de sessão                     | Planejado              |
| **Módulo 2** | Painel Admin: CRUD de usuários (`ADMIN` / `GESTOR` / `COLABORADOR`), Grupos/Setores, Configurações Gerais, Sessões ativas e Logs de Auditoria | Planejado              |
| **Módulo 3** | Core 9Board: Pautas, Grupos de Jobs, Tabela expansível por etapas, Drawer de detalhes com cronômetro automático e fluxo `+ Novo job`          | Planejado              |
| **Módulo 4** | Integração bidirecional com Slack (notificações de etapas/prazos, comandos/ações rápidas e sincronização de status)                           | Planejado              |
| **Módulo 5** | Visões Kanban, Float (capacidade por dia útil / HSD), Dashboard gerencial e motor de automações                                               | Planejado              |

---

## 5. Fluxo Git e Estratégia de CI

- **`main`**: branch estável para releases/produção.
- **`develop`**: branch de integração contínua.
- **`feature/<modulo>-<descricao>`**: branches curtas criadas a partir de `develop` para cada entrega.
- **Conventional Commits**: obrigatório em todos os commits (`feat`, `fix`, `chore`, `docs`, `refactor`, `ci`, `test`).
- **Pull Requests**: todo PR direcionado a `main` ou `develop` dispara `.github/workflows/ci.yml` executando `pnpm lint`, `pnpm format:check`, `pnpm typecheck` e `pnpm build`.
