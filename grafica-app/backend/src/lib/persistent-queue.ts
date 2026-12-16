import { and, asc, desc, eq, inArray, lt, lte, sql } from 'drizzle-orm';
import { db, runInTransaction } from '../db/index.js';
import { jobQueue, type JobQueueRow } from '../db/schema.js';
import { newId } from './ids.js';

export type JobQueueStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface EnqueueOptions {
  idempotencyKey?: string;
  maxAttempts?: number;
  delayMs?: number;
}

export type QueueWorkerHandler<T = unknown> = (payload: T, job: JobQueueRow) => Promise<void>;

const workers = new Map<string, QueueWorkerHandler<unknown>>();

const LOCK_TTL_MS = 60_000;
const MAX_BACKOFF_MS = 15 * 60 * 1000;

export function computeBackoffMs(attempts: number): number {
  const exp = Math.max(0, attempts - 1);
  return Math.min(5000 * Math.pow(2, exp), MAX_BACKOFF_MS);
}

/**
 * Registra o processador de uma fila persistente.
 */
export function registerQueueWorker<T = unknown>(
  queueName: string,
  handler: QueueWorkerHandler<T>,
): void {
  workers.set(queueName, handler as QueueWorkerHandler<unknown>);
}

/**
 * Remove workers registrados (útil para isolamento em testes).
 */
export function clearQueueWorkers(): void {
  workers.clear();
}

/**
 * Enfileira um job persistente no SQLite/LibSQL (estilo BullMQ, sem Redis externo).
 * Se `idempotencyKey` já existir para a mesma fila, não duplica o job.
 */
