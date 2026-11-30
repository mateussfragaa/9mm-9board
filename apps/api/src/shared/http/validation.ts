import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ZodType, ZodTypeDef } from 'zod';

export interface RequestContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export function getRequestContext(request: FastifyRequest): RequestContext {
  const userAgentHeader = request.headers['user-agent'];
  return {
    ipAddress: request.ip || null,
    userAgent: typeof userAgentHeader === 'string' ? userAgentHeader : null,
  };
}

export async function parseOrBadRequest<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  input: unknown,
  reply: FastifyReply,
): Promise<T | null> {
  const result = schema.safeParse(input);

  if (!result.success) {
    const firstIssue = result.error.issues[0];
    await reply.status(400).send({
      error: 'VALIDATION_ERROR',
      message: firstIssue?.message ?? 'Dados inválidos.',
      details: result.error.flatten(),
    });
    return null;
  }

  return result.data;
}
