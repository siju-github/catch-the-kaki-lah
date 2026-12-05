/**
 * Repository Pattern for Catch the Kaki Lah.
 * Provides:
 * 1. InMemoryGameRepository (default when DATABASE_URL is unset so the app always runs)
 * 2. NeonGameRepository (@neondatabase/serverless with parameterized SQL queries,
 *    multi-row transactions, optimistic concurrency check on `version`, and sslmode=require validation)
 */

import { Pool, neonConfig } from '@neondatabase/serverless';
import type { MatchState } from '../engine/types.ts';

export interface StoredRoomRecord {
  match: MatchState;
  playerTokens: Record<string, string>; // playerId -> sessionToken
}

export interface GameRepository {
  readonly adapterName: 'in-memory' | 'neon-postgres';
  createRoom(record: StoredRoomRecord): Promise<void>;
  getRoomByCode(code: string): Promise<StoredRoomRecord | null>;
  updateRoom(record: StoredRoomRecord, expectedVersion: number): Promise<boolean>;
  cleanupExpiredRooms(now?: number): Promise<number>;
  verifyConnection(): Promise<{ ok: boolean; adapter: string; details: string }>;
}

export class InMemoryGameRepository implements GameRepository {
  readonly adapterName = 'in-memory' as const;
  private roomsByCode = new Map<string, StoredRoomRecord>();

  async createRoom(record: StoredRoomRecord): Promise<void> {
    const code = record.match.code.toUpperCase();
    if (this.roomsByCode.has(code)) {
      throw new Error(`Room code ${code} already exists`);
    }
    this.roomsByCode.set(code, structuredClone(record));
  }

  async getRoomByCode(code: string): Promise<StoredRoomRecord | null> {
    const record = this.roomsByCode.get(code.toUpperCase());
    if (!record) return null;
    if (record.match.expiresAt < Date.now()) {
      this.roomsByCode.delete(code.toUpperCase());
      return null;
    }
    return structuredClone(record);
  }

  async updateRoom(record: StoredRoomRecord, expectedVersion: number): Promise<boolean> {
    const code = record.match.code.toUpperCase();
    const existing = this.roomsByCode.get(code);
    if (!existing) return false;
    if (existing.match.version !== expectedVersion) {
      return false; // Optimistic concurrency conflict
    }
    this.roomsByCode.set(code, structuredClone(record));
    return true;
  }

  async cleanupExpiredRooms(now: number = Date.now()): Promise<number> {
    let removed = 0;
    for (const [code, rec] of this.roomsByCode.entries()) {
      if (rec.match.expiresAt < now) {
        this.roomsByCode.delete(code);
        removed++;
      }
    }
    return removed;
  }

  async verifyConnection(): Promise<{ ok: boolean; adapter: string; details: string }> {
    return {
      ok: true,
      adapter: this.adapterName,
      details: `In-memory repository active (${this.roomsByCode.size} active rooms). Set DATABASE_URL in .env to enable Neon Postgres persistence.`,
    };
  }
}

/**
 * Ensures connection string includes sslmode=require for Neon pooled connections.
 */
export function ensureNeonSslConnectionString(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('postgres://') && !trimmed.startsWith('postgresql://')) {
    throw new Error('DATABASE_URL must start with postgres:// or postgresql://');
  }
  const url = new URL(trimmed);
  if (!url.searchParams.has('sslmode')) {
    url.searchParams.set('sslmode', 'require');
  }
  return url.toString();
}

export class NeonGameRepository implements GameRepository {
  readonly adapterName = 'neon-postgres' as const;
  private pool: Pool;

  constructor(databaseUrl: string) {
    neonConfig.pipelineConnect = false;
    const connectionString = ensureNeonSslConnectionString(databaseUrl);
    this.pool = new Pool({ connectionString, max: 5 });
  }

  async createRoom(record: StoredRoomRecord): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { match, playerTokens } = record;

      await client.query(
        `INSERT INTO rooms (
          id, code, host_id, role_pack, singlish_enabled, target_rounds,
          current_round, status, seed, version, state_snapshot,
          created_at, updated_at, expires_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb,
          to_timestamp($12 / 1000.0), to_timestamp($13 / 1000.0), to_timestamp($14 / 1000.0))`,
        [
          match.id,
          match.code.toUpperCase(),
          match.hostId,
          match.rolePack,
          match.singlishEnabled,
          match.targetRounds,
          match.currentRound,
          match.status,
          match.seed,
          match.version,
          JSON.stringify(record),
          match.createdAt,
          match.updatedAt,
          match.expiresAt,
        ]
      );

