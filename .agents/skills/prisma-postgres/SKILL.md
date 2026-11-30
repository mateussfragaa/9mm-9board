---
name: prisma-postgres
description: >-
  Convenções de modelagem SQL, Prisma ORM, migrations e trilha de auditoria no
  PostgreSQL para o 9Board. Use sempre ao alterar schema.prisma ou criar
  migrations e consultas em apps/api.
---

# Prisma & PostgreSQL — Convenções do 9Board

Este guia padroniza a modelagem de dados e o ciclo de migrations em `apps/api/prisma/schema.prisma`.

## 1. Nomenclatura e Mapeamento

- **Models Prisma**: `PascalCase` no singular (`User`, `Group`, `GroupMember`, `WorkspaceSetting`, `Session`, `AuditLog`).
- **Tabelas no PostgreSQL**: `snake_case` no plural via `@@map("users")`, `@@map("audit_logs")`.
- **Campos**: `camelCase` no Prisma/TypeScript mapeados para `snake_case` no banco com `@map("...")` sempre que tiverem mais de uma palavra (ex.: `slackUserId String? @unique @map("slack_user_id")`).
- **Enums**: `PascalCase` para o nome do enum e `SCREAMING_SNAKE_CASE` para valores (`ADMIN`, `GESTOR`, `COLABORADOR`), com `@@map` em `snake_case`.

## 2. Colunas Padrão e Integridade

- **Chave primária**: `id String @id @default(cuid())`.
- **Timestamps**: incluir `createdAt DateTime @default(now()) @map("created_at")` e `updatedAt DateTime @updatedAt @map("updated_at")` em entidades mutáveis.
- **Logs imutáveis**: `AuditLog` possui apenas `createdAt` (nunca `updatedAt`).
- **Relacionamentos**:
  - Definir `onDelete` explícito (`Cascade` para tabelas de junção/sessões dependentes, `SetNull` ou `Restrict` quando houver preservação histórica como em `AuditLog.actor`).
  - Criar `@@index([...])` para todas as chaves estrangeiras e colunas usadas frequentemente em filtros (`email`, `action`, `entityType`, `expiresAt`).

## 3. Auditoria (`AuditLog`)

Toda operação sensível de sistema ou negócio deve gravar um evento no `AuditLog`:

- Autenticação: `auth.login`, `auth.login_blocked_domain`, `auth.logout`, `auth.session_revoked`.
- Administração: `user.created`, `user.updated`, `user.role_changed`, `user.deactivated`, `group.created`, `group.member_added`, `setting.updated`.
- **Regra de segurança**: nunca armazenar senhas, segredos OAuth, `access_token` ou `tokenHash` dentro do campo `metadata` do `AuditLog`.

## 4. Fluxo de Migrations

- **Desenvolvimento local**:
  1. Edite `apps/api/prisma/schema.prisma`.
  2. Valide com `pnpm --filter @9board/api exec prisma validate`.
  3. Gere o cliente com `pnpm db:generate`.
  4. Crie e aplique a migration com `pnpm --filter @9board/api exec prisma migrate dev --name <descricao_snake_case>`.
- **Produção / VPS**:
  - Nunca rodar `migrate dev` ou `db push` em produção; usar exclusivamente `prisma migrate deploy`.
  - Nunca editar manualmente arquivos de migration já commitados na `develop` ou `main`.
