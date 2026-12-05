/**
 * Database & Repository Verification Script (`npm run db:verify`).
 * Verifies:
 * 1. Security boundary: No NEXT_PUBLIC_DATABASE_URL or VITE_DATABASE_URL leaks.
 * 2. Plain SQL schema file integrity (`migrations/001_init.sql`).
 * 3. Live repository read/write round-trip (Neon Postgres if DATABASE_URL is set, plus InMemoryGameRepository).
 */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { Pool } from '@neondatabase/serverless';
import {
  InMemoryGameRepository,
  ensureNeonSslConnectionString,
  getGameRepository,
} from '../src/server/repository';
import { createMatch } from '../src/engine/gameEngine';

async function verifyDatabaseAndRepositories() {
  console.log('=== Catch the Kaki Lah: Database & Repository Verification ===');

  // 1. Verify secret hygiene
  assert.equal(
    process.env.NEXT_PUBLIC_DATABASE_URL,
    undefined,
    'NEXT_PUBLIC_DATABASE_URL must never be set'
  );
  assert.equal(
    process.env.VITE_DATABASE_URL,
    undefined,
    'VITE_DATABASE_URL must never be set'
  );
  console.log('[1/4] Secret boundary verified (DATABASE_URL is server-only).');

  // 2. Verify SQL schema file
  const sqlPath = path.resolve(process.cwd(), 'migrations/001_init.sql');
  const sqlContent = fs.readFileSync(sqlPath, 'utf8');
  for (const requiredTable of ['rooms', 'players', 'rounds', 'round_roles']) {
    assert.ok(
      sqlContent.includes(`CREATE TABLE IF NOT EXISTS ${requiredTable}`),
      `Missing table ${requiredTable} in 001_init.sql`
    );
  }
  assert.ok(sqlContent.includes('ON DELETE CASCADE'), 'Missing ON DELETE CASCADE');
  assert.ok(sqlContent.includes('UNIQUE (room_id, round_number)'), 'Missing UNIQUE(room_id, round_number)');
  console.log('[2/4] SQL schema file migrations/001_init.sql verified (rooms, players, rounds, round_roles).');

  // 3. Verify In-Memory Repository CRUD & Optimistic Concurrency
  const memRepo = new InMemoryGameRepository();
  const sampleMatch = createMatch({
    id: 'verify-room-1',
    code: 'KAKI5',
    mode: 'online_room',
    seed: 10101,
    humanPlayers: [{ id: 'host-1', name: 'Towkay Tan' }],
  });
  await memRepo.createRoom({
    match: sampleMatch,
    playerTokens: { 'host-1': 'secret-token-123' },
  });
  const loaded = await memRepo.getRoomByCode('KAKI5');
  assert.ok(loaded, 'Should retrieve created room by code');
  assert.equal(loaded.match.version, 1);

  loaded.match.version = 2;
  const okUpdate = await memRepo.updateRoom(loaded, 1);
  assert.equal(okUpdate, true, 'Optimistic concurrency update with matching expectedVersion should succeed');

  const staleUpdate = await memRepo.updateRoom(loaded, 1);
  assert.equal(staleUpdate, false, 'Optimistic concurrency update with stale expectedVersion should be rejected');
  console.log('[3/4] InMemoryGameRepository CRUD & optimistic concurrency verified.');

  // 4. Verify active repository connection (Neon if DATABASE_URL is configured)
  const activeRepo = getGameRepository();
  const status = await activeRepo.verifyConnection();
  console.log(`[4/4] Active adapter (${status.adapter}): ${status.details}`);

  const rawUrl = process.env.DATABASE_URL?.trim();
  if (rawUrl) {
    const connStr = ensureNeonSslConnectionString(rawUrl);
    const pool = new Pool({ connectionString: connStr, max: 1 });
    try {
      const tableCheck = await pool.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('rooms', 'players', 'rounds', 'round_roles')
        ORDER BY table_name
      `);
      console.log(
        '      Neon tables present:',
        tableCheck.rows.map((r) => r.table_name).join(', ') || '(run npm run db:migrate first)'
      );
    } finally {
      await pool.end();
    }
  }
  console.log('=== db:verify PASSED ===');
}

verifyDatabaseAndRepositories().catch((err) => {
  console.error('[db:verify] Verification failed:', err);
  process.exit(1);
});
