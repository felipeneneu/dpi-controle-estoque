import { eq, inArray } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { printJobs } from '../../db/schema.js';
import { newId } from '../../lib/ids.js';
import type { KonicaJob } from './types.js';

/** O PrintManager expõe um jobId numérico monotônico — chave ideal de dedupe. */
function makeJobId(job: KonicaJob): string {
  const raw = job.rawData as { jobId?: unknown } | null;
  const jobId = raw?.jobId;
  if (typeof jobId === 'number' && Number.isFinite(jobId) && jobId > 0) {
    return `konica_${jobId}`;
  }
  if (typeof jobId === 'string' && jobId.trim() !== '') {
    return `konica_${jobId.trim()}`;
  }
  // Fallback: hash de nome + data (mesmo padrão do HP).
  const base = `${job.jobName}::${job.printEndDate}`;
  let hash = 0;
  for (let i = 0; i < base.length; i++) {
    hash = ((hash << 5) - hash + base.charCodeAt(i)) | 0;
  }
  return `konica_${Math.abs(hash).toString(36)}`;
}

export interface NewKonicaJob extends KonicaJob {
  jobId: string;
}

export async function detectNewJobs(parsedJobs: KonicaJob[]): Promise<NewKonicaJob[]> {
  if (parsedJobs.length === 0) return [];

  const withIds = parsedJobs.map((job) => ({
    ...job,
    jobId: makeJobId(job),
  }));
  const candidateIds = [...new Set(withIds.map((j) => j.jobId))];

  const completedSet = new Set<string>();
  for (let i = 0; i < candidateIds.length; i += 500) {
    const chunk = candidateIds.slice(i, i + 500);
    const rows = await db
      .select({ jobId: printJobs.jobId, status: printJobs.status })
      .from(printJobs)
      .where(inArray(printJobs.jobId, chunk))
      .all();
    for (const r of rows) {
      if (r.status !== 'hold' && r.status !== 'printing') {
        completedSet.add(r.jobId);
      }
    }
  }

  return withIds.filter((j) => !completedSet.has(j.jobId));
}

export async function insertKonicaJob(job: NewKonicaJob, machineId: string): Promise<void> {
  const existing = await db.select().from(printJobs).where(eq(printJobs.jobId, job.jobId)).get();
  if (existing) {
    await db
      .update(printJobs)
      .set({
        jobName: job.jobName,
        mediaType: existing.paperProfile || job.mediaLabel || job.paperName,
        osNumber: job.osNumber ?? existing.osNumber,
        colorMode: job.colorMode,
        pages: job.pages,
        sheets: job.sheets,
        copies: job.copies > 0 ? job.copies : (existing.copies ?? 1),
        status: job.status,
        printEndDate: job.printEndDate,
        printMode: job.isDuplex ? 'DUPLEX' : 'SIMPLEX',
        rawDataJson: JSON.stringify(job.rawData),
      })
      .where(eq(printJobs.id, existing.id));
    return;
  }

  await db.insert(printJobs).values({
    id: newId(),
    jobId: job.jobId,
    jobName: job.jobName,
    machineId,
    ripType: 'konica-printmanager',
    mediaType: job.mediaLabel || job.paperName,
    osNumber: job.osNumber,
    colorMode: job.colorMode,
    pages: job.pages,
    sheets: job.sheets,
    copies: job.copies > 0 ? job.copies : 1,
    status: job.status,
    printEndDate: job.printEndDate,
    stockDeducted: false,
    printMode: job.isDuplex ? 'DUPLEX' : 'SIMPLEX',
    rawDataJson: JSON.stringify(job.rawData),
  });
}