export async function enqueueJob<T>(
  queueName: string,
  payload: T,
  opts: EnqueueOptions = {},
): Promise<{ id: string; deduplicated: boolean }> {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const nextRunAt = new Date(nowMs + Math.max(0, opts.delayMs ?? 0)).toISOString();
  const maxAttempts = Math.max(1, Math.floor(opts.maxAttempts ?? 8));
  const idempotencyKey = opts.idempotencyKey?.trim() || null;

  return await runInTransaction(async (tx) => {
    if (idempotencyKey) {
      const existing = await tx
        .select({ id: jobQueue.id })
        .from(jobQueue)
        .where(
          and(
            eq(jobQueue.queueName, queueName),
            eq(jobQueue.idempotencyKey, idempotencyKey),
          ),
        )
        .get();
      if (existing) {
        return { id: existing.id, deduplicated: true };
      }
    }

    const id = newId();
    await tx.insert(jobQueue).values({
      id,
      queueName,
      idempotencyKey,
      payloadJson: JSON.stringify(payload),
      status: 'PENDING',
      attempts: 0,
      maxAttempts,
      nextRunAt,
      lockedUntil: null,
      lastError: null,
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    return { id, deduplicated: false };
  });
}

/**
 * Processa um lote de jobs pendentes cujos `nextRunAt` já venceram.
 * Também recupera locks expirados de jobs que ficaram em `PROCESSING` após crash.
 */
export async function processPendingJobs(opts: {
  queueName?: string;
  batchSize?: number;
  nowMs?: number;
} = {}): Promise<{ processed: number; completed: number; retried: number; failed: number }> {
  const nowMs = opts.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const batchSize = Math.max(1, Math.min(100, opts.batchSize ?? 10));

  const registeredQueues = opts.queueName
    ? [opts.queueName]
    : [...workers.keys()];

  if (registeredQueues.length === 0) {
    return { processed: 0, completed: 0, retried: 0, failed: 0 };
  }

  // 1. Recupera locks expirados (crash recovery) usando índice (status, locked_until)
  await db
    .update(jobQueue)
    .set({
      status: 'PENDING',
      lockedUntil: null,
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(jobQueue.status, 'PROCESSING'),
        lt(jobQueue.lockedUntil, nowIso),
      ),
    );

  // 2. Busca jobs elegíveis
  const dueJobs = await db
    .select()
    .from(jobQueue)
    .where(
      and(
        eq(jobQueue.status, 'PENDING'),
        inArray(jobQueue.queueName, registeredQueues),
        lte(jobQueue.nextRunAt, nowIso),
      ),
    )
    .orderBy(asc(jobQueue.nextRunAt), asc(jobQueue.createdAt))
    .limit(batchSize)
    .all();

  let processed = 0;
  let completed = 0;
  let retried = 0;
  let failed = 0;

  for (const candidate of dueJobs) {
    const handler = workers.get(candidate.queueName);
    if (!handler) continue;

    // Claim atômico para evitar concorrência dupla
    const claimed = await runInTransaction(async (tx) => {
      const fresh = await tx
        .select()
        .from(jobQueue)
        .where(and(eq(jobQueue.id, candidate.id), eq(jobQueue.status, 'PENDING')))
        .get();
      if (!fresh) return null;

      const nextAttempts = fresh.attempts + 1;
      const lockedUntil = new Date(nowMs + LOCK_TTL_MS).toISOString();
      await tx
        .update(jobQueue)
        .set({
          status: 'PROCESSING',
          attempts: nextAttempts,
          lockedUntil,
          updatedAt: nowIso,
        })
        .where(eq(jobQueue.id, fresh.id));

      return { ...fresh, attempts: nextAttempts, lockedUntil };
    });

    if (!claimed) continue;
    processed += 1;

    try {
      const payload = JSON.parse(claimed.payloadJson) as unknown;
      await handler(payload, claimed);
      const doneIso = new Date().toISOString();
      await db
        .update(jobQueue)
        .set({
          status: 'COMPLETED',
          completedAt: doneIso,
          lockedUntil: null,
          lastError: null,
          updatedAt: doneIso,
        })
        .where(eq(jobQueue.id, claimed.id));
      completed += 1;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const errIso = new Date().toISOString();
      const exhausted = claimed.attempts >= claimed.maxAttempts;

      if (exhausted) {
        await db
          .update(jobQueue)
          .set({
            status: 'FAILED',
            lockedUntil: null,
            lastError: errMsg,
            updatedAt: errIso,
          })
          .where(eq(jobQueue.id, claimed.id));
        failed += 1;
      } else {
        const nextRun = new Date(nowMs + computeBackoffMs(claimed.attempts)).toISOString();
        await db
          .update(jobQueue)
          .set({
            status: 'PENDING',
            nextRunAt: nextRun,
            lockedUntil: null,
            lastError: errMsg,
            updatedAt: errIso,
          })
          .where(eq(jobQueue.id, claimed.id));
        retried += 1;
      }
    }
  }

  return { processed, completed, retried, failed };
}

/**
 * Inicia o loop periódico da fila persistente no processo do backend.
 * Retorna função de parada limpa para shutdown.
 */
export function startQueueWorkerLoop(intervalMs = 30_000): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    processPendingJobs()
      .catch((err) => {
        console.error('[PersistentQueue] Erro ao processar fila:', err);
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);

  // Evita manter o event loop preso se o processo estiver encerrando
  timer.unref?.();

  return () => {
    clearInterval(timer);
  };
}

export async function getQueueStats(): Promise<
  Array<{ queueName: string; status: string; count: number }>
> {
  const rows = await db
    .select({
      queueName: jobQueue.queueName,
      status: jobQueue.status,
      count: sql<number>`COUNT(*)`,
    })
    .from(jobQueue)
    .groupBy(jobQueue.queueName, jobQueue.status)
    .all();

  return rows.map((r) => ({
    queueName: r.queueName,
    status: r.status,
    count: Number(r.count ?? 0),
  }));
}

export async function listQueueJobs(opts: {
  queueName?: string;
  status?: JobQueueStatus;
  limit?: number;
} = {}): Promise<JobQueueRow[]> {
  const limit = Math.max(1, Math.min(200, opts.limit ?? 50));
  return await db
    .select()
    .from(jobQueue)
    .where(
      and(
        opts.queueName ? eq(jobQueue.queueName, opts.queueName) : undefined,
        opts.status ? eq(jobQueue.status, opts.status) : undefined,
      ),
    )
    .orderBy(desc(jobQueue.createdAt))
    .limit(limit)
    .all();
}

export async function retryFailedJob(id: string): Promise<boolean> {
  const existing = await db.select().from(jobQueue).where(eq(jobQueue.id, id)).get();
  if (!existing) return false;

  const nowIso = new Date().toISOString();
  await db
    .update(jobQueue)
    .set({
      status: 'PENDING',
      attempts: 0,
      nextRunAt: nowIso,
      lockedUntil: null,
      lastError: null,
      updatedAt: nowIso,
    })
    .where(eq(jobQueue.id, id));

  return true;
}
