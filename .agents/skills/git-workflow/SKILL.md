---
name: git-workflow
description: >-
  Regras de fluxo Git do 9Board: estrutura de branches (main, develop,
  feature/<modulo>-<desc>), Conventional Commits e checklist de revisão antes
  de push. Use sempre ao criar branches, commitar ou preparar PRs.
---

# Git Workflow — 9Board

Este guia define as regras obrigatórias de versionamento para o repositório `9mm-9board`.

## 1. Estrutura de Branches

- `main`: branch estável de produção/releases. Protegida contra commits diretos após o Sprint 0.
- `develop`: branch principal de integração contínua entre módulos.
- `feature/<modulo>-<descricao>`: branches de desenvolvimento criadas sempre a partir de `develop`.
  - Exemplos: `feature/auth-slack-oauth`, `feature/admin-users-crud`, `feature/board-job-drawer`.
- `fix/<modulo>-<descricao>`: correções de bugs criadas a partir de `develop` (ou hotfix a partir de `main` quando crítico).
- `chore/<descricao>`: ajustes de infraestrutura, dependências, CI ou documentação.

### Fluxo padrão de trabalho

1. Atualize `develop` antes de iniciar uma nova tarefa.
2. Crie `feature/<modulo>-<desc>` a partir de `develop`.
3. Faça commits atômicos seguindo Conventional Commits.
4. Execute a skill `pre-commit-check` antes de cada commit.
5. Abra Pull Request de `feature/...` para `develop` (o CI executa ESLint, Prettier, `tsc --noEmit` e build).
6. Promova `develop` para `main` via Pull Request ao fechar marcos de módulo.

## 2. Conventional Commits

Formato obrigatório:

```text
<tipo>(<escopo>): <descrição curta no imperativo>
```

### Tipos permitidos

- `feat`: nova funcionalidade ou módulo
- `fix`: correção de bug
- `chore`: configuração, dependências, manutenção sem alteração de regra de negócio
- `docs`: documentação (`README.md`, `docs/`, skills)
- `refactor`: refatoração sem mudança de comportamento externo
- `style`: formatação ou ajustes puramente visuais/CSS
- `test`: criação ou ajuste de testes
- `ci`: pipelines do GitHub Actions e Docker
- `build`: scripts de build, Vite, TypeScript ou pnpm

### Escopos recomendados

`repo`, `api`, `web`, `shared`, `prisma`, `docker`, `ci`, `auth`, `admin`, `board`, `slack`, `skills`.

### Exemplos

- `chore(repo): initialize 9board monorepo and sprint 0 base`
- `feat(auth): implement slack oauth callback with 9mm domain lock`
- `feat(admin): add audit log listing endpoint`
- `fix(web): align sidebar toggle spacing in dark theme`

## 3. Revisão Obrigatória Antes de Push

Antes de executar `git push`:

1. Rode `git status` e `git diff` para confirmar que apenas os arquivos planejados foram alterados.
2. Verifique se nenhum arquivo `.env`, token, chave privada ou dump local foi incluído.
3. Confirme que `pnpm lint`, `pnpm format:check`, `pnpm typecheck` e `pnpm build` passaram após a última edição.
4. Nunca use `git push --force` em `main` ou `develop`.
