import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

/** In-process Postgres with the real migrations applied. */
export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client);
  // Vitest provides import.meta.url; this module is never bundled into an app.
  const migrationsFolder = fileURLToPath(new URL('../drizzle', (import.meta as unknown as { url: string }).url));
  await migrate(db, { migrationsFolder });
  return { db, close: () => client.close() };
}
