import { describe, it, expect, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureSchema, resetDb } from '../helpers/app.js';
import { db } from '../../src/db/index.js';
import { jobQueue } from '../../src/db/schema.js';
import {
  clearQueueWorkers,
  enqueueJob,
  getQueueStats,
  listQueueJobs,
  processPendingJobs,
  registerQueueWorker,
  retryFailedJob,
} from '../../src/lib/persistent-queue.js';

describe('PersistentQueue (fila SQLite/LibSQL estilo BullMQ)', () => {
  beforeEach(async () => {
    await ensureSchema();
    await resetDb();
    clearQueueWorkers();
  });

  it('enfileira e processa job com sucesso até COMPLETED', async () => {
    const received: unknown[] = [];
    registerQueueWorker('konica_sync', async (payload) => {
      received.push(payload);
    });

    const { id, deduplicated } = await enqueueJob('konica_sync', { konicaJobId: 42 });
    expect(deduplicated).toBe(false);

    const res = await processPendingJobs();
    expect(res).toEqual({ processed: 1, completed: 1, retried: 0, failed: 0 });
    expect(received).toEqual([{ konicaJobId: 42 }]);

    const row = await db.select().from(jobQueue).where(eq(jobQueue.id, id)).get();
    expect(row?.status).toBe('COMPLETED');
    expect(row?.attempts).toBe(1);
    expect(row?.completedAt).toBeTruthy();
  });

  it('garante idempotência por queueName + idempotencyKey', async () => {
    const first = await enqueueJob('konica_sync', { a: 1 }, { idempotencyKey: 'job-99' });
    const second = await enqueueJob('konica_sync', { a: 2 }, { idempotencyKey: 'job-99' });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.id).toBe(first.id);

    const rows = await listQueueJobs({ queueName: 'konica_sync' });
    expect(rows).toHaveLength(1);
  });

  it('reagenda com backoff em falha e marca FAILED ao esgotar maxAttempts', async () => {
    registerQueueWorker('webhook', async () => {
      throw new Error('Sistema destino offline');
    });

    const { id } = await enqueueJob('webhook', { url: 'http://localhost:9999' }, { maxAttempts: 2 });
    const t0 = Date.now();

    const r1 = await processPendingJobs({ nowMs: t0 });
    expect(r1).toEqual({ processed: 1, completed: 0, retried: 1, failed: 0 });

    const after1 = await db.select().from(jobQueue).where(eq(jobQueue.id, id)).get();
    expect(after1?.status).toBe('PENDING');
    expect(after1?.attempts).toBe(1);
    expect(after1?.lastError).toContain('Sistema destino offline');

    // Antes do backoff vencer, não deve reprocessar
    const rEarly = await processPendingJobs({ nowMs: t0 + 1000 });
    expect(rEarly.processed).toBe(0);

    // Após backoff vencer (10s > 5s), segunda tentativa falha e vai para FAILED
    const r2 = await processPendingJobs({ nowMs: t0 + 10_000 });
    expect(r2).toEqual({ processed: 1, completed: 0, retried: 0, failed: 1 });

    const after2 = await db.select().from(jobQueue).where(eq(jobQueue.id, id)).get();
    expect(after2?.status).toBe('FAILED');
    expect(after2?.attempts).toBe(2);

    // Retry manual restaura para PENDING e processa se worker passar a responder
    registerQueueWorker('webhook', async () => {
      /* sucesso agora */
    });
    expect(await retryFailedJob(id)).toBe(true);

    const r3 = await processPendingJobs({ nowMs: Date.now() + 1000 });
    expect(r3.completed).toBe(1);

    const stats = await getQueueStats();
    expect(stats).toEqual([{ queueName: 'webhook', status: 'COMPLETED', count: 1 }]);
  });

  it('recupera jobs presos em PROCESSING após crash (lockedUntil expirado)', async () => {
    const processedIds: string[] = [];
    registerQueueWorker('recovery', async (_payload, job) => {
      processedIds.push(job.id);
    });

    const { id } = await enqueueJob('recovery', { ok: true });
    const pastIso = new Date(Date.now() - 120_000).toISOString();

    await db
      .update(jobQueue)
      .set({ status: 'PROCESSING', lockedUntil: pastIso })
      .where(eq(jobQueue.id, id));

    const res = await processPendingJobs();
    expect(res.completed).toBe(1);
    expect(processedIds).toEqual([id]);
  });
});
