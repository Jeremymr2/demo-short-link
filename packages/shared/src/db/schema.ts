import { boolean, date, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const links = pgTable('links', {
  code: text('code').primaryKey(),
  url: text('url').notNull(),
  active: boolean('active').notNull().default(true),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const clicks = pgTable('clicks', {
  eventId: uuid('event_id').primaryKey(),
  code: text('code')
    .notNull()
    .references(() => links.code),
  clickedAt: timestamp('clicked_at', { withTimezone: true }).notNull(),
});

export const dailyStats = pgTable(
  'daily_stats',
  {
    code: text('code')
      .notNull()
      .references(() => links.code),
    day: date('day').notNull(),
    clicks: integer('clicks').notNull(),
  },
  (table) => [primaryKey({ columns: [table.code, table.day] })],
);
