import { createClient as createLibsqlClient } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';
import * as schema from './schema.js';

const url = process.env.TURSO_DATABASE_URL || 'file:./local-replica.db';
const authToken = process.env.TURSO_AUTH_TOKEN;

const client = createLibsqlClient({ url, authToken });

export const dbUrl = url;
export const isLocalFileDb = url.startsWith('file:');

export async function configureLocalSqlitePragmas(): Promise<void> {
  if (!isLocalFileDb) return;
  await client.execute('PRAGMA journal_mode = WAL');
  await client.execute('PRAGMA busy_timeout = 5000');
  await client.execute('PRAGMA synchronous = NORMAL');
}

export const db: LibSQLDatabase<typeof schema> = drizzle(client, { schema });

export type DbOrTx = Pick<LibSQLDatabase<typeof schema>, 'select' | 'insert' | 'update' | 'delete'>;

/**
 * Executa operacoes de estoque em transacao ACID.
 * Em `:memory:` (ambiente de teste unitario), o driver `@libsql/client` recria a
 * conexao ao abrir `client.transaction()`, perdendo as tabelas em memoria; por isso
 * executamos diretamente na conexao unica em `:memory:` e usamos `db.transaction`
 * em bancos reais (`file:` / Turso).
 */
export async function runInTransaction<T>(fn: (tx: DbOrTx) => Promise<T>): Promise<T> {
  if (url === ':memory:') {
    return fn(db);
  }
  return db.transaction(async (tx) => fn(tx));
}

export { schema, client };
