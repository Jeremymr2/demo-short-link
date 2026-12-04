import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

/** Any Drizzle Postgres driver: node-postgres at runtime, PGlite in tests. */
export type Database = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

export function createDatabase(connectionString: string) {
  const pool = new Pool({ connectionString });
  // Without a listener, a dropped idle connection crashes the process. The pool replaces it.
  pool.on('error', (error) => console.error('Idle database connection error:', error.message));
  return { db: drizzle(pool), pool };
}
