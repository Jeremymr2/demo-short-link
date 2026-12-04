import { clicks, links } from '@url-shortener/shared';
import { createTestDatabase } from '@url-shortener/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleMessage, type Settler } from '../src/handle-message';

const event = {
  eventId: '3f2b8c1e-9a4d-4f6b-8c2e-1d5a7b9e0f11',
  code: 'abc1234',
  clickedAt: '2026-01-10T12:00:00.000Z',
};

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

describe('handleMessage', () => {
  it('stores the click and completes the message', async () => {
    await handleMessage(database.db, event, settler);

    expect(await database.db.select().from(clicks)).toEqual([
      { eventId: event.eventId, code: 'abc1234', clickedAt: new Date(event.clickedAt) },
    ]);
    expect(settled).toEqual(['complete']);
  });

  it('does not duplicate a redelivered click', async () => {
    await handleMessage(database.db, event, settler);
    await handleMessage(database.db, event, settler);

    expect(await database.db.select().from(clicks)).toHaveLength(1);
    expect(settled).toEqual(['complete', 'complete']);
  });

  it('dead-letters an invalid message and stores nothing', async () => {
    await handleMessage(database.db, { code: 'abc1234' }, settler);

    expect(await database.db.select().from(clicks)).toEqual([]);
    expect(settled).toEqual(['deadLetter']);
  });

  it('abandons the message when it cannot be stored', async () => {
    await expect(
      handleMessage(database.db, { ...event, code: 'unknown' }, settler),
    ).rejects.toThrow();

    expect(settled).toEqual(['abandon']);
  });
});
