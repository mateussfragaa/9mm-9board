---
name: pre-commit-check
description: >-
  Checklist obrigatório de qualidade (ESLint, Prettier, TypeScript strict e
  build) antes de realizar commits no monorepo 9Board. Execute sempre antes de
  git commit.
---

# Pre-Commit Check — 9Board

Nenhum commit deve ser criado no repositório sem passar integralmente por esta sequência de validação na raiz do monorepo.

## 1. Sequência Obrigatória de Comandos

1. **Prisma Client (quando houver mudanças em `schema.prisma`)**:
   ```bash
   pnpm db:generate
   ```
2. **Lint (ESLint em todos os workspaces)**:
   ```bash
   pnpm lint
   ```
3. **Formatação (Prettier check)**:
   ```bash
   pnpm format:check
   ```
4. **Typecheck Strict (`tsc --noEmit` em `shared`, `api` e `web`)**:
   ```bash
   pnpm typecheck
   ```
5. **Build completo do monorepo**:
   ```bash
   pnpm build
   ```

## 2. Inspeção de Diff e Segurança

Antes de executar `git commit`:

- Rode `git status` para verificar se não há arquivos temporários ou não rastreados indevidos.
- Garanta que `.env`, `.env.local`, chaves privadas e artefatos de build (`dist/`, `node_modules/`) não estejam staged.
- Confirme que a mensagem de commit segue o padrão Conventional Commits (skill `git-workflow`).

## 3. Critério de Aprovação

O checklist só é considerado aprovado quando **todos** os comandos acima terminam com código de saída `0` após a última edição de código.
