import { migrate } from 'drizzle-orm/libsql/migrator';
import { db, client, configureLocalSqlitePragmas } from './db/index.js';
import { sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { Seed } from './seed.js';
import { startWhatsApp, stopWhatsApp } from './lib/whatsapp.js';
import { startAlertEscalation, stopAlertEscalation } from './lib/notification-resend.js';
import { startDiscovery } from './discovery.js';
import { startHpAgent } from './agents/hp-latex/index.js';
import { startKonicaAgent } from './agents/konica/index.js';
import { startBrain } from './agents/brain/index.js';
import { setupSchedulers } from './lib/scheduler.js';
import { startMimakiTestWatcher } from './lib/mimaki-test-watcher.js';
import { startQueueWorkerLoop } from './lib/persistent-queue.js';

const port = Number(process.env.PORT || 3001);

const MIGRATIONS_DIR = fileURLToPath(new URL('../drizzle', import.meta.url));

async function ensureMachineTelemetryTable() {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS machine_telemetry (
      id text PRIMARY KEY NOT NULL,
      machine_id text NOT NULL,
      online integer DEFAULT false NOT NULL,
      status_severity text,
      status_message text,
      media_name text,
      media_width_mm real,
      ink_cyan_ml real,
      ink_light_cyan_ml real,
      ink_magenta_ml real,
      ink_light_magenta_ml real,
      ink_yellow_ml real,
      ink_black_ml real,
      ink_optimizer_ml real,
      ink_capacity_ml real,
      maintenance_cartridge_pct real,
      kit_1_pct real,
      kit_2_pct real,
      kit_3_pct real,
      drying_temp_c real,
      curing_temp_c real,
      created_at integer,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON UPDATE no action ON DELETE cascade
    )
  `);
  await client.execute(`CREATE INDEX IF NOT EXISTS machine_telemetry_machine_idx ON machine_telemetry (machine_id)`);
  await client.execute(`CREATE INDEX IF NOT EXISTS machine_telemetry_machine_created_idx ON machine_telemetry (machine_id, created_at)`);
}

async function ensureImpositionJobsTable() {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS imposition_jobs (
      id text PRIMARY KEY NOT NULL,
      job_name text NOT NULL,
      input_pdf text NOT NULL,
      sheet_w_mm real NOT NULL DEFAULT 700,
      sheet_h_mm real NOT NULL DEFAULT 1000,
      gap_mm real NOT NULL DEFAULT 2,
      margin_top_mm real DEFAULT 10,
      margin_right_mm real DEFAULT 10,
      margin_bottom_mm real DEFAULT 10,
      margin_left_mm real DEFAULT 10,
      rotation_deg integer DEFAULT 0,
      status text NOT NULL DEFAULT 'queued',
      output_path text,
      output_bytes integer,
      output_units integer,
      checksum text,
      duration_ms integer,
      machine_id text,
      created_by text,
      preset_name text,
      icc_profile text,
      created_via_m2m integer DEFAULT false,
      error text,
      started_at integer,
      finished_at integer,
      created_at integer,
      FOREIGN KEY (machine_id) REFERENCES machines(id) ON UPDATE no action ON DELETE set null,
      FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE no action ON DELETE set null
    )
  `);
  await client.execute(`CREATE INDEX IF NOT EXISTS imposition_jobs_status_idx ON imposition_jobs (status)`);
  await client.execute(`CREATE INDEX IF NOT EXISTS imposition_jobs_created_idx ON imposition_jobs (created_at)`);
}

async function ensureJobQueueTable() {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS job_queue (
      id text PRIMARY KEY NOT NULL,
      queue_name text NOT NULL,
      idempotency_key text,
      payload_json text NOT NULL,
      status text NOT NULL DEFAULT 'PENDING',
      attempts integer NOT NULL DEFAULT 0,
      max_attempts integer NOT NULL DEFAULT 8,
      next_run_at text NOT NULL,
      locked_until text,
      last_error text,
      completed_at text,
      created_at text NOT NULL,
      updated_at text NOT NULL
    )
  `);
  await client.execute(`CREATE INDEX IF NOT EXISTS job_queue_status_next_idx ON job_queue (status, next_run_at)`);
  await client.execute(`CREATE INDEX IF NOT EXISTS job_queue_status_locked_idx ON job_queue (status, locked_until)`);
  await client.execute(`CREATE INDEX IF NOT EXISTS job_queue_name_idx ON job_queue (queue_name)`);
  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS job_queue_idem_uq
      ON job_queue (queue_name, idempotency_key)
      WHERE idempotency_key IS NOT NULL
  `);
}

