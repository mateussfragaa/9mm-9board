import {
  BulkJobsBodySchema,
  CreateBoardBodySchema,
  CreateBoardColumnBodySchema,
  CreateBoardGroupBodySchema,
  CreateBoardLabelBodySchema,
  CreateJobBodySchema,
  CreateJobStepBodySchema,
  CreateJobUpdateBodySchema,
  GetBoardQuerySchema,
  MANAGER_ROLES,
  UpdateBoardBodySchema,
  UpdateBoardColumnBodySchema,
  UpdateBoardGroupBodySchema,
  UpdateBoardLabelBodySchema,
  UpdateJobBodySchema,
  UpdateJobColumnValueBodySchema,
  UpdateJobStepBodySchema,
} from '@9board/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../shared/auth/guards.js';
import { parseOrBadRequest } from '../../shared/http/validation.js';
import {
  bulkUpdateJobs,
  createBoard,
  createBoardColumn,
  createBoardGroup,
  createBoardLabel,
  createJob,
  createJobStep,
  createJobUpdate,
  deleteBoard,
  deleteBoardColumn,
  deleteBoardGroup,
  deleteBoardLabel,
  deleteJob,
  deleteJobStep,
  deleteJobUpdate,
  getBoardById,
  listBoards,
  listJobUpdates,
  listMyWorkJobs,
  updateBoard,
  updateBoardColumn,
  updateBoardGroup,
  updateBoardLabel,
  updateJob,
  updateJobColumnValue,
  updateJobStep,
} from './boards.service.js';

const IdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

const BoardIdParamsSchema = z.object({
  boardId: z.string().trim().min(1),
});

const JobIdParamsSchema = z.object({
  jobId: z.string().trim().min(1),
});

const JobColumnParamsSchema = z.object({
  jobId: z.string().trim().min(1),
  columnId: z.string().trim().min(1),
});

export function registerBoardsRoutes(app: FastifyInstance, env: Env): void {
  const authGuard = [requireAuth(env)];
  const managerGuard = [requireAuth(env), requireRole(...MANAGER_ROLES)];

  // --- My Work ---

  app.get('/my-work', { preHandler: authGuard }, async (request, reply) => {
    if (!request.authUser) return;
    const jobs = await listMyWorkJobs(request.authUser.id);
    return reply.send({ jobs });
  });

  // --- Boards ---

  app.get('/boards', { preHandler: authGuard }, async (request, reply) => {
    if (!request.authUser) return;
    const boards = await listBoards(request.authUser);
    return reply.send({ boards });
  });

  app.post('/boards', { preHandler: managerGuard }, async (request, reply) => {
    const body = await parseOrBadRequest(CreateBoardBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const board = await createBoard(body, request.authUser.id);
    return reply.status(201).send({ board });
  });

  app.get('/boards/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const query = await parseOrBadRequest(GetBoardQuerySchema, request.query, reply);
    if (!query || !request.authUser) return;

    const board = await getBoardById(params.id, query, request.authUser);
    return reply.send({ board });
  });

  app.patch('/boards/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateBoardBodySchema, request.body, reply);
    if (!body) return;

    const board = await updateBoard(params.id, body);
    return reply.send({ board });
  });

  app.delete('/boards/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    await deleteBoard(params.id);
    return reply.status(204).send();
  });

  // --- Board Groups ---

  app.post('/boards/:boardId/groups', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(BoardIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateBoardGroupBodySchema, request.body, reply);
    if (!body) return;

    const group = await createBoardGroup(params.boardId, body);
    return reply.status(201).send({ group });
  });

  app.patch('/groups/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateBoardGroupBodySchema, request.body, reply);
    if (!body) return;

    const group = await updateBoardGroup(params.id, body);
    return reply.send({ group });
  });

  app.delete('/groups/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    await deleteBoardGroup(params.id);
    return reply.status(204).send();
  });

  // --- Board Columns ---

  app.post('/boards/:boardId/columns', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(BoardIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateBoardColumnBodySchema, request.body, reply);
    if (!body) return;

    const column = await createBoardColumn(params.boardId, body);
    return reply.status(201).send({ column });
  });

  app.patch('/columns/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateBoardColumnBodySchema, request.body, reply);
    if (!body) return;

    const column = await updateBoardColumn(params.id, body);
    return reply.send({ column });
  });

  app.delete('/columns/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    await deleteBoardColumn(params.id);
    return reply.status(204).send();
  });

  // --- Board Labels ---

  app.post('/boards/:boardId/labels', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(BoardIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateBoardLabelBodySchema, request.body, reply);
    if (!body) return;

    const label = await createBoardLabel(params.boardId, body);
    return reply.status(201).send({ label });
  });

  app.patch('/labels/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateBoardLabelBodySchema, request.body, reply);
    if (!body) return;

    const label = await updateBoardLabel(params.id, body);
    return reply.send({ label });
  });

  app.delete('/labels/:id', { preHandler: managerGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const result = await deleteBoardLabel(params.id);
    return reply.send(result);
  });

  // --- Jobs ---

  app.post('/boards/:boardId/jobs', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(BoardIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateJobBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const job = await createJob(params.boardId, body, request.authUser);
    return reply.status(201).send({ job });
  });

  app.post('/jobs/bulk', { preHandler: authGuard }, async (request, reply) => {
    const body = await parseOrBadRequest(BulkJobsBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const affectedCount = await bulkUpdateJobs(body, request.authUser);
    return reply.send({ affectedCount });
  });

  app.patch('/jobs/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateJobBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const job = await updateJob(params.id, body, request.authUser);
    return reply.send({ job });
  });

  app.put('/jobs/:jobId/columns/:columnId', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(JobColumnParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateJobColumnValueBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const job = await updateJobColumnValue(params.jobId, params.columnId, body, request.authUser);
    return reply.send({ job });
  });

  app.delete('/jobs/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    await deleteJob(params.id, request.authUser);
    return reply.status(204).send();
  });

  // --- Job Steps ---

  app.post('/jobs/:jobId/steps', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(JobIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateJobStepBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const step = await createJobStep(params.jobId, body, request.authUser);
    return reply.status(201).send({ step });
  });

  app.patch('/steps/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(UpdateJobStepBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const step = await updateJobStep(params.id, body, request.authUser);
    return reply.send({ step });
  });

  app.delete('/steps/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    await deleteJobStep(params.id, request.authUser);
    return reply.status(204).send();
  });

  // --- Job Updates ---

  app.get('/jobs/:jobId/updates', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(JobIdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    const updates = await listJobUpdates(params.jobId, request.authUser);
    return reply.send({ updates });
  });

  app.post('/jobs/:jobId/updates', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(JobIdParamsSchema, request.params, reply);
    if (!params) return;

    const body = await parseOrBadRequest(CreateJobUpdateBodySchema, request.body, reply);
    if (!body || !request.authUser) return;

    const update = await createJobUpdate(params.jobId, body, request.authUser);
    return reply.status(201).send({ update });
  });

  app.delete('/updates/:id', { preHandler: authGuard }, async (request, reply) => {
    const params = await parseOrBadRequest(IdParamsSchema, request.params, reply);
    if (!params || !request.authUser) return;

    await deleteJobUpdate(params.id, request.authUser);
    return reply.status(204).send();
  });
}
