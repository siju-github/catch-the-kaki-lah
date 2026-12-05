/**
 * Authoritative Full-Stack Server for Catch the Kaki Lah.
 * - Mounts API routes under `/api/*` with `zod` input validation
 * - Enforces rate limiting on room creation and join
 * - Sanitizes and profanity-filters player names
 * - Issues anonymous player tokens in `HttpOnly; Secure; SameSite=None; Partitioned` cookies
 *   (plus returns token for memory-only `X-Player-Token` header in sandboxed iframes)
 * - Verifies custom `X-Requested-With` header on state-mutating POST requests
 * - Enforces server-side 45s accusation deadline and zero hidden-role leaks prior to RESOLUTION
 */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  DEFAULT_BOT_NAMES,
  advanceNextRoundOrEndMatch,
  advanceToRoundSummary,
  beginAccusationPhase,
  chooseBotInspectorSuspect,
  createMatch,
  createSeededRng,
  forceRoundOutcome,
  generateBalancedSchedule,
  generateRoomCode,
  markPlayerChitDrawn,
  resolveAccusation,
  sanitizeMatchForClient,
  selectSuspect,
  startMatch,
} from './src/engine/gameEngine.ts';
import { getGameRepository } from './src/server/repository.ts';
import type { StoredRoomRecord } from './src/server/repository.ts';

const PORT = Number(process.env.PORT) || 3000;
const COOKIE_NAME = 'kaki_session_token';

/** Basic profanity blocklist & name sanitizer */
const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'cunt',
  'dick',
  'bastard',
  'slur',
];

