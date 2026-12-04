import { clicks, dailyStats, links } from '@url-shortener/shared';
import { createTestDatabase } from '@url-shortener/shared/testing';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runNightlyMaintenance } from '../src/nightly-maintenance';

const NOW = new Date('2026-01-10T03:00:00.000Z');

let database: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  database = await createTestDatabase();
});

afterEach(() => database.close());

async function addLink(code: string, expiresAt: string | null = null) {
  await database.db
    .insert(links)
    .values({ code, url: 'https://example.com', expiresAt: expiresAt ? new Date(expiresAt) : null });
}

async function addClick(code: string, clickedAt: string) {
  await database.db.insert(clicks).values({ eventId: randomUUID(), code, clickedAt: new Date(clickedAt) });
}

describe('runNightlyMaintenance', () => {
  it('deactivates only expired links', async () => {
    await addLink('expired', '2026-01-09T00:00:00.000Z');
    await addLink('future', '2026-02-01T00:00:00.000Z');
    await addLink('forever');

    const result = await runNightlyMaintenance(database.db, NOW);

    expect(result.deactivatedLinks).toBe(1);
    const rows = await database.db.select().from(links);
    expect(Object.fromEntries(rows.map((row) => [row.code, row.active]))).toEqual({
      expired: false,
      future: true,
      forever: true,
    });
  });

  it('summarizes the clicks of the previous UTC day', async () => {
    await addLink('one');
    await addLink('two');
    await addClick('one', '2026-01-08T23:59:59.999Z');
    await addClick('one', '2026-01-09T00:00:00.000Z');
    await addClick('one', '2026-01-09T23:59:59.999Z');
    await addClick('two', '2026-01-09T12:00:00.000Z');
    await addClick('two', '2026-01-10T00:00:00.000Z');

    const result = await runNightlyMaintenance(database.db, NOW);

    expect(result.day).toBe('2026-01-09');
    const rows = await database.db.select().from(dailyStats).orderBy(dailyStats.code);
    expect(rows).toEqual([
      { code: 'one', day: '2026-01-09', clicks: 2 },
      { code: 'two', day: '2026-01-09', clicks: 1 },
    ]);
  });

  it('is safe to run twice and picks up late clicks', async () => {
    await addLink('one', '2026-01-09T00:00:00.000Z');
    await addClick('one', '2026-01-09T10:00:00.000Z');
    await runNightlyMaintenance(database.db, NOW);
    await addClick('one', '2026-01-09T11:00:00.000Z');

    const result = await runNightlyMaintenance(database.db, NOW);

    expect(result.deactivatedLinks).toBe(0);
    expect(await database.db.select().from(dailyStats)).toEqual([
      { code: 'one', day: '2026-01-09', clicks: 2 },
    ]);
  });
});
