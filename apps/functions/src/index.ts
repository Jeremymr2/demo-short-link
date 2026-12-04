import { app, type InvocationContext, type Timer } from '@azure/functions';
import { createDatabase, requireEnv } from '@url-shortener/shared';
import { runNightlyMaintenance } from './nightly-maintenance';

let database: ReturnType<typeof createDatabase> | undefined;

app.timer('nightlyMaintenance', {
  // Every day at 03:00 UTC.
  schedule: '0 0 3 * * *',
  handler: async (_timer: Timer, context: InvocationContext) => {
    // Created on first use and reused across invocations of the same instance.
    database ??= createDatabase(requireEnv('DATABASE_URL'));
    const result = await runNightlyMaintenance(database.db, new Date());
    context.log('Nightly maintenance finished', JSON.stringify(result));
  },
});
