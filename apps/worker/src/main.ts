import { ServiceBusClient } from '@azure/service-bus';
import { CLICK_QUEUE, createDatabase, requireEnv } from '@url-shortener/shared';
import { handleMessage } from './handle-message';

async function main() {
  const { db, pool } = createDatabase(requireEnv('DATABASE_URL'));
  const serviceBus = new ServiceBusClient(requireEnv('SERVICEBUS_CONNECTION_STRING'));
  const receiver = serviceBus.createReceiver(CLICK_QUEUE);

  receiver.subscribe(
    {
      processMessage: (message) =>
        handleMessage(db, message.body, {
          complete: () => receiver.completeMessage(message),
          abandon: () => receiver.abandonMessage(message),
          deadLetter: (reason) =>
            receiver.deadLetterMessage(message, {
              deadLetterReason: reason,
              deadLetterErrorDescription: reason,
            }),
        }),
      processError: async ({ error, errorSource }) => {
        console.error(`Worker error (${errorSource}):`, error);
      },
    },
    { autoCompleteMessages: false },
  );
  console.log(`Worker listening on queue "${CLICK_QUEUE}"`);

  const shutdown = async () => {
    await receiver.close();
    await serviceBus.close();
    await pool.end();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
