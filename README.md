# 9Board — Área Central

Plataforma web interna da **9mm** para gestão de pautas, jobs, alocação de equipe e integração bidirecional com o Slack.

## Stack

- **Monorepo:** `pnpm` workspaces (`apps/api`, `apps/web`, `packages/shared`)
- **Backend (`apps/api`):** Node.js + TypeScript + Fastify + Prisma ORM + PostgreSQL + Zod
- **Frontend (`apps/web`):** React + TypeScript + Vite + Tailwind CSS
- **Infraestrutura:** Docker Compose (`docker/docker-compose.yml`)
- **CI:** GitHub Actions (`.github/workflows/ci.yml`)

## Pré-requisitos

- Node.js `>= 22`
- pnpm `>= 10`
- Docker e Docker Compose (para PostgreSQL local)

## Setup Local

1. Copie o arquivo de variáveis de ambiente:
   ```bash
   cp .env.example .env
   ```
2. Suba o banco de dados PostgreSQL via Docker:
   ```bash
   pnpm docker:up
   ```
3. Instale as dependências:
   ```bash
   pnpm install
   ```
4. Gere o Prisma Client e rode as migrations (quando o banco estiver ativo):
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```
5. Inicie API e Web em desenvolvimento:
   ```bash
   pnpm dev
   ```

## Scripts Principais

| Script              | Descrição                                         |
| :------------------ | :------------------------------------------------ |
| `pnpm dev`          | Executa API e Web em paralelo                     |
| `pnpm lint`         | Executa ESLint em todo o monorepo                 |
| `pnpm format:check` | Valida formatação Prettier                        |
| `pnpm typecheck`    | Executa `tsc --noEmit` strict em todos os pacotes |
| `pnpm build`        | Compila `shared`, `api` e `web`                   |
| `pnpm db:generate`  | Gera o Prisma Client                              |
| `pnpm docker:up`    | Sobe o PostgreSQL local com Docker Compose        |

## Documentação

Consulte [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) para detalhes sobre a arquitetura, roadmap por módulos e fluxo Git.
