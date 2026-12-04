import { clicks, dailyStats, links, type Database } from '@url-shortener/shared';
import { and, count, eq, gte, lt, lte, sql } from 'drizzle-orm';

export interface MaintenanceResult {
  day: string;
  deactivatedLinks: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function runNightlyMaintenance(db: Database, now: Date): Promise<MaintenanceResult> {
  const deactivated = await db
    .update(links)
    .set({ active: false })
    .where(and(eq(links.active, true), lte(links.expiresAt, now)))
    .returning({ code: links.code });

  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end.getTime() - DAY_MS);
  const day = start.toISOString().slice(0, 10);

  const totals = await db
    .select({ code: clicks.code, clicks: count() })
    .from(clicks)
    .where(and(gte(clicks.clickedAt, start), lt(clicks.clickedAt, end)))
    .groupBy(clicks.code);

  if (totals.length > 0) {
    await db
      .insert(dailyStats)
      .values(totals.map((total) => ({ ...total, day })))
      .onConflictDoUpdate({
        target: [dailyStats.code, dailyStats.day],
        set: { clicks: sql`excluded.clicks` },
      });
  }

  return { day, deactivatedLinks: deactivated.length };
}
