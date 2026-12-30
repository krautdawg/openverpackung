import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireActor } from '../../auth/session.ts';
import { Problem } from '../../http/problem.ts';
import { requirePermission, requirePerson, type Module } from '../../policy.ts';

export const NOT_BUILT = 'Diese Funktion ist noch nicht gebaut.';

export function notBuilt(module: Module, need: 'read' | 'write', person = false) {
  return async (req: FastifyRequest) => {
    const actor = requireActor(req);
    requirePermission(actor, module, need);
    if (person) requirePerson(actor);
    throw new Problem(501, 'not-built', NOT_BUILT);
  };
}

const pending = z.object({}).passthrough();

export function stubSchema(tags: string[], summary: string, write = false, params = false) {
  return {
    tags,
    summary,
    ...(params ? { params: z.object({ id: z.uuid() }) } : {}),
    ...(write ? { body: pending.optional() } : {}),
    response: { 200: pending },
  };
}
