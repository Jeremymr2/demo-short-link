import { describe, expect, it } from 'vitest';
import { createDatabase } from '../src/db/client';

describe('createDatabase', () => {
  it('survives the server dropping an idle connection', async () => {
    const { pool } = createDatabase('postgres://app:app@localhost:5432/shortener');

    expect(() => pool.emit('error', new Error('terminating connection'))).not.toThrow();
    await pool.end();
  });
});
