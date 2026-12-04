import type { Database } from '@url-shortener/shared';
import { handleMessage, type Settler } from './handle-message';

const MAX_DELIVERIES = 5;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Storage queues have no dead-letter queue, so the delivery limit is enforced here. */
export async function processQueueMessage(
  db: Database,
  message: { messageText: string; dequeueCount: number },
  settler: Settler,
): Promise<void> {
  if (message.dequeueCount > MAX_DELIVERIES) {
    await settler.deadLetter('Delivered too many times');
    return;
  }
  await handleMessage(db, parseJson(message.messageText), settler);
}
