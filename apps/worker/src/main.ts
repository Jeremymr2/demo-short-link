import { setTimeout as sleep } from 'node:timers/promises';
import { QueueClient } from '@azure/storage-queue';
import { CLICK_POISON_QUEUE, CLICK_QUEUE, createDatabase, requireEnv } from '@url-shortener/shared';
import { processQueueMessage } from './process-queue-message';

const IDLE_DELAY_MS = 1_000;
const ERROR_DELAY_MS = 5_000;

async function main() {
  const connectionString = requireEnv('STORAGE_CONNECTION_STRING');
  const { db, pool } = createDatabase(requireEnv('DATABASE_URL'));
  const queue = new QueueClient(connectionString, CLICK_QUEUE);
  const poisonQueue = new QueueClient(connectionString, CLICK_POISON_QUEUE);

  const stop = new AbortController();
  process.once('SIGTERM', () => stop.abort());
  process.once('SIGINT', () => stop.abort());
  const pause = (ms: number) => sleep(ms, undefined, { signal: stop.signal }).catch(() => {});

  let queuesReady = false;
  console.log(`Worker polling queue "${CLICK_QUEUE}"`);

  while (!stop.signal.aborted) {
    try {
      if (!queuesReady) {
        await queue.createIfNotExists();
        await poisonQueue.createIfNotExists();
        queuesReady = true;
      }
      const { receivedMessageItems } = await queue.receiveMessages({ numberOfMessages: 16 });
      for (const message of receivedMessageItems) {
        const remove = async () => {
          await queue.deleteMessage(message.messageId, message.popReceipt);
        };
        await processQueueMessage(db, message, {
          complete: remove,
          // The message becomes visible again after the visibility timeout.
          abandon: async () => {},
          deadLetter: async (reason) => {
            console.warn(`Moving message ${message.messageId} to the poison queue: ${reason}`);
            await poisonQueue.sendMessage(message.messageText);
            await remove();
          },
        }).catch((error) => console.error('Failed to process message:', error));
      }
      if (receivedMessageItems.length === 0) await pause(IDLE_DELAY_MS);
    } catch (error) {
      console.error('Queue error:', error);
      await pause(ERROR_DELAY_MS);
    }
  }

  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
