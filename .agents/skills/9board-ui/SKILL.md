---
name: 9board-ui
description: >-
  Identidade visual do 9Board: paleta de cores dark de alto contraste,
  tipografia, tokens Tailwind e padrões de layout (sidebar estreita, topbar,
  tabelas agrupadas e drawers). Use ao construir ou revisar telas em apps/web.
---

# 9Board UI — Identidade Visual e Padrões de Layout

O 9Board segue um tema **Dark de alto contraste** focado em densidade informacional, legibilidade de pautas e destaque preciso em amarelo 9mm (`#FACC15`).

## 1. Paleta de Cores

| Token                                   | Hex       | Uso                                                               |
| :-------------------------------------- | :-------- | :---------------------------------------------------------------- |
| Fundo Principal (`canvas`)              | `#0E1012` | Background global da aplicação e áreas externas                   |
| Superfície (`surface`)                  | `#16181A` | Cards, sidebar, header, modais, drawers e painéis                 |
| Superfície Elevada (`surface-elevated`) | `#1D2024` | Hover de linhas, inputs focados, cabeçalhos internos              |
| Borda (`border-subtle`)                 | `#26292E` | Divisórias, bordas de cards, tabelas e inputs                     |
| Destaque Primário (`accent`)            | `#FACC15` | Logo `"9"`, botão primário, aba ativa, overlines e barra de grupo |
| Hover do Destaque (`accent-hover`)      | `#EAB308` | Estado hover de botões amarelos                                   |
| Texto Primário                          | `#F3F4F6` | Títulos, nomes de jobs e valores principais                       |
| Texto Secundário                        | `#9CA3AF` | Rótulos, subtítulos e colunas auxiliares                          |
| Texto Terciário / Muted                 | `#6B7280` | Placeholders, metadados e rodapés                                 |

### Cores Semânticas de Status

- **Em andamento / Atenção**: `#FACC15` (dot e texto/borda sutil)
- **Concluído**: `#22C55E` (dot e badge verde)
- **Em pauta / Planejado**: `#3B82F6` (dot e fundo `#3B82F6/15`)
- **Em produção / Crítico / Capacidade excedida**: `#EF4444` (dot e fundo `#EF4444/15`)
- **Aguardando retorno / Pausado**: `#9CA3AF` (dot neutro e fundo `#9CA3AF/10`)

## 2. Tipografia e Hierarquia

- **Fonte principal**: `Inter`, `system-ui`, `sans-serif`.
- **Dados numéricos e códigos**: usar `tabular-nums` (`font-variant-numeric: tabular-nums`) em prazos, horas previstas, cronômetros (`0:21:35`) e códigos de job (`ACC_0005_26J`).
- **Overlines de seção**: `10px–11px`, `uppercase`, `tracking-[0.08em]`, `font-semibold`, cor `#FACC15` (ex.: `CONTROLE CENTRAL`, `DETALHES DO JOB`, `PAUTA COMUNICAÇÃO`).

## 3. Padrões de Layout Base

### Shell Principal

1. **Sidebar Esquerda Estreita (`56px`)**:
   - Fundo `#121417` / `#16181A`, borda direita `1px solid #26292E`.
   - Topo: emblema quadrado arredondado (`32x32px`) em `#FACC15` com `"9"` em `#0E1012` negrito.
   - Ação rápida logo abaixo: botão `"+"` para abrir criação de job.
2. **Topbar (`56px`)**:
   - Borda inferior `1px solid #26292E`, fundo `#16181A`.
   - Esquerda: rótulo de contexto (`Visualização de pauta`) + divisor vertical + título `9Board - Área Central`.
   - Direita: abas de visão (`Float`, `Kanban`, `Dashboard`, `Tabela`) com a ativa preenchida em `#FACC15` e texto `#0E1012`; botão `+ Novo job`; badge de papel do usuário (`ADMIN`, `GESTOR`, `COLABORADOR`); botão/menu de `Configurações` e perfil.
3. **Sub-barra de Filtros e Ações**:
   - Busca rápida, filtros de período, cliente, setor, status e acesso rápido a `Configurações`.

### Padrões de Componentes

- **Tabela Agrupada (`Tabela do gestor`)**: grupos colapsáveis identificados por barra vertical `#FACC15` à esquerda do título em uppercase + contador de jobs; linhas de job expansíveis exibindo sub-linhas de etapas (`↳`).
- **Drawer de Detalhes do Job**: painel lateral direito (`~480px–540px`) com grid de metadados 2x4, etapas em acordeão com status, `Link final`, botão `Salvar etapa` em `#FACC15` e caixa de cronômetro automático com borda âmbar sutil.
- **Telas de Formulário e Login**: cards centralizados em `#16181A` com borda `#26292E`, espaçamento generoso e botões primários em `#FACC15`.
