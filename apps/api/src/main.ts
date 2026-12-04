import { ServiceBusClient } from '@azure/service-bus';
import { CLICK_QUEUE, createDatabase, requireEnv } from '@url-shortener/shared';
import { buildApp } from './app';

async function main() {
  const port = Number(process.env.PORT ?? 3000);
  const { db, pool } = createDatabase(requireEnv('DATABASE_URL'));
  const serviceBus = new ServiceBusClient(requireEnv('SERVICEBUS_CONNECTION_STRING'));
  const sender = serviceBus.createSender(CLICK_QUEUE);

  const app = buildApp({
    db,
    baseUrl: process.env.BASE_URL ?? `http://localhost:${port}`,
    logger: true,
    publisher: {
      publish: (event) => sender.sendMessages({ messageId: event.eventId, body: event }),
    },
  });

  const shutdown = async () => {
    await app.close();
    await serviceBus.close();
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
