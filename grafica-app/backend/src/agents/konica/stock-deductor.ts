import { eq, and, count } from 'drizzle-orm';
import { db, runInTransaction } from '../../db/index.js';
import { stockItems, stockTransactions, printJobs, users, machineItems } from '../../db/schema.js';
import type { StockItem } from '../../db/schema.js';
import { newId } from '../../lib/ids.js';
import type { NewKonicaJob } from './job-detector.js';
import { incrementPagesPrinted } from './telemetry-store.js';

const SYSTEM_ACTOR_ID = 'konica-agent-system';

// userId nas transações/notificações aponta p/ users.id (FK ativo no Turso).
// Garante o usuário "operador do agente" na primeira execução.
let ensureUserPromise: Promise<string> | null = null;
async function ensureSystemUser(): Promise<string> {
  if (!ensureUserPromise) {
    ensureUserPromise = (async () => {
      const existing = await db.select().from(users).where(eq(users.id, SYSTEM_ACTOR_ID)).get();
      if (!existing) {
        await db.insert(users).values({
          id: SYSTEM_ACTOR_ID,
          name: 'Konica Agent',
          email: 'konica-agent@grafica.local',
          // Hash inválido de propósito: conta de sistema, sem login.
          passwordHash: '__system__',
          role: 'OPERATOR',
        });
      }
      return SYSTEM_ACTOR_ID;
    })();
  }
  return ensureUserPromise;
}

const CONVERSION_FACTOR_BY_UNIT = {
  fls: 1,
  rms: 500,
  'pk': 50,
  'bl': 2500,
} as const;

function computeStatus(current: number, min: number): 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' {
  if (current <= 0) return 'OUT_OF_STOCK';
  if (current <= min) return 'LOW_STOCK';
  return 'AVAILABLE';
}

/** Normaliza acentos + separadores p/ comparação: "Couché A4 90g" / "Coucher 90g" → "couche...". */
export function normalizeMediaName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/coucher/g, 'couche')
    .replace(/[\s\-_,./()ºª]+/g, '');
}

/** Prioriza tamanhos específicos citados no job; 33x48 é o padrão dos papéis da AccurioPrint. */
function sizeScore(name: string): number {
  if (name.includes('a4')) return 3;
  if (name.includes('a3')) return 2;
  if (name.includes('13x19') || name.includes('33x48')) return 1;
  return 0;
}

/**
 * Busca o item de papel da máquina pelo papel derivado do job ("couche a4").
 * O paperName é dividido em tokens (classe + tamanho) e o item precisa conter
 * todos — independe da ordem ("Couché A4 250g" casa com token 'couche' e 'a4').
 * Se o nome do job informa a gramatura (ex.: 250g), prefere o item com esse valor.
 */
export function findPaperItem(
  items: StockItem[],
  paperName: string,
  gram: number | null,
): StockItem | null {
  if (!paperName) return null;

  const tokens = paperName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/coucher/g, 'couche')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const candidates = items.filter((item) => {
    const name = normalizeMediaName(item.name);
    return name && tokens.every((t) => name.includes(t));
  });
  if (candidates.length === 0) return null;

  const byGram = gram
    ? candidates.filter((item) => normalizeMediaName(item.name).includes(String(gram)))
    : [];
  const pool = byGram.length > 0 ? byGram : candidates;

  pool.sort((a, b) => {
    const s = sizeScore(normalizeMediaName(b.name)) - sizeScore(normalizeMediaName(a.name));
    if (s !== 0) return s;
    return b.name.length - a.name.length;
  });
  return pool[0]!;
}

import { dispatchStockAlert } from '../../lib/notification-resend.js';

async function notifyStock(
  item: StockItem,
  newQty: number,
  status: 'LOW_STOCK' | 'OUT_OF_STOCK',
  actorId: string,
  io: { to: (room: string) => { emit: (event: string, data: unknown) => void } },
): Promise<void> {
  await dispatchStockAlert({ item, newQty, status, actorId, io });
}

