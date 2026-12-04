import { randomInt, randomUUID } from 'node:crypto';
import { links, type ClickEvent, type Database } from '@url-shortener/shared';
import { eq } from 'drizzle-orm';
import Fastify from 'fastify';
import { z } from 'zod';

export interface ClickPublisher {
  publish(event: ClickEvent): Promise<void>;
}

export interface AppDependencies {
  db: Database;
  publisher: ClickPublisher;
  baseUrl: string;
  now?: () => Date;
  logger?: boolean;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const CODE_LENGTH = 7;
const MAX_CODE_ATTEMPTS = 3;

const createLinkSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  expiresAt: z.iso.datetime({ offset: true }).optional(),
});

function generateCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

export function buildApp({ db, publisher, baseUrl, now = () => new Date(), logger = false }: AppDependencies) {
  const app = Fastify({ logger });

  async function insertLink(url: string, expiresAt: Date | null): Promise<string> {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
      const inserted = await db
        .insert(links)
        .values({ code: generateCode(), url, expiresAt })
        .onConflictDoNothing()
        .returning({ code: links.code });
      if (inserted[0]) return inserted[0].code;
    }
    throw new Error('Could not generate a unique code');
  }

  app.get('/health', async () => ({ status: 'ok' }));

  app.post('/links', async (request, reply) => {
    const parsed = createLinkSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: z.prettifyError(parsed.error) });
    }

    // Normalized so the URL is always a valid Location header.
    const url = new URL(parsed.data.url).href;
    const expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
    if (expiresAt && expiresAt <= now()) {
      return reply.code(400).send({ error: 'expiresAt must be in the future' });
    }

    const code = await insertLink(url, expiresAt);
    return reply.code(201).send({
      code,
      url,
      shortUrl: new URL(code, baseUrl).toString(),
      expiresAt: expiresAt?.toISOString() ?? null,
    });
  });

  app.get<{ Params: { code: string } }>('/:code', async (request, reply) => {
    const [link] = await db.select().from(links).where(eq(links.code, request.params.code));
    if (!link) return reply.code(404).send({ error: 'Link not found' });

    const clickedAt = now();
    if (!link.active || (link.expiresAt && link.expiresAt <= clickedAt)) {
      return reply.code(410).send({ error: 'Link is no longer available' });
    }

    // Not awaited: the redirect must not depend on the queue.
    publisher
      .publish({ eventId: randomUUID(), code: link.code, clickedAt: clickedAt.toISOString() })
      .catch((error) => request.log.error({ error, code: link.code }, 'Failed to publish click event'));

    return reply.redirect(link.url, 302);
  });

  return app;
}
