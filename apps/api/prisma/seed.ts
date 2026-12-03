import {
  DEFAULT_BOARD_COLUMNS,
  DEFAULT_BOARD_LABELS,
  type DefaultJobPriority,
  type DefaultJobStatus,
} from '@9board/shared';
import { PrismaClient, type BoardType, type StepStatus } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedStep {
  id: string;
  title: string;
  status: StepStatus;
  position: number;
  dueOffsetDays?: number;
}

interface SeedUpdate {
  id: string;
  content: string;
}

interface SeedJob {
  id: string;
  title: string;
  description: string;
  status: DefaultJobStatus;
  priority: DefaultJobPriority;
  estimatedHours: number;
  assigneeCount?: 1 | 2;
  position: number;
  startOffsetDays: number;
  dueOffsetDays: number;
  steps: SeedStep[];
  updates: SeedUpdate[];
}

interface SeedGroup {
  id: string;
  name: string;
  color: string;
  position: number;
  jobs: SeedJob[];
}

interface SeedBoard {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: string;
  type: BoardType;
  position: number;
  groups: SeedGroup[];
}

function offsetDate(days: number): Date {
  const date = new Date();
  date.setHours(18, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

const SEED_BOARDS: SeedBoard[] = [
  {
    id: 'seed_board_operacao_9mm',
    name: 'Operação 9mm — Pautas da Semana',
    description: 'Fluxo central de pautas internas, entregas recorrentes e demandas da equipe.',
    color: '#FACC15',
    icon: 'layout-grid',
    type: 'GENERAL',
    position: 0,
    groups: [
      {
        id: 'seed_group_op_afazer',
        name: 'A Fazer',
        color: '#579BFC',
        position: 0,
        jobs: [
          {
            id: 'seed_job_op_1',
            title: 'Planejar pauta de Reels institucional 9mm',
            description:
              'Definir roteiro curto (30s) mostrando bastidores do estúdio e equipe de criação.',
            status: 'BACKLOG',
            priority: 'MEDIUM',
            estimatedHours: 4,
            assigneeCount: 1,
            position: 0,
            startOffsetDays: 0,
            dueOffsetDays: 3,
            steps: [
              {
                id: 'seed_step_op_1_1',
                title: 'Levantar referências visuais e áudio trending',
                status: 'DONE',
                position: 0,
              },
              {
                id: 'seed_step_op_1_2',
                title: 'Escrever roteiro em 3 blocos',
                status: 'TODO',
                position: 1,
                dueOffsetDays: 2,
              },
            ],
            updates: [
              {
                id: 'seed_update_op_1_1',
                content: 'Referências salvas no Drive. Priorizar gravação na quinta à tarde.',
              },
            ],
          },
          {
            id: 'seed_job_op_2',
            title: 'Atualizar mídia kit comercial 2026',
            description: 'Incluir novos cases de performance e métricas de alcance do Q3.',
            status: 'BACKLOG',
            priority: 'HIGH',
            estimatedHours: 8,
            assigneeCount: 1,
            position: 1,
            startOffsetDays: 1,
            dueOffsetDays: 5,
            steps: [
              {
                id: 'seed_step_op_2_1',
                title: 'Coletar números de ROI com time de mídia',
                status: 'IN_PROGRESS',
                position: 0,
              },
              {
                id: 'seed_step_op_2_2',
                title: 'Diagramar slides finais no Figma',
                status: 'TODO',
                position: 1,
              },
            ],
            updates: [],
          },
        ],
      },
      {
        id: 'seed_group_op_producao',
        name: 'Em Produção',
        color: '#FDAB3D',
        position: 1,
        jobs: [
          {
            id: 'seed_job_op_3',
            title: 'Desdobramento de peças — Lançamento Coleção Verão',
            description: 'Adaptar KV principal para Stories (9:16), Feed (4:5) e Banner Web.',
            status: 'IN_PROGRESS',
            priority: 'URGENT',
            estimatedHours: 16,
            assigneeCount: 2,
            position: 0,
            startOffsetDays: -1,
            dueOffsetDays: 1,
            steps: [
              {
                id: 'seed_step_op_3_1',
                title: 'Exportar formatos de Social (Feed + Stories)',
                status: 'DONE',
                position: 0,
              },
              {
                id: 'seed_step_op_3_2',
                title: 'Ajustar tipografia dos banners de display',
                status: 'IN_PROGRESS',
                position: 1,
                dueOffsetDays: 1,
              },
            ],
            updates: [
              {
                id: 'seed_update_op_3_1',
                content: 'Formatos de Social finalizados; faltam apenas os 3 tamanhos de display.',
              },
            ],
          },
          {
            id: 'seed_job_op_4',
            title: 'Relatório mensal de performance — Conta Âncora',
            description:
              'Consolidar Meta Ads, Google Ads e recomendações de verba para próximo mês.',
            status: 'IN_REVIEW',
            priority: 'HIGH',
            estimatedHours: 12,
            assigneeCount: 2,
            position: 1,
            startOffsetDays: -2,
            dueOffsetDays: 2,
            steps: [
              {
                id: 'seed_step_op_4_1',
                title: 'Extrair dados e montar comparativo MoM',
                status: 'DONE',
                position: 0,
              },
              {
                id: 'seed_step_op_4_2',
                title: 'Revisão executiva antes da call semanal',
                status: 'IN_PROGRESS',
                position: 1,
              },
            ],
            updates: [
              {
                id: 'seed_update_op_4_1',
                content: 'Subido para revisão interna antes de enviar ao cliente.',
              },
            ],
          },
        ],
      },
      {
        id: 'seed_group_op_concluido',
        name: 'Concluído',
        color: '#00C875',
        position: 2,
        jobs: [
          {
            id: 'seed_job_op_5',
            title: 'Setup de UTMs e pixel de conversão — Landing Page B2B',
            description:
              'Configuração de eventos Lead e Purchase via GTM + validação no Tag Assistant.',
            status: 'DONE',
            priority: 'MEDIUM',
            estimatedHours: 4,
            assigneeCount: 1,
            position: 0,
            startOffsetDays: -4,
            dueOffsetDays: -1,
            steps: [
              {
                id: 'seed_step_op_5_1',
                title: 'Publicar container GTM e testar disparo real',
                status: 'DONE',
                position: 0,
              },
            ],
            updates: [
              {
                id: 'seed_update_op_5_1',
                content: 'Eventos validados em produção sem duplicidade.',
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'seed_board_cliente_campanha',
    name: 'Cliente Exemplo — Campanha',
    description: 'Acompanhamento completo da campanha omnichannel Q4 com aprovações do cliente.',
    color: '#6366f1',
    icon: 'megaphone',
    type: 'CLIENT',
    position: 1,
    groups: [
      {
        id: 'seed_group_cli_briefing',
        name: 'Planejamento & Briefing',
        color: '#579BFC',
        position: 0,
        jobs: [
          {
            id: 'seed_job_cli_1',
            title: 'Aprovar linha criativa e conceito-chave da campanha',
            description: 'Apresentação de 2 rotas criativas (racional vs. emocional) com mockups.',
            status: 'WAITING_CLIENT',
            priority: 'HIGH',
            estimatedHours: 6,
            assigneeCount: 1,
            position: 0,
            startOffsetDays: -2,
            dueOffsetDays: 2,
            steps: [
              {
                id: 'seed_step_cli_1_1',
                title: 'Enviar deck de conceito criativo',
                status: 'DONE',
                position: 0,
              },
              {
                id: 'seed_step_cli_1_2',
                title: 'Coletar feedback consolidado do cliente',
                status: 'IN_PROGRESS',
                position: 1,
              },
            ],
            updates: [
              {
                id: 'seed_update_cli_1_1',
                content: 'Deck enviado ontem às 16h; aguardando retorno da diretoria de marketing.',
              },
            ],
          },
        ],
      },
      {
        id: 'seed_group_cli_criacao',
        name: 'Criação & Mídia',
        color: '#FDAB3D',
        position: 1,
        jobs: [
          {
            id: 'seed_job_cli_2',
            title: 'Produzir roteiro e motion dos 3 criativos de performance',
            description: 'Vídeos curtos (15s) focados em gancho de dor nos primeiros 3 segundos.',
            status: 'IN_PROGRESS',
            priority: 'URGENT',
            estimatedHours: 16,
            assigneeCount: 2,
            position: 0,
            startOffsetDays: -1,
            dueOffsetDays: 3,
            steps: [
              {
                id: 'seed_step_cli_2_1',
                title: 'Copywriting dos 3 ganchos + CTA',
                status: 'DONE',
                position: 0,
              },
              {
                id: 'seed_step_cli_2_2',
                title: 'Animação e trilha sonora no After Effects',
                status: 'IN_PROGRESS',
                position: 1,
              },
            ],
            updates: [],
          },
          {
            id: 'seed_job_cli_3',
            title: 'Revisar LP de captura e integração com CRM',
            description: 'Aguardando credenciais finais do webhook para publicar formulário.',
            status: 'BLOCKED',
            priority: 'HIGH',
            estimatedHours: 8,
            assigneeCount: 1,
            position: 1,
            startOffsetDays: 0,
            dueOffsetDays: 4,
            steps: [
              {
                id: 'seed_step_cli_3_1',
                title: 'Receber token de API do CRM do cliente',
                status: 'TODO',
                position: 0,
              },
            ],
            updates: [
              {
                id: 'seed_update_cli_3_1',
                content: 'Travado aguardando chave de integração do time de TI do cliente.',
              },
            ],
          },
        ],
      },
      {
        id: 'seed_group_cli_aprovacao',
        name: 'Aprovação & Go-Live',
        color: '#00C875',
        position: 2,
        jobs: [],
      },
    ],
  },
];

async function main(): Promise<void> {
  const users = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true, email: true, name: true },
    take: 5,
  });

  const firstUser =
    users[0] ??
    (await prisma.user.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true, name: true },
    }));

  if (!firstUser) {
    console.warn(
      '[seed] Nenhum usuário encontrado na tabela "users". Faça login uma vez ou cadastre um usuário antes de rodar o seed.',
    );
    return;
  }

  const secondUser = users[1] ?? null;

  const firstSector = await prisma.group.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });

  console.log(`[seed] Vinculando boards ao usuário: ${firstUser.name} (${firstUser.email})`);

  for (const boardData of SEED_BOARDS) {
    await prisma.board.upsert({
      where: { id: boardData.id },
      create: {
        id: boardData.id,
        name: boardData.name,
        description: boardData.description,
        color: boardData.color,
        icon: boardData.icon,
        type: boardData.type,
        position: boardData.position,
        createdById: firstUser.id,
      },
      update: {
        name: boardData.name,
        description: boardData.description,
        color: boardData.color,
        icon: boardData.icon,
        type: boardData.type,
        position: boardData.position,
      },
    });

    for (const groupData of boardData.groups) {
      await prisma.boardGroup.upsert({
        where: { id: groupData.id },
        create: {
          id: groupData.id,
          boardId: boardData.id,
          name: groupData.name,
          color: groupData.color,
          position: groupData.position,
        },
        update: {
          name: groupData.name,
          color: groupData.color,
          position: groupData.position,
        },
      });

      for (const jobData of groupData.jobs) {
        const desiredAssigneeIds =
          jobData.assigneeCount === 2 && secondUser
            ? [firstUser.id, secondUser.id]
            : [firstUser.id];

        await prisma.job.upsert({
          where: { id: jobData.id },
          create: {
            id: jobData.id,
            boardId: boardData.id,
            groupId: groupData.id,
            title: jobData.title,
            description: jobData.description,
            status: jobData.status,
            priority: jobData.priority,
            estimatedHours: jobData.estimatedHours,
            sectorId: firstSector?.id ?? null,
            startDate: offsetDate(jobData.startOffsetDays),
            dueDate: offsetDate(jobData.dueOffsetDays),
            position: jobData.position,
            createdById: firstUser.id,
            assignees: {
              create: desiredAssigneeIds.map((userId) => ({ userId })),
            },
          },
          update: {
            boardId: boardData.id,
            groupId: groupData.id,
            title: jobData.title,
            description: jobData.description,
            status: jobData.status,
            priority: jobData.priority,
            estimatedHours: jobData.estimatedHours,
            position: jobData.position,
          },
        });

        const existingAssigneesCount = await prisma.jobAssignee.count({
          where: { jobId: jobData.id },
        });
        if (existingAssigneesCount === 0 || (jobData.assigneeCount === 2 && secondUser)) {
          await prisma.jobAssignee.createMany({
            data: desiredAssigneeIds.map((userId) => ({
              jobId: jobData.id,
              userId,
            })),
            skipDuplicates: true,
          });
        }

        for (const stepData of jobData.steps) {
          await prisma.jobStep.upsert({
            where: { id: stepData.id },
            create: {
              id: stepData.id,
              jobId: jobData.id,
              title: stepData.title,
              status: stepData.status,
              assigneeId: firstUser.id,
              dueDate:
                stepData.dueOffsetDays !== undefined ? offsetDate(stepData.dueOffsetDays) : null,
              position: stepData.position,
            },
            update: {
              title: stepData.title,
              status: stepData.status,
              position: stepData.position,
            },
          });
        }

        for (const updateData of jobData.updates) {
          await prisma.jobUpdate.upsert({
            where: { id: updateData.id },
            create: {
              id: updateData.id,
              jobId: jobData.id,
              authorId: firstUser.id,
              content: updateData.content,
            },
            update: {
              content: updateData.content,
            },
          });
        }
      }
    }
  }

  // Ensure all boards (seeded or pre-existing) have default columns and labels
  const allBoards = await prisma.board.findMany({
    select: {
      id: true,
      columns: { select: { id: true } },
      labels: { select: { kind: true } },
    },
  });

  for (const board of allBoards) {
    if (board.columns.length === 0) {
      await prisma.boardColumn.createMany({
        data: DEFAULT_BOARD_COLUMNS.map((column) => ({
          boardId: board.id,
          name: column.name,
          type: column.type,
          position: column.position,
        })),
      });
    }

    const hasStatusLabels = board.labels.some((label) => label.kind === 'STATUS');
    const hasPriorityLabels = board.labels.some((label) => label.kind === 'PRIORITY');

    const missingLabels = DEFAULT_BOARD_LABELS.filter(
      (label) =>
        (label.kind === 'STATUS' && !hasStatusLabels) ||
        (label.kind === 'PRIORITY' && !hasPriorityLabels),
    );

    if (missingLabels.length > 0) {
      await prisma.boardLabel.createMany({
        data: missingLabels.map((label) => ({
          boardId: board.id,
          kind: label.kind,
          key: label.key,
          label: label.label,
          color: label.color,
          position: label.position,
          isDone: label.isDone,
        })),
        skipDuplicates: true,
      });
    }
  }

  console.log(
    '[seed] Boards, grupos, colunas, etiquetas, jobs, subetapas e updates populados com sucesso.',
  );
}

main()
  .catch((error: unknown) => {
    console.error('[seed] Erro ao executar seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