export async function deductStockForJob(
  job: NewKonicaJob,
  io: { to: (room: string) => { emit: (event: string, data: unknown) => void } },
  machineId?: string,
): Promise<void> {
  const actorId = await ensureSystemUser();
  let stockDeducted = false;
  let deductedAt: string | null = null;
  let deductedItemId: string | null = null;
  let alertPayload: { item: StockItem; newQty: number; status: 'LOW_STOCK' | 'OUT_OF_STOCK' } | null = null;
  let emitDeductedPayload: { itemName: string; quantity: number; unit: string; jobName: string } | null = null;

  if (job.paperName && job.sheets > 0) {
    await runInTransaction(async (tx) => {
      // Idempotência: se este jobId já gerou saída via konica_agent, não debita novamente.
      const existingTx = await tx
        .select({ id: stockTransactions.id })
        .from(stockTransactions)
        .where(and(eq(stockTransactions.source, 'konica_agent'), eq(stockTransactions.sourceRef, job.jobId)))
        .get();

      if (existingTx) {
        stockDeducted = true;
        return;
      }

      const rows = await tx.select().from(stockItems).where(eq(stockItems.category, 'PAPER_MEDIA')).all();
      const item = findPaperItem(rows, job.paperName, job.gram);

      if (item) {
        // Checar se o SKU está associado a alguma impressora no catálogo quando há vínculos cadastrados
        const anyMachineItems = await tx.select({ count: count() }).from(machineItems).get();
        let isLinked = true;
        if ((anyMachineItems?.count ?? 0) > 0) {
          const itemLinks = await tx.select().from(machineItems).where(eq(machineItems.stockItemId, item.id)).all();
          if (itemLinks.length === 0) {
            isLinked = false;
          } else if (machineId && !itemLinks.some((l) => l.machineId === machineId)) {
            isLinked = false;
          }
        }

        if (!isLinked) {
          console.warn(
            `[Konica Agent] Papel "${item.name}" não está vinculado à impressora no catálogo de máquinas; débito automático suspenso (job "${job.jobName}").`,
          );
          await tx.update(printJobs).set({ materialStatus: 'PENDING_BIND' }).where(eq(printJobs.jobId, job.jobId));
        } else {
          const sheetsUsed = Math.floor(job.sheets); // folhas inteiras (job.sheets já é inteiro)
          // O papel da AccurioPrint é cotado em folhas (fls) → débito = páginas impressas.
          // Para outras unidades (rms), converte e arredonda SEM casas decimais.
          const factor = CONVERSION_FACTOR_BY_UNIT[item.unit as keyof typeof CONVERSION_FACTOR_BY_UNIT] ?? 1;
          const debitQty = factor > 1 ? Math.floor(sheetsUsed / factor) : sheetsUsed;

          // Permite saldo negativo na baixa automática de produção para manter conciliação (Entradas - Saídas = Saldo).
          const newQty = item.currentQuantity - debitQty;
          const status = computeStatus(newQty, item.minQuantity);

          await tx.update(stockItems).set({ currentQuantity: newQty, status }).where(eq(stockItems.id, item.id));

          const gramNote = job.gram ? `, gramatura ${job.gram}g` : '';
          await tx.insert(stockTransactions).values({
            id: newId(),
            itemId: item.id,
            type: 'OUT',
            quantity: debitQty,
            reason: `Konica Agent: job ${job.jobName} (${job.paperName}${gramNote}) — ${sheetsUsed} folhas`,
            source: 'konica_agent',
            sourceRef: job.jobId,
            userId: actorId,
            userName: 'Konica Agent',
          });

          stockDeducted = true;
          deductedAt = new Date().toISOString();
          deductedItemId = item.id;

          emitDeductedPayload = {
            itemName: item.name,
            quantity: debitQty,
            unit: item.unit,
            jobName: job.jobName,
          };

          if (status === 'LOW_STOCK' || status === 'OUT_OF_STOCK') {
            alertPayload = { item, newQty, status };
          }
        }
      } else {
        console.warn(
          `[Konica Agent] Papel "${job.paperName}"${job.gram ? ` (${job.gram}g)` : ''} ` +
            `não encontrado no estoque; nenhum débito realizado (job "${job.jobName}").`,
        );
        await tx.update(printJobs).set({ materialStatus: 'PENDING_BIND' }).where(eq(printJobs.jobId, job.jobId));
      }
    });
  }

  if (emitDeductedPayload) {
    io.to('estoque').emit('stock:deducted', emitDeductedPayload);
  }
  if (alertPayload) {
    const { item, newQty, status } = alertPayload as { item: StockItem; newQty: number; status: 'LOW_STOCK' | 'OUT_OF_STOCK' };
    await notifyStock(item, newQty, status, actorId, io);
  }

  // Toner do C3070 nao e exposto por job no PrintManager (descoberta T1).
  // O nivel e monitorado via telemetria (%) e alertado pelo Brain (checkLowInkCartridges).
  // Nao ha debito automatico de toner por job (BR-013 / BR-054).
  if (job.paperName) {
    console.log('[Konica Agent] Toner monitorado por telemetria — sem debito automatico por job.');
  }

  // Incrementa contador de páginas para estimativa de toner (historico)
  if (job.pages && job.pages > 0) {
    await incrementPagesPrinted(job.pages);
  }

  const jobRow = await db.select().from(printJobs).where(eq(printJobs.jobId, job.jobId)).get();
  if (jobRow) {
    await db.update(printJobs).set({
      stockDeducted: stockDeducted || jobRow.stockDeducted,
      deductedAt: deductedAt ?? jobRow.deductedAt,
      stockItemId: deductedItemId ?? jobRow.stockItemId,
      materialStatus: stockDeducted ? 'DEDUCTED' : (jobRow.materialStatus ?? 'PENDING_BIND'),
    }).where(eq(printJobs.id, jobRow.id));
  }

  io.to('estoque').emit('printer:job_completed', {
    jobName: job.jobName,
    paperName: job.paperName,
    pages: job.pages,
    sheets: job.sheets,
    printEndDate: job.printEndDate,
  });
}