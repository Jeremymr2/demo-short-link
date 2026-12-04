import { clicks, links } from '@url-shortener/shared';
import { createTestDatabase } from '@url-shortener/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processQueueMessage } from '../src/process-queue-message';
import type { Settler } from '../src/handle-message';

const text = JSON.stringify({
  eventId: '3f2b8c1e-9a4d-4f6b-8c2e-1d5a7b9e0f11',
  code: 'abc1234',
  clickedAt: '2026-01-10T12:00:00.000Z',
});

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let settled: string[];

const settler: Settler = {
  complete: async () => void settled.push('complete'),
  abandon: async () => void settled.push('abandon'),
  deadLetter: async () => void settled.push('deadLetter'),
};

beforeEach(async () => {
  database = await createTestDatabase();
  await database.db.insert(links).values({ code: 'abc1234', url: 'https://example.com' });
  settled = [];
});

afterEach(() => database.close());

describe('processQueueMessage', () => {
  it.each([
    ['stores a click sent as JSON text', text, 1, 'complete', 1],
    ['still processes the fifth delivery', text, 5, 'complete', 1],
    ['moves text that is not JSON to the poison queue', 'nope', 1, 'deadLetter', 0],
    ['moves a message delivered too many times to the poison queue', text, 6, 'deadLetter', 0],
  ])('%s', async (_label, messageText, dequeueCount, outcome, stored) => {
    await processQueueMessage(database.db, { messageText, dequeueCount }, settler);

    expect(settled).toEqual([outcome]);
    expect(await database.db.select().from(clicks)).toHaveLength(stored);
  });
});