async function ensureEnterprisePrintJobsColumns() {
  const info = await client.execute(`PRAGMA table_info(print_jobs)`);
  if (info.rows.length === 0) return;
  const existing = new Set(info.rows.map((r) => String(r.name)));
  const cols: Array<[string, string]> = [
    ['copies', 'integer'],
    ['paper_profile', 'text'],
    ['tray', 'text'],
    ['automation_source', 'text'],
    ['stock_item_id', 'text'],
  ];
  for (const [col, type] of cols) {
    if (!existing.has(col)) {
      await client.execute(`ALTER TABLE print_jobs ADD COLUMN ${col} ${type}`);
    }
  }
  await client.execute(`CREATE INDEX IF NOT EXISTS print_jobs_stock_item_idx ON print_jobs (stock_item_id)`);
  await client.execute(`CREATE INDEX IF NOT EXISTS print_jobs_status_created_idx ON print_jobs (status, created_at)`);
  await client.execute(`
    CREATE UNIQUE INDEX IF NOT EXISTS stock_transactions_source_ref_uq
      ON stock_transactions (source, source_ref)
      WHERE source IS NOT NULL AND source_ref IS NOT NULL
  `);
}

try {
  await configureLocalSqlitePragmas();
  await ensureImpositionJobsTable();
  await ensureJobQueueTable();
  await ensureEnterprisePrintJobsColumns();
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  await ensureEnterprisePrintJobsColumns();
} catch (err: unknown) {
  console.warn('[migration] Erro na migração. Aplicando correções manualmente...', err);

    await ensureMachineTelemetryTable();
    await ensureImpositionJobsTable();

    const safeAddCol = async (table: string, col: string, type: string) => {
      try {
        await client.execute(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
        console.warn(`[migration] Adicionada coluna ${table}.${col}`);
      } catch (e: unknown) {
        const m = e instanceof Error ? e.message : '';
        if (!m.includes('duplicate column name') && !m.includes('no such table')) throw e;
      }
    };

    const safeCreateIdx = async (name: string, table: string, col: string) => {
      try {
        await client.execute(`CREATE INDEX IF NOT EXISTS ${name} ON ${table} (${col})`);
      } catch { /* ignore */ }
    };

    await safeAddCol('messages', 'recipient_id', 'text');
    await safeCreateIdx('chat_messages_recipient_idx', 'messages', 'recipient_id');

    await safeAddCol('machine_telemetry', 'toner_cyan_pct', 'real');
    await safeAddCol('machine_telemetry', 'toner_magenta_pct', 'real');
    await safeAddCol('machine_telemetry', 'toner_yellow_pct', 'real');
    await safeAddCol('machine_telemetry', 'toner_black_pct', 'real');
    await safeAddCol('machine_telemetry', 'waste_toner_level', 'text');
    await safeAddCol('machine_telemetry', 'trays_json', 'text');

    await safeAddCol('print_jobs', 'os_number', 'text');
    await safeAddCol('print_jobs', 'color_mode', 'text');
    await safeAddCol('mimaki_jobs', 'stock_deducted', 'integer');
    await safeAddCol('mimaki_jobs', 'copy_number', 'integer');
    await safeAddCol('mimaki_jobs', 'total_print', 'integer');
    await safeAddCol('mimaki_jobs', 'pass_count', 'integer');
    await safeAddCol('mimaki_jobs', 'resolution_dpi', 'integer');
    await safeAddCol('mimaki_jobs', 'print_direction', 'text');
    await safeAddCol('stock_transactions', 'user_name', 'text');

    await safeAddCol('print_jobs', 'roll_width_used', 'real');
    await safeAddCol('print_jobs', 'linear_meters_debited', 'real');
    await safeAddCol('print_jobs', 'hidden', 'integer DEFAULT false');
    await safeAddCol('print_jobs', 'copies', 'integer');
    await safeAddCol('print_jobs', 'paper_profile', 'text');
    await safeAddCol('print_jobs', 'tray', 'text');
    await safeAddCol('print_jobs', 'automation_source', 'text');
    await safeAddCol('print_jobs', 'stock_item_id', 'text');
    await safeCreateIdx('print_jobs_stock_item_idx', 'print_jobs', 'stock_item_id');

    await safeAddCol('mimaki_test_jobs', 'parsed_bobina_serial', 'text');
    await safeAddCol('mimaki_test_jobs', 'height_mm', 'real');
    await safeAddCol('mimaki_test_jobs', 'linear_meters', 'real');
    await safeAddCol('mimaki_test_jobs', 'stock_deducted', 'integer DEFAULT 0');
    await safeAddCol('mimaki_test_jobs', 'stock_item_id', 'text');
    await safeAddCol('mimaki_test_jobs', 'bobina_id', 'text');
    await safeAddCol('mimaki_test_jobs', 'mimaki_job_id', 'text');

    await safeCreateIdx('ink_consumption_log_machine_idx', 'ink_consumption_log', 'machine_id');
    await safeCreateIdx('ink_consumption_log_channel_idx', 'ink_consumption_log', 'channel');
    await safeCreateIdx('ink_consumption_log_created_idx', 'ink_consumption_log', 'created_at');
    await safeCreateIdx('tinta_lotes_stock_item_idx', 'tinta_lotes', 'stock_item_id');
    await safeCreateIdx('tinta_lotes_state_idx', 'tinta_lotes', 'state');
    await safeCreateIdx('tinta_lotes_machine_idx', 'tinta_lotes', 'machine_id');
    await safeCreateIdx('tinta_lotes_channel_idx', 'tinta_lotes', 'channel');

    try {
      const journalPath = `${MIGRATIONS_DIR}/meta/_journal.json`;
      const journal = JSON.parse(readFileSync(journalPath, 'utf8'));
      const hashes = await db.all<{ hash: string }>(sql`SELECT hash FROM __drizzle_migrations`);
      const existing = new Set(hashes.map((h) => h.hash));

      for (const entry of journal.entries as Array<{ tag: string; when: number }>) {
        const path = `${MIGRATIONS_DIR}/${entry.tag}.sql`;
        try {
          const raw = readFileSync(path, 'utf8');
          const hash = createHash('sha256').update(raw).digest('hex');
          if (!existing.has(hash)) {
            await db.run(
              sql`INSERT INTO __drizzle_migrations (hash, created_at) VALUES (${hash}, ${entry.when})`
            );
            existing.add(hash);
          }
        } catch { /* ignore missing files */ }
      }
    } catch { /* ignore journal read errors */ }

    console.warn('[migration] Colunas verificadas/adicionadas. Tentando migrate() novamente...');
    try {
      await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    } catch (err2: unknown) {
      const msg = err2 instanceof Error ? err2.message : String(err2);
      // Accept "already exists" / "duplicate column" errors — schema is already up to date
      if (
        msg.includes('already exists') ||
        msg.includes('duplicate column name') ||
        msg.includes('table') && msg.includes('already')
      ) {
        console.warn('[migration] Schema já está atualizado, ignorando erro:', msg);
      } else {
        throw err2;
      }
    }
}

await client.execute({
  sql: `INSERT OR IGNORE INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)`,
  args: ['system', 'GraficaOS Bot', 'bot@grafica.local', '__system__', 'OPERATOR'],
});

await client.execute({
  sql: `INSERT OR IGNORE INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)`,
  args: ['konica-agent-system', 'Konica Agent', 'konica-agent@grafica.local', '__system__', 'OPERATOR'],
});

await client.execute({
  sql: `INSERT OR IGNORE INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)`,
  args: ['hp-agent-system', 'HP Latex Agent', 'hp-agent@grafica.local', '__system__', 'OPERATOR'],
});

await client.execute({
  sql: `INSERT OR IGNORE INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)`,
  args: ['mimaki-agent-system', 'Mimaki Agent', 'mimaki-agent@grafica.local', '__system__', 'OPERATOR'],
});

const app = await buildApp({ logger: true });

if (process.env.SEED === 'true') {
  await Seed();
}

try {
  await app.listen({ port, host: '0.0.0.0' });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

startWhatsApp();
startAlertEscalation();
const stopDiscovery = startDiscovery(port);
const stopHpAgent = startHpAgent(app.io);
const stopKonicaAgent = startKonicaAgent(app.io);
setupSchedulers(app);
startBrain(app.io);
const stopMimakiTestWatcher = startMimakiTestWatcher(app);
const stopQueueWorker = startQueueWorkerLoop(3000);

process.on('SIGINT', () => {
  stopQueueWorker();
  stopHpAgent();
  stopKonicaAgent();
  stopDiscovery();
  stopWhatsApp();
  stopAlertEscalation();
  stopMimakiTestWatcher();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopQueueWorker();
  stopHpAgent();
  stopKonicaAgent();
  stopDiscovery();
  stopWhatsApp();
  stopAlertEscalation();
  stopMimakiTestWatcher();
  process.exit(0);
});
