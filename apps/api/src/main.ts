import { QueueClient } from '@azure/storage-queue';
import { CLICK_QUEUE, createDatabase, requireEnv } from '@url-shortener/shared';
import { buildApp } from './app';

async function main() {
  const port = Number(process.env.PORT ?? 3000);
  const { db, pool } = createDatabase(requireEnv('DATABASE_URL'));
  const queue = new QueueClient(requireEnv('STORAGE_CONNECTION_STRING'), CLICK_QUEUE);

  // Created on first use, so the API can start while storage is unavailable.
  let queueReady: Promise<unknown> | undefined;
  const ensureQueue = () =>
    (queueReady ??= queue.createIfNotExists().catch((error) => {
      queueReady = undefined;
      throw error;
    }));

  const app = buildApp({
    db,
    baseUrl: process.env.BASE_URL ?? `http://localhost:${port}`,
    logger: true,
    publisher: {
      publish: async (event) => {
        await ensureQueue();
        await queue.sendMessage(JSON.stringify(event));
      },
    },
  });

  const shutdown = async () => {
    await app.close();
    await pool.end();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  await app.listen({ port, host: '0.0.0.0' });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
