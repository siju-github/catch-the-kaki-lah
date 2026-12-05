-- ============================================================================
-- Catch the Kaki Lah — Plain SQL Schema Migration (001_init.sql)
-- Target: Neon Serverless PostgreSQL (pooled connection with sslmode=require)
-- ============================================================================

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  code VARCHAR(5) NOT NULL UNIQUE CHECK (code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$'),
  host_id TEXT NOT NULL,
  role_pack TEXT NOT NULL DEFAULT 'singapore_heist' CHECK (role_pack IN ('singapore_heist', 'classic_heritage')),
  singlish_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  target_rounds INTEGER NOT NULL DEFAULT 5 CHECK (target_rounds IN (5, 10)),
  current_round INTEGER NOT NULL DEFAULT 0 CHECK (current_round >= 0 AND current_round <= 10),
  status TEXT NOT NULL DEFAULT 'LOBBY' CHECK (status IN ('LOBBY', 'IN_PROGRESS', 'COMPLETED')),
  seed BIGINT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  state_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_expires_at ON rooms(expires_at);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  name VARCHAR(32) NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  bot_difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (bot_difficulty IN ('easy', 'medium', 'hard')),
  seat_order INTEGER NOT NULL CHECK (seat_order >= 0 AND seat_order <= 4),
  session_token TEXT,
  connected BOOLEAN NOT NULL DEFAULT TRUE,
  total_score INTEGER NOT NULL DEFAULT 0,
  UNIQUE (room_id, seat_order)
);

CREATE INDEX IF NOT EXISTS idx_players_room_id ON players(room_id);

CREATE TABLE IF NOT EXISTS rounds (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number >= 1 AND round_number <= 10),
  phase TEXT NOT NULL CHECK (phase IN ('LOBBY', 'DRAW', 'INSPECTOR_REVEAL', 'ACCUSATION', 'RESOLUTION', 'ROUND_SUMMARY', 'MATCH_END')),
  inspector_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  thief_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  accused_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('CAUGHT', 'ESCAPED_WRONG', 'ESCAPED_TIMEOUT')),
  points_stolen INTEGER NOT NULL DEFAULT 0 CHECK (points_stolen IN (0, 500)),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accusation_deadline TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  UNIQUE (room_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_rounds_room_id ON rounds(room_id);

CREATE TABLE IF NOT EXISTS round_roles (
  round_id TEXT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL CHECK (role_key IN ('authority_high', 'authority_mid', 'inspector', 'thief')),
  points_awarded INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (round_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_round_roles_round_id ON round_roles(round_id);
CREATE INDEX IF NOT EXISTS idx_round_roles_player_id ON round_roles(player_id);
