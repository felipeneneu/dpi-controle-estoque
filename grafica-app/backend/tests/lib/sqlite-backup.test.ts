import { describe, it, expect, afterEach } from 'vitest';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { runSqliteBackup } from '../../src/lib/sqlite-backup.js';

describe('runSqliteBackup', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  });

  it('gera snapshot integro via VACUUM INTO em WAL e aplica retencao', async () => {
    const workDir = await mkdtemp(join(tmpdir(), 'graficaos-bkp-test-'));
    tempDirs.push(workDir);

    const dbPath = join(workDir, 'source.db');
    const backupDir = join(workDir, 'backups');
    const dbUrl = pathToFileURL(dbPath).href;

    const srcClient = createClient({ url: dbUrl });
    await srcClient.execute('PRAGMA journal_mode = WAL');
    await srcClient.execute('CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT NOT NULL)');
    await srcClient.execute({ sql: 'INSERT INTO items (id, name) VALUES (?, ?)', args: ['1', 'Vinil Fosco'] });

    // Cria backups antigos ficticios para testar retencao
    await import('node:fs/promises').then((fs) => fs.mkdir(backupDir, { recursive: true }));
    await writeFile(join(backupDir, 'graficaos-2026-01-01.db'), 'old');
    await writeFile(join(backupDir, 'graficaos-2026-01-02.db'), 'old');

    const result = await runSqliteBackup({
      targetDir: backupDir,
      dbClient: srcClient,
      isLocal: true,
      retentionCount: 2,
      now: new Date(2026, 11, 16, 17, 0, 0),
    });

    srcClient.close();

    expect(result.skipped).toBe(false);
    expect(result.filePath).toBe(join(backupDir, 'graficaos-2026-12-16.db'));
    expect(result.pruned).toBe(1);

    const files = (await readdir(backupDir)).sort();
    expect(files).toEqual(['graficaos-2026-01-02.db', 'graficaos-2026-12-16.db']);

    // Valida que o arquivo copiado abre e contem o dado gravado em WAL
    const bkpClient = createClient({ url: pathToFileURL(result.filePath!).href });
    const rows = await bkpClient.execute('SELECT id, name FROM items');
    bkpClient.close();

    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]?.name).toBe('Vinil Fosco');
  });

  it('pula backup quando isLocal e false', async () => {
    const result = await runSqliteBackup({ isLocal: false });
    expect(result.skipped).toBe(true);
  });
});