      for (const player of match.players) {
        await client.query(
          `INSERT INTO players (
            id, room_id, name, is_bot, bot_difficulty, seat_order,
            session_token, connected, total_score
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            player.id,
            match.id,
            player.name,
            player.isBot,
            player.botDifficulty,
            player.seatOrder,
            playerTokens[player.id] ?? null,
            player.connected,
            player.totalScore,
          ]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getRoomByCode(code: string): Promise<StoredRoomRecord | null> {
    const res = await this.pool.query(
      `SELECT state_snapshot, expires_at
       FROM rooms
       WHERE code = $1 AND expires_at > NOW()
       LIMIT 1`,
      [code.toUpperCase()]
    );
    if (res.rowCount === 0) return null;
    return res.rows[0].state_snapshot as StoredRoomRecord;
  }

  async updateRoom(record: StoredRoomRecord, expectedVersion: number): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { match, playerTokens } = record;

      const updateRes = await client.query(
        `UPDATE rooms
         SET current_round = $1,
             status = $2,
             role_pack = $3,
             singlish_enabled = $4,
             target_rounds = $5,
             version = $6,
             state_snapshot = $7::jsonb,
             updated_at = to_timestamp($8 / 1000.0)
         WHERE id = $9 AND version = $10`,
        [
          match.currentRound,
          match.status,
          match.rolePack,
          match.singlishEnabled,
          match.targetRounds,
          match.version,
          JSON.stringify(record),
          match.updatedAt,
          match.id,
          expectedVersion,
        ]
      );

      if (updateRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return false;
      }

      for (const player of match.players) {
        await client.query(
          `INSERT INTO players (
            id, room_id, name, is_bot, bot_difficulty, seat_order,
            session_token, connected, total_score
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (room_id, seat_order) DO UPDATE SET
            id = EXCLUDED.id,
            name = EXCLUDED.name,
            is_bot = EXCLUDED.is_bot,
            bot_difficulty = EXCLUDED.bot_difficulty,
            session_token = EXCLUDED.session_token,
            connected = EXCLUDED.connected,
            total_score = EXCLUDED.total_score`,
          [
            player.id,
            match.id,
            player.name,
            player.isBot,
            player.botDifficulty,
            player.seatOrder,
            playerTokens[player.id] ?? null,
            player.connected,
            player.totalScore,
          ]
        );
      }

      if (match.currentRoundState) {
        const r = match.currentRoundState;
        const roundId = `${match.id}_r${r.roundNumber}`;

        await client.query(
          `INSERT INTO rounds (
            id, room_id, round_number, phase, inspector_id, thief_id,
            accused_id, outcome, points_stolen, started_at, accusation_deadline, ended_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            to_timestamp($10 / 1000.0),
            CASE WHEN $11::bigint IS NOT NULL THEN to_timestamp($11::bigint / 1000.0) ELSE NULL END,
            CASE WHEN $12::bigint IS NOT NULL THEN to_timestamp($12::bigint / 1000.0) ELSE NULL END
          )
          ON CONFLICT (room_id, round_number) DO UPDATE SET
            phase = EXCLUDED.phase,
            accused_id = EXCLUDED.accused_id,
            outcome = EXCLUDED.outcome,
            points_stolen = EXCLUDED.points_stolen,
            accusation_deadline = EXCLUDED.accusation_deadline,
            ended_at = EXCLUDED.ended_at`,
          [
            roundId,
            match.id,
            r.roundNumber,
            r.phase,
            r.inspectorId,
            r.thiefId,
            r.accusedId,
            r.outcome,
            r.pointsStolen,
            r.startedAt,
            r.accusationDeadline,
            r.endedAt,
          ]
        );

        for (const assignment of Object.values(r.assignments)) {
          await client.query(
            `INSERT INTO round_roles (round_id, player_id, role_key, points_awarded)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (round_id, player_id) DO UPDATE SET
               points_awarded = EXCLUDED.points_awarded`,
            [roundId, assignment.playerId, assignment.roleKey, assignment.pointsAwarded]
          );
        }
      }

      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async cleanupExpiredRooms(): Promise<number> {
    const res = await this.pool.query(
      `DELETE FROM rooms WHERE expires_at < NOW()`
    );
    return res.rowCount ?? 0;
  }

  async verifyConnection(): Promise<{ ok: boolean; adapter: string; details: string }> {
    const res = await this.pool.query(
      `SELECT current_database() AS db, NOW() AS server_time`
    );
    return {
      ok: true,
      adapter: this.adapterName,
      details: `Connected to Neon Postgres database "${res.rows[0].db}" at ${res.rows[0].server_time}`,
    };
  }
}

let singletonRepo: GameRepository | null = null;

export function getGameRepository(): GameRepository {
  if (singletonRepo) return singletonRepo;
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl && (dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://'))) {
    singletonRepo = new NeonGameRepository(dbUrl);
  } else {
    singletonRepo = new InMemoryGameRepository();
  }
  return singletonRepo;
}
