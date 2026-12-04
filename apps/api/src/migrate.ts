import { resolve } from 'node:path';
import { createDatabase, requireEnv } from '@url-shortener/shared';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

async function main() {
  const { pool } = createDatabase(requireEnv('DATABASE_URL'));
  const migrationsFolder = resolve(process.env.MIGRATIONS_DIR ?? '../../packages/shared/drizzle');
  await migrate(drizzle(pool), { migrationsFolder });
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
