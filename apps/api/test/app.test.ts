import { links } from '@url-shortener/shared';
import type { ClickEvent } from '@url-shortener/shared';
import { createTestDatabase } from '@url-shortener/shared/testing';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type ClickPublisher } from '../src/app';

const NOW = new Date('2026-01-10T12:00:00.000Z');

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let published: ClickEvent[];

const recordingPublisher: ClickPublisher = {
  publish: async (event) => {
    published.push(event);
  },
};

function app(publisher: ClickPublisher = recordingPublisher) {
  return buildApp({ db: database.db, publisher, baseUrl: 'http://short.test', now: () => NOW });
}

beforeEach(async () => {
  database = await createTestDatabase();
  published = [];
});

afterEach(() => database.close());

describe('GET /health', () => {
  it('returns 200', async () => {
    const response = await app().inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
  });
});

describe('POST /links', () => {
  it('creates a link and persists it', async () => {
    const response = await app().inject({
      method: 'POST',
      url: '/links',
      payload: { url: 'https://example.com/page' },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.code).toMatch(/^[A-Za-z0-9]{7}$/);
    expect(body).toEqual({
      code: body.code,
      url: 'https://example.com/page',
      shortUrl: `http://short.test/${body.code}`,
      expiresAt: null,
    });
    const rows = await database.db.select().from(links);
    expect(rows.map((row) => row.url)).toEqual(['https://example.com/page']);
  });

  it.each([
    ['a non http URL', { url: 'javascript:alert(1)' }],
    ['a malformed URL', { url: 'nope' }],
    ['a missing URL', {}],
    ['a past expiry', { url: 'https://example.com', expiresAt: '2026-01-01T00:00:00.000Z' }],
  ])('rejects %s with 400 and stores nothing', async (_label, payload) => {
    const response = await app().inject({ method: 'POST', url: '/links', payload });

    expect(response.statusCode).toBe(400);
    expect(await database.db.select().from(links)).toEqual([]);
  });
});

describe('redirect of a URL with non-ASCII characters', () => {
  it.each([
    ['https://example.com/中文', 'https://example.com/%E4%B8%AD%E6%96%87'],
    ['https://example.com/?q=€5', 'https://example.com/?q=%E2%82%AC5'],
    ['https://example.com/ñ', 'https://example.com/%C3%B1'],
  ])('percent-encodes %s', async (url, location) => {
    const server = app();
    const created = await server.inject({ method: 'POST', url: '/links', payload: { url } });

    const response = await server.inject({ method: 'GET', url: `/${created.json().code}` });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe(location);
  });
});

describe('GET /:code', () => {
  async function createLink(extra: Partial<typeof links.$inferInsert> = {}) {
    await database.db.insert(links).values({ code: 'abc1234', url: 'https://example.com', ...extra });
  }

  it('redirects and publishes a click event', async () => {
    await createLink();

    const response = await app().inject({ method: 'GET', url: '/abc1234' });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toBe('https://example.com');
    expect(published).toEqual([
      { eventId: expect.any(String), code: 'abc1234', clickedAt: NOW.toISOString() },
    ]);
  });

  it('returns 404 for an unknown code', async () => {
    const response = await app().inject({ method: 'GET', url: '/missing' });

    expect(response.statusCode).toBe(404);
    expect(published).toEqual([]);
  });

  it.each([
    ['expired', { expiresAt: new Date('2026-01-10T11:59:59.000Z') }],
    ['inactive', { active: false }],
  ])('returns 410 for an %s link', async (_label, extra) => {
    await createLink(extra);

    const response = await app().inject({ method: 'GET', url: '/abc1234' });

    expect(response.statusCode).toBe(410);
    expect(published).toEqual([]);
    const [row] = await database.db.select().from(links).where(eq(links.code, 'abc1234'));
    expect(row?.url).toBe('https://example.com');
  });

  it.each([
    ['fails', () => Promise.reject(new Error('queue down'))],
    ['never answers', () => new Promise<void>(() => {})],
  ])('still redirects when the queue %s', async (_label, publish) => {
    await createLink();

    const response = await app({ publish }).inject({ method: 'GET', url: '/abc1234' });

    expect(response.statusCode).toBe(302);
  });
});
