import { copyFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Client } from '@libsql/client';
import { client as defaultClient, isLocalFileDb } from '../db/index.js';

export const DEFAULT_SQLITE_BACKUP_DIR =
  'J:\\DPI Inteligência Gráfica\\Gráfica Rápida\\Arquivos para Impressão\\Konica C6000\\Backups-GraficaOS';

const BACKUP_PREFIX = 'graficaos-';
const BACKUP_EXT = '.db';

export interface SqliteBackupResult {
  skipped: boolean;
  reason?: string;
  filePath?: string;
  pruned?: number;
}

function formatDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Gera um snapshot consistente do SQLite local via `VACUUM INTO` em pasta
 * temporária e copia para o diretório de destino (ex.: J:\), mantendo apenas
 * os `retentionCount` backups mais recentes.
 */
export async function runSqliteBackup(opts: {
  targetDir?: string;
  dbClient?: Client;
  isLocal?: boolean;
  retentionCount?: number;
  now?: Date;
} = {}): Promise<SqliteBackupResult> {
  const isLocal = opts.isLocal ?? isLocalFileDb;
  if (!isLocal) {
    return { skipped: true, reason: 'Banco atual não é SQLite local (file:).' };
  }

  const targetDir = (opts.targetDir ?? process.env.SQLITE_BACKUP_DIR ?? DEFAULT_SQLITE_BACKUP_DIR).trim();
  if (!targetDir) {
    return { skipped: true, reason: 'Diretório de backup não configurado.' };
  }

  const dbClient = opts.dbClient ?? defaultClient;
  const retentionCount = Math.max(1, opts.retentionCount ?? 30);
  const dateStr = formatDateYmd(opts.now ?? new Date());
  const fileName = `${BACKUP_PREFIX}${dateStr}${BACKUP_EXT}`;
  const tempPath = join(tmpdir(), `graficaos-backup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`);
  const finalPath = join(targetDir, fileName);

  try {
    // VACUUM INTO cria um arquivo SQLite íntegro e consolidado (incluindo WAL)
    await dbClient.execute({
      sql: 'VACUUM INTO ?',
      args: [tempPath],
    });

    await mkdir(targetDir, { recursive: true });
    await copyFile(tempPath, finalPath);

    // Retenção: mantém apenas os N backups mais recentes
    const entries = await readdir(targetDir);
    const backupFiles = entries
      .filter((name) => name.startsWith(BACKUP_PREFIX) && name.endsWith(BACKUP_EXT))
      .sort()
      .reverse();

    let pruned = 0;
    for (const oldFile of backupFiles.slice(retentionCount)) {
      await unlink(join(targetDir, oldFile)).catch(() => {});
      pruned += 1;
    }

    return { skipped: false, filePath: finalPath, pruned };
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}
