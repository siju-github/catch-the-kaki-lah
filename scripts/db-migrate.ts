/**
 * Plain SQL Migration Runner (`npm run db:migrate`).
 * Reads DATABASE_URL server-side only from `.env` and applies `migrations/001_init.sql`.
 */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from '@neondatabase/serverless';
import { ensureNeonSslConnectionString } from '../src/server/repository';

async function runMigrations() {
  const rawUrl = process.env.DATABASE_URL?.trim();
  const migrationPath = path.resolve(process.cwd(), 'migrations/001_init.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');

  if (!rawUrl) {
    console.log(
      '[db:migrate] DATABASE_URL is not set in .env. Skipping remote Neon migration (app runs with InMemoryGameRepository by default).'
    );
    console.log(`[db:migrate] Verified SQL migration file exists at ${migrationPath} (${sql.length} bytes).`);
    return;
  }

  const connectionString = ensureNeonSslConnectionString(rawUrl);
  const pool = new Pool({ connectionString, max: 1 });
  try {
    console.log('[db:migrate] Applying migrations/001_init.sql to Neon Postgres...');
    await pool.query(sql);
    console.log('[db:migrate] Migration 001_init.sql applied successfully.');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error('[db:migrate] Migration failed:', err);
  process.exit(1);
});