export function sanitizePlayerName(rawName: string): string {
  // Strip HTML tags and control characters, collapse whitespace
  let cleaned = rawName
    .replace(/[<>"'`&]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);

  if (!cleaned) {
    cleaned = 'Kopitiam Regular';
  }

  const lower = cleaned.toLowerCase();
  for (const word of BLOCKED_WORDS) {
    if (lower.includes(word)) {
      return 'Kaki Player';
    }
  }
  return cleaned;
}

/** Simple in-memory sliding-window rate limiter per IP */
const rateLimitBuckets = new Map<string, number[]>();
function checkRateLimit(ip: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitBuckets.set(ip, timestamps);
  return true;
}

/** Cookie parser helper */
function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const out: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}

/** Emits HttpOnly cookie safe for iframe & standard browsers */
function setPlayerCookie(res: Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=7200`
  );
}

/** Resolves caller's session token from HttpOnly cookie or X-Player-Token memory header */
function getCallerToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return cookies[COOKIE_NAME];
  }
  const headerToken = req.headers['x-player-token'];
  if (typeof headerToken === 'string' && headerToken.trim().length > 0) {
    return headerToken.trim();
  }
  return null;
}

/** Resolves playerId from StoredRoomRecord using session token */
function resolvePlayerIdByToken(record: StoredRoomRecord, token: string | null): string | null {
  if (!token) return null;
  for (const [playerId, storedToken] of Object.entries(record.playerTokens)) {
    if (storedToken === token) {
      return playerId;
    }
  }
  return null;
}

/**
 * Authoritative tick check:
 * - If round is in ACCUSATION and server deadline has passed -> auto-resolve ESCAPED_TIMEOUT
 * - If round is in ACCUSATION and Inspector is a bot (or disconnected human taken over by bot) -> bot locks in accusation after 3.5 seconds
 */
function advanceAuthoritativeTimersIfNeeded(record: StoredRoomRecord, now: number = Date.now()): boolean {
  let match = record.match;
  const round = match.currentRoundState;
  if (!round) return false;

  if (round.phase === 'ACCUSATION') {
    if (round.accusationDeadline !== null && now >= round.accusationDeadline) {
      record.match = resolveAccusation(match, {
        accusedId: null,
        isTimeout: true,
        now,
      });
      return true;
    }

    const inspector = match.players.find((p) => p.id === round.inspectorId);
    const elapsedSinceAccusationStart =
      round.accusationDeadline !== null
        ? 45_000 - (round.accusationDeadline - now)
        : 0;

    if (inspector && (inspector.isBot || !inspector.connected) && elapsedSinceAccusationStart >= 3000) {
      const suspectId = chooseBotInspectorSuspect(
        round,
        inspector.botDifficulty,
        match.seed
      );
      record.match = resolveAccusation(match, {
        accusedId: suspectId,
        isTimeout: false,
        now,
      });
      return true;
    }
  }

  return false;
}

/** Zod Validation Schemas */
const CreateRoomSchema = z.object({
  playerName: z.string().min(1).max(32),
  rolePack: z.enum(['singapore_heist', 'classic_heritage']).default('singapore_heist'),
  singlishEnabled: z.boolean().default(true),
  targetRounds: z.union([z.literal(5), z.literal(10)]).default(5),
  botDifficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  seed: z.number().int().positive().optional(),
});

const JoinRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/, 'Invalid 5-character room code'),
  playerName: z.string().min(1).max(32),
});

const RoomActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('UPDATE_SETTINGS'),
    rolePack: z.enum(['singapore_heist', 'classic_heritage']).optional(),
    singlishEnabled: z.boolean().optional(),
    targetRounds: z.union([z.literal(5), z.literal(10)]).optional(),
  }),
  z.object({
    action: z.literal('START_MATCH'),
  }),
  z.object({
    action: z.literal('DRAW_CHIT'),
  }),
  z.object({
    action: z.literal('BEGIN_ACCUSATION'),
  }),
  z.object({
    action: z.literal('SELECT_SUSPECT'),
    suspectId: z.string().min(1),
  }),
  z.object({
    action: z.literal('LOCK_ACCUSATION'),
    suspectId: z.string().min(1),
  }),
  z.object({
    action: z.literal('ADVANCE_PHASE'),
  }),
  z.object({
    action: z.literal('REMATCH'),
  }),
  z.object({
    action: z.literal('DISCONNECT_BOT_TAKEOVER'),
  }),
  z.object({
    action: z.literal('DEV_FORCE_OUTCOME'),
    outcomeMode: z.enum(['RIGHT', 'WRONG', 'TIMEOUT']),
  }),
  z.object({
    action: z.literal('DEV_SKIP_TIMER'),
  }),
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  const repo = getGameRepository();

  // CSRF / Origin check on state-mutating API calls
  const requireRequestedWith = (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers['x-requested-with'];
    if (header !== 'CatchTheKakiLah') {
      res.status(403).json({ error: 'Missing required X-Requested-With security header' });
      return;
    }
    next();
  };

  // Health & Adapter status endpoint
  app.get('/api/health', async (_req, res) => {
    const status = await repo.verifyConnection();
    res.json(status);
  });

  // POST /api/rooms — Create a new 5-player Online Room
  app.post('/api/rooms', requireRequestedWith, async (req, res) => {
    try {
      const ip = req.ip || 'local';
      if (!checkRateLimit(`create:${ip}`, 15, 60_000)) {
        res.status(429).json({ error: 'Too many rooms created. Please wait a minute lah!' });
        return;
      }

      const parsed = CreateRoomSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
        return;
      }

      const { playerName, rolePack, singlishEnabled, targetRounds, botDifficulty, seed } =
        parsed.data;
      const cleanName = sanitizePlayerName(playerName);
      const now = Date.now();
      const matchSeed = seed ?? ((now ^ crypto.randomInt(1, 0x7fffffff)) & 0x7fffffff);
      const rng = createSeededRng(matchSeed);

      await repo.cleanupExpiredRooms(now);

      // Generate collision-safe 5-character code
      let code = generateRoomCode(rng);
      for (let attempt = 0; attempt < 15; attempt++) {
        const existing = await repo.getRoomByCode(code);
        if (!existing) break;
        code = generateRoomCode(rng);
      }

      const hostId = `player_${crypto.randomUUID().slice(0, 8)}`;
      const sessionToken = crypto.randomBytes(24).toString('hex');

      const match = createMatch({
        id: `room_${crypto.randomUUID()}`,
        code,
        mode: 'online_room',
        rolePack,
        singlishEnabled,
        targetRounds,
        botDifficulty,
        seed: matchSeed,
        now,
        humanPlayers: [{ id: hostId, name: cleanName }],
      });

      const record: StoredRoomRecord = {
        match,
        playerTokens: { [hostId]: sessionToken },
      };

      await repo.createRoom(record);
      setPlayerCookie(res, sessionToken);

      res.status(201).json({
        sessionToken,
        view: sanitizeMatchForClient(match, hostId),
      });
    } catch (err) {
      console.error('Error creating room:', err);
      res.status(500).json({ error: 'Failed to create online room' });
    }
  });

  // POST /api/rooms/join — Join an existing Online Room (or reconnect via cookie/token)
  app.post('/api/rooms/join', requireRequestedWith, async (req, res) => {
    try {
      const ip = req.ip || 'local';
      if (!checkRateLimit(`join:${ip}`, 25, 60_000)) {
        res.status(429).json({ error: 'Too many join attempts. Please slow down lah!' });
        return;
      }

      const parsed = JoinRoomSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room code' });
        return;
      }

      const { code, playerName } = parsed.data;
      const cleanName = sanitizePlayerName(playerName);
      const record = await repo.getRoomByCode(code);

      if (!record) {
        res.status(404).json({ error: `Room ${code} not found or expired.` });
        return;
      }

      const callerToken = getCallerToken(req);
      const existingPlayerId = resolvePlayerIdByToken(record, callerToken);

      // Reconnect existing player
      if (existingPlayerId) {
        const expectedVersion = record.match.version;
        record.match.players = record.match.players.map((p) =>
          p.id === existingPlayerId
            ? { ...p, name: cleanName, isBot: false, connected: true }
            : p
        );
        record.match.version += 1;
        record.match.updatedAt = Date.now();
        await repo.updateRoom(record, expectedVersion);

        res.json({
          sessionToken: callerToken,
          view: sanitizeMatchForClient(record.match, existingPlayerId),
        });
        return;
      }

      // Replace first available bot seat in LOBBY (or take over a bot seat mid-match)
      const botSeatIndex = record.match.players.findIndex((p) => p.isBot);
      if (botSeatIndex === -1) {
        res.status(409).json({ error: 'This kopitiam table is already full (5/5 human players)!' });
        return;
      }

      const expectedVersion = record.match.version;
      const targetPlayer = record.match.players[botSeatIndex];
      const sessionToken = crypto.randomBytes(24).toString('hex');

      // Keep same player ID so existing schedule/round references stay intact
      record.match.players[botSeatIndex] = {
        ...targetPlayer,
        name: cleanName,
        isBot: false,
        connected: true,
      };
      record.playerTokens[targetPlayer.id] = sessionToken;
      record.match.version += 1;
      record.match.updatedAt = Date.now();

      const updated = await repo.updateRoom(record, expectedVersion);
      if (!updated) {
        res.status(409).json({ error: 'Room updated concurrently, please try joining again.' });
        return;
      }

      setPlayerCookie(res, sessionToken);
      res.json({
        sessionToken,
        view: sanitizeMatchForClient(record.match, targetPlayer.id),
      });
    } catch (err) {
      console.error('Error joining room:', err);
      res.status(500).json({ error: 'Failed to join room' });
    }
  });

  // GET /api/rooms/:code — Versioned polling endpoint returning sanitized view (zero hidden-role leaks)
  app.get('/api/rooms/:code', async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      const record = await repo.getRoomByCode(code);
      if (!record) {
        res.status(404).json({ error: 'Room not found or expired' });
        return;
      }

      const expectedVersion = record.match.version;
      const timerChanged = advanceAuthoritativeTimersIfNeeded(record, Date.now());
      if (timerChanged) {
        await repo.updateRoom(record, expectedVersion);
      }

      const callerToken = getCallerToken(req);
      const viewerId = resolvePlayerIdByToken(record, callerToken);

      res.json({
        view: sanitizeMatchForClient(record.match, viewerId),
      });
    } catch (err) {
      console.error('Error fetching room:', err);
      res.status(500).json({ error: 'Failed to fetch room state' });
    }
  });

  // POST /api/rooms/:code/action — Idempotent authoritative actions
  app.post('/api/rooms/:code/action', requireRequestedWith, async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      const record = await repo.getRoomByCode(code);
      if (!record) {
        res.status(404).json({ error: 'Room not found or expired' });
        return;
      }

      const parsed = RoomActionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid action payload' });
        return;
      }

      const callerToken = getCallerToken(req);
      const callerPlayerId = resolvePlayerIdByToken(record, callerToken);
      if (!callerPlayerId) {
        res.status(401).json({ error: 'Not authenticated as a seated player in this room' });
        return;
      }

      const expectedVersion = record.match.version;
      const now = Date.now();
      const actionData = parsed.data;
      let match = record.match;

      // First advance any expired timers
      advanceAuthoritativeTimersIfNeeded(record, now);
      match = record.match;

      switch (actionData.action) {
        case 'UPDATE_SETTINGS': {
          if (match.status !== 'LOBBY') {
            res.status(400).json({ error: 'Settings can only be changed in the lobby' });
            return;
          }
          const nextTargetRounds = actionData.targetRounds ?? match.targetRounds;
          match = {
            ...match,
            rolePack: actionData.rolePack ?? match.rolePack,
            singlishEnabled: actionData.singlishEnabled ?? match.singlishEnabled,
            targetRounds: nextTargetRounds,
            schedule:
              nextTargetRounds !== match.targetRounds
                ? generateBalancedSchedule(nextTargetRounds, match.seed)
                : match.schedule,
            version: match.version + 1,
            updatedAt: now,
          };
          break;
        }

        case 'START_MATCH': {
          if (match.status === 'LOBBY') {
            match = startMatch(match, now);
          }
          break;
        }

        case 'DRAW_CHIT': {
          match = markPlayerChitDrawn(match, callerPlayerId, now);
          break;
        }

        case 'BEGIN_ACCUSATION': {
          if (
            match.currentRoundState &&
            (match.currentRoundState.phase === 'INSPECTOR_REVEAL' ||
              match.currentRoundState.phase === 'DRAW')
          ) {
            match = beginAccusationPhase(match, now);
          }
          break;
        }

        case 'SELECT_SUSPECT': {
          if (
            match.currentRoundState?.phase === 'ACCUSATION' &&
            match.currentRoundState.inspectorId === callerPlayerId
          ) {
            match = selectSuspect(match, callerPlayerId, actionData.suspectId, now);
          }
          break;
        }

        case 'LOCK_ACCUSATION': {
          if (
            match.currentRoundState?.phase === 'ACCUSATION' &&
            match.currentRoundState.inspectorId === callerPlayerId
          ) {
            match = resolveAccusation(match, {
              accusedId: actionData.suspectId,
              isTimeout: false,
              now,
            });
          }
          break;
        }

        case 'ADVANCE_PHASE': {
          const phase = match.currentRoundState?.phase;
          if (phase === 'RESOLUTION') {
            match = advanceToRoundSummary(match, now);
          } else if (phase === 'ROUND_SUMMARY') {
            match = advanceNextRoundOrEndMatch(match, now);
          }
          break;
        }

        case 'REMATCH': {
          const newSeed = (match.seed + 104729) & 0x7fffffff;
          match = {
            ...match,
            status: 'LOBBY',
            currentRound: 0,
            seed: newSeed,
            schedule: generateBalancedSchedule(match.targetRounds, newSeed),
            currentRoundState: null,
            roundHistory: [],
            players: match.players.map((p) => ({
              ...p,
              totalScore: 0,
              hasDrawnChit: p.isBot,
            })),
            version: match.version + 1,
            updatedAt: now,
          };
          match = startMatch(match, now);
          break;
        }

        case 'DISCONNECT_BOT_TAKEOVER': {
          const seatIdx = match.players.findIndex((p) => p.id === callerPlayerId);
          if (seatIdx !== -1) {
            match.players[seatIdx] = {
              ...match.players[seatIdx],
              isBot: true,
              connected: false,
              name: DEFAULT_BOT_NAMES[seatIdx % DEFAULT_BOT_NAMES.length],
              hasDrawnChit: true,
            };
            match.version += 1;
            match.updatedAt = now;
            if (match.currentRoundState?.phase === 'DRAW') {
              match = markPlayerChitDrawn(match, callerPlayerId, now);
            }
          }
          break;
        }

        case 'DEV_FORCE_OUTCOME': {
          if (process.env.NODE_ENV === 'production') {
            res.status(403).json({ error: 'Dev panel disabled in production' });
            return;
          }
          match = forceRoundOutcome(match, actionData.outcomeMode, now);
          break;
        }

        case 'DEV_SKIP_TIMER': {
          if (process.env.NODE_ENV === 'production') {
            res.status(403).json({ error: 'Dev panel disabled in production' });
            return;
          }
          if (match.currentRoundState?.phase === 'ACCUSATION') {
            match = resolveAccusation(match, {
              accusedId: null,
              isTimeout: true,
              now,
            });
          }
          break;
        }
      }

      record.match = match;
      const saved = await repo.updateRoom(record, expectedVersion);
      if (!saved) {
        const latest = await repo.getRoomByCode(code);
        res.json({
          view: latest ? sanitizeMatchForClient(latest.match, callerPlayerId) : null,
        });
        return;
      }

      res.json({
        view: sanitizeMatchForClient(record.match, callerPlayerId),
      });
    } catch (err) {
      console.error('Error processing room action:', err);
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Action failed',
      });
    }
  });

  // Vite middleware in dev (or when dist/index.html is absent), static serving in production
  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndexPath = path.join(distPath, 'index.html');
  if (process.env.NODE_ENV === 'production' && fs.existsSync(distIndexPath)) {
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Catch the Kaki Lah server listening on http://0.0.0.0:${PORT} (${repo.adapterName})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
