import type { FastifyInstance } from 'fastify';
import { authenticate, authorize } from '../middleware/auth.js';
import {
  getQueueStats,
  listQueueJobs,
  retryFailedJob,
  type JobQueueStatus,
} from '../lib/persistent-queue.js';

export async function queueRoutes(app: FastifyInstance) {
  app.get('/api/queues/stats', {
    schema: {
      tags: ['Sistema'],
      summary: 'Estatísticas das filas persistentes do backend',
      response: {
        200: {
          type: 'object',
          properties: {
            stats: { type: 'array', items: { type: 'object', additionalProperties: true } },
          },
        },
      },
    },
    preHandler: [authenticate],
  }, async () => {
    const stats = await getQueueStats();
    return { stats };
  });

  app.get('/api/queues/jobs', {
    schema: {
      tags: ['Sistema'],
      summary: 'Listar jobs na fila persistente',
      querystring: {
        type: 'object',
        properties: {
          queueName: { type: 'string' },
          status: { type: 'string', enum: ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'] },
          limit: { type: 'integer', minimum: 1, maximum: 200 },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            jobs: { type: 'array', items: { type: 'object', additionalProperties: true } },
          },
        },
      },
    },
    preHandler: [authenticate],
  }, async (request) => {
    const q = request.query as {
      queueName?: string;
      status?: JobQueueStatus;
      limit?: number;
    };
    const jobs = await listQueueJobs({
      queueName: q.queueName,
      status: q.status,
      limit: q.limit,
    });
    return { jobs };
  });

  app.post('/api/queues/jobs/:id/retry', {
    schema: {
      tags: ['Sistema'],
      summary: 'Reprocessar job com falha na fila persistente',
      params: {
        type: 'object',
        required: ['id'],
        properties: { id: { type: 'string' } },
      },
      response: {
        200: { type: 'object', properties: { success: { type: 'boolean' } } },
        404: { type: 'object', properties: { error: { type: 'string' } } },
      },
    },
    preHandler: [authenticate, authorize(['DEV_MASTER', 'ADMIN'])],
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const ok = await retryFailedJob(id);
    if (!ok) {
      return reply.code(404).send({ error: 'Job não encontrado na fila.' });
    }
    return { success: true };
  });
}
