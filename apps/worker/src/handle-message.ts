import { clickEventSchema, clicks, type Database } from '@url-shortener/shared';

export interface Settler {
  complete(): Promise<void>;
  abandon(): Promise<void>;
  deadLetter(reason: string): Promise<void>;
}

export async function handleMessage(db: Database, body: unknown, settler: Settler): Promise<void> {
  const parsed = clickEventSchema.safeParse(body);
  if (!parsed.success) {
    await settler.deadLetter('Invalid click event');
    return;
  }

  const { eventId, code, clickedAt } = parsed.data;
  try {
    await db
      .insert(clicks)
      .values({ eventId, code, clickedAt: new Date(clickedAt) })
      .onConflictDoNothing();
  } catch (error) {
    // Redelivered until the queue's MaxDeliveryCount moves it to the dead-letter queue.
    await settler.abandon();
    throw error;
  }
  await settler.complete();
}
