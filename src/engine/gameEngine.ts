/**
 * Pure TypeScript Game Engine for Catch the Kaki Lah.
 * Zero React, DOM, or database imports.
 * Implements:
 * - Seeded PRNG (mulberry32)
 * - Balanced 5-round block rotation (each seat is Inspector & Kaki once per 5 rounds)
 * - Strict phase state machine:
 *   LOBBY -> DRAW -> INSPECTOR_REVEAL -> ACCUSATION -> RESOLUTION -> ROUND_SUMMARY -> MATCH_END
 * - Single tunable constant AUTHORITY_CASE_CRACKED_BONUS = 100
 * - Configurable probabilistic bot "tells" and bot Inspector deduction
 * - Tie-break standings and end-of-match awards (Sharpest Cop, Master Kaki, Blur Sotong)
 * - Payload sanitization so hidden roles are never leaked before RESOLUTION
 */

import { pickBanterLine } from './banter.ts';
import type {
  BotDifficulty,
  ForceOutcomeMode,
  GameMode,
  GamePhase,
  MatchAward,
  MatchState,
  PlannedRoundScheduleItem,
  PlayerStanding,
  PlayerState,
  PublicPlayerRoleView,
  RoleKey,
  RolePackId,
  RoleSlotId,
  RoundOutcome,
  RoundRoleAssignment,
  RoundState,
  SanitizedClientMatchView,
  SuspectBanterCue,
} from './types.ts';

/** Single tunable constant for the "Case Cracked" authority bonus on a right guess */
export const AUTHORITY_CASE_CRACKED_BONUS = 100;

/** Default accusation timer duration in milliseconds (45 seconds) */
export const ACCUSATION_DURATION_MS = 45_000;

/** Inspector stake / Kaki steal amount */
export const INSPECTOR_STAKE_POINTS = 500;

/** Base points per role function key */
export const ROLE_BASE_POINTS: Record<RoleKey, number> = {
  authority_high: 1000,
  authority_mid: 800,
  inspector: 500,
  thief: 0,
};

/** Safe 5-character room code alphabet excluding 0, O, 1, I */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Default Singapore kopitiam bot names */
export const DEFAULT_BOT_NAMES = [
  'Uncle Lim (Bot)',
  'Auntie Daisy (Bot)',
  'Bala Kopi (Bot)',
  'Farah Teh (Bot)',
  'Ah Seng (Bot)',
];

/**
 * Deterministic seeded PRNG (Mulberry32).
 * Returns a function yielding floats in [0, 1).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic Fisher-Yates shuffle using provided PRNG.
 */
export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

/**
 * Generates a 5-character room code excluding 0, O, 1, I.
 */
export function generateRoomCode(rng: () => number, existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
      code += ROOM_CODE_ALPHABET[idx];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  throw new Error('Unable to generate unique room code after 100 attempts');
}

/**
 * Generates a balanced 5-round block schedule (or 2 blocks for 10 rounds).
 * Within every block of 5 rounds:
 * - Each of the 5 seats (0..4) is Inspector exactly once.
 * - Each of the 5 seats (0..4) is Thief (Kaki) exactly once (never the same seat as Inspector in that round).
 * - The remaining 3 seats receive authority_high_a (1000), authority_high_b (1000), and authority_mid (800).
 * - The 5 rounds in each block are shuffled so players cannot predict the sequence until round 5.
 */
export function generateBalancedSchedule(
  targetRounds: 5 | 10,
  seed: number
): PlannedRoundScheduleItem[] {
  const rng = createSeededRng(seed ^ 0x9e3779b9);
  const blocks = targetRounds === 10 ? 2 : 1;
  const schedule: PlannedRoundScheduleItem[] = [];

  for (let b = 0; b < blocks; b++) {
    // Shuffle seats [0, 1, 2, 3, 4] to form a cycle for derangement
    const cycle = shuffleWithRng([0, 1, 2, 3, 4], rng);
    // Shift by 1..4 in the shuffled cycle so thiefSeat !== inspectorSeat and every seat gets thief once
    const shift = 1 + Math.floor(rng() * 4);

    const blockRounds: Array<Record<number, { roleKey: RoleKey; slotId: RoleSlotId }>> = [];

    for (let i = 0; i < 5; i++) {
      const inspectorSeat = cycle[i];
      const thiefSeat = cycle[(i + shift) % 5];
      const remainingSeats = [0, 1, 2, 3, 4].filter(
        (s) => s !== inspectorSeat && s !== thiefSeat
      );
      const shuffledRemaining = shuffleWithRng(remainingSeats, rng);
      const authoritySlots: Array<{ roleKey: RoleKey; slotId: RoleSlotId }> = [
        { roleKey: 'authority_high', slotId: 'authority_high_a' },
        { roleKey: 'authority_high', slotId: 'authority_high_b' },
        { roleKey: 'authority_mid', slotId: 'authority_mid' },
      ];

      const seatAssignments: Record<number, { roleKey: RoleKey; slotId: RoleSlotId }> = {
        [inspectorSeat]: { roleKey: 'inspector', slotId: 'inspector' },
        [thiefSeat]: { roleKey: 'thief', slotId: 'thief' },
        [shuffledRemaining[0]]: authoritySlots[0],
        [shuffledRemaining[1]]: authoritySlots[1],
        [shuffledRemaining[2]]: authoritySlots[2],
      };

      blockRounds.push(seatAssignments);
    }

    // Shuffle the order of the 5 rounds inside this block
    const shuffledBlock = shuffleWithRng(blockRounds, rng);
    for (let r = 0; r < shuffledBlock.length; r++) {
      schedule.push({
        roundNumber: b * 5 + r + 1,
        seatAssignments: shuffledBlock[r],
      });
    }
  }

  return schedule;
}

/**
 * Generates probabilistic banter / tell cues for the 4 non-Inspector suspects.
 * Configurable by botDifficulty:
 * - easy: Kaki emits a nervous tell 70% of the time; authorities only 15%.
 * - medium: Kaki emits a nervous tell 45% of the time; authorities 25%.
 * - hard: Kaki emits a nervous tell 30% of the time; authorities 30% (maximum bluffing).
 */
export function generateSuspectBanterCues(
  players: readonly PlayerState[],
  assignments: Record<string, RoundRoleAssignment>,
  singlishEnabled: boolean,
  seed: number,
  roundNumber: number
): Record<string, SuspectBanterCue> {
  const rng = createSeededRng((seed + roundNumber * 1013) >>> 0);
  const cues: Record<string, SuspectBanterCue> = {};

  const tellProbabilityByDifficulty: Record<
    BotDifficulty,
    { thiefNervousChance: number; authorityNervousChance: number }
  > = {
    easy: { thiefNervousChance: 0.7, authorityNervousChance: 0.15 },
    medium: { thiefNervousChance: 0.45, authorityNervousChance: 0.25 },
    hard: { thiefNervousChance: 0.3, authorityNervousChance: 0.3 },
  };

  for (const player of players) {
    const assignment = assignments[player.id];
    if (!assignment || assignment.roleKey === 'inspector') {
      continue;
    }

    const isThief = assignment.roleKey === 'thief';
    const probs = tellProbabilityByDifficulty[player.botDifficulty || 'medium'];
    const roll = rng();
    const isNervous = isThief
      ? roll < probs.thiefNervousChance
      : roll < probs.authorityNervousChance;

    let moment: 'suspect_nervous_tell' | 'suspect_innocent_plea' | 'suspect_deflection';
    let tellStrength: 'subtle' | 'nervous' | 'confident';

    if (isNervous) {
      moment = 'suspect_nervous_tell';
      tellStrength = 'nervous';
    } else if (rng() < 0.5) {
      moment = 'suspect_innocent_plea';
      tellStrength = 'confident';
    } else {
      moment = 'suspect_deflection';
      tellStrength = 'subtle';
    }

    cues[player.id] = {
      playerId: player.id,
      line: pickBanterLine(moment, singlishEnabled, rng()),
      tellStrength,
      isTellingTruth: !isThief,
    };
  }

  return cues;
}

/**
 * Picks a suspect for a Bot Inspector during ACCUSATION phase.
 * Supports Dev Panel forceMode or probabilistic deduction based on botDifficulty.
 */
export function chooseBotInspectorSuspect(
  round: RoundState,
  inspectorDifficulty: BotDifficulty,
  seed: number,
  forceMode: ForceOutcomeMode = 'NONE'
): string {
  const rng = createSeededRng((seed + round.roundNumber * 7919) >>> 0);
  const suspects = Object.values(round.assignments).filter(
    (a) => a.roleKey !== 'inspector'
  );
  const thiefAssignment = suspects.find((a) => a.roleKey === 'thief');
  const authorityAssignments = suspects.filter((a) => a.roleKey !== 'thief');

  if (!thiefAssignment || authorityAssignments.length === 0) {
    throw new Error('Invalid round assignments when choosing suspect');
  }

  if (forceMode === 'FORCE_RIGHT') {
    return thiefAssignment.playerId;
  }
  if (forceMode === 'FORCE_WRONG') {
    const idx = Math.floor(rng() * authorityAssignments.length);
    return authorityAssignments[idx].playerId;
  }

  const accuracyByDifficulty: Record<BotDifficulty, number> = {
    easy: 0.3,
    medium: 0.45,
    hard: 0.65,
  };

  // Also weigh nervous tells slightly
  const nervousSuspects = suspects.filter(
    (s) => round.banterCues[s.playerId]?.tellStrength === 'nervous'
  );

  if (rng() < accuracyByDifficulty[inspectorDifficulty]) {
    return thiefAssignment.playerId;
  }

  if (nervousSuspects.length > 0 && rng() < 0.5) {
    const idx = Math.floor(rng() * nervousSuspects.length);
    return nervousSuspects[idx].playerId;
  }

  const idx = Math.floor(rng() * suspects.length);
  return suspects[idx].playerId;
}

/**
 * Creates a new match in LOBBY phase, populating up to 5 seats (filling remaining seats with bots).
 */
export function createMatch(params: {
  id: string;
  code?: string;
  mode: GameMode;
  rolePack?: RolePackId;
  singlishEnabled?: boolean;
  targetRounds?: 5 | 10;
  seed?: number;
  now?: number;
  humanPlayers: Array<{ id: string; name: string }>;
  botDifficulty?: BotDifficulty;
}): MatchState {
  const now = params.now ?? Date.now();
  const seed = params.seed ?? (now & 0x7fffffff);
  const rng = createSeededRng(seed);
  const code = params.code ?? generateRoomCode(rng);
  const rolePack = params.rolePack ?? 'singapore_heist';
  const singlishEnabled = params.singlishEnabled ?? true;
  const targetRounds = params.targetRounds ?? 5;
  const botDifficulty = params.botDifficulty ?? 'medium';

  if (params.humanPlayers.length < 1 || params.humanPlayers.length > 5) {
    throw new Error('A match must have between 1 and 5 human players');
  }

  const players: PlayerState[] = [];
  for (let i = 0; i < 5; i++) {
    if (i < params.humanPlayers.length) {
      players.push({
        id: params.humanPlayers[i].id,
        name: params.humanPlayers[i].name,
        isBot: false,
        botDifficulty,
        seatOrder: i,
        connected: true,
        totalScore: 0,
        hasDrawnChit: false,
      });
    } else {
      const botIndex = i - params.humanPlayers.length;
      players.push({
        id: `bot_seat_${i}`,
        name: DEFAULT_BOT_NAMES[botIndex % DEFAULT_BOT_NAMES.length],
        isBot: true,
        botDifficulty,
        seatOrder: i,
        connected: true,
        totalScore: 0,
        hasDrawnChit: true,
      });
    }
  }

  const schedule = generateBalancedSchedule(targetRounds, seed);

  return {
    id: params.id,
    code,
    mode: params.mode,
    hostId: players[0].id,
    rolePack,
    singlishEnabled,
    targetRounds,
    currentRound: 0,
    status: 'LOBBY',
    seed,
    version: 1,
    createdAt: now,
    updatedAt: now,
    expiresAt: now + 2 * 60 * 60 * 1000, // 2 hours
    players,
    schedule,
    currentRoundState: null,
    roundHistory: [],
    passAndPlayViewingSeat: 0,
    passAndPlayChitRevealed: false,
  };
}

/**
 * Builds a RoundState for roundNumber (1-indexed) in DRAW phase.
 */
export function buildRoundState(
  match: MatchState,
  roundNumber: number,
  now: number
): RoundState {
  const scheduleItem = match.schedule[roundNumber - 1];
  if (!scheduleItem) {
    throw new Error(`Missing schedule for round ${roundNumber}`);
  }

  const assignments: Record<string, RoundRoleAssignment> = {};
  let inspectorId = '';
  let thiefId = '';

  for (const player of match.players) {
    const assigned = scheduleItem.seatAssignments[player.seatOrder];
    if (!assigned) {
      throw new Error(`Missing seat assignment for seat ${player.seatOrder}`);
    }
    const basePoints = ROLE_BASE_POINTS[assigned.roleKey];
    assignments[player.id] = {
      playerId: player.id,
      seatOrder: player.seatOrder,
      roleKey: assigned.roleKey,
      slotId: assigned.slotId,
      basePoints,
      pointsAwarded: 0,
    };
    if (assigned.roleKey === 'inspector') {
      inspectorId = player.id;
    } else if (assigned.roleKey === 'thief') {
      thiefId = player.id;
    }
  }

  const banterCues = generateSuspectBanterCues(
    match.players,
    assignments,
    match.singlishEnabled,
    match.seed,
    roundNumber
  );

  return {
    roundNumber,
    phase: 'DRAW',
    inspectorId,
    thiefId,
    selectedSuspectId: null,
    accusedId: null,
    outcome: null,
    pointsStolen: 0,
    startedAt: now,
    accusationDeadline: null,
    endedAt: null,
    assignments,
    banterCues,
    resolutionHeadline: null,
  };
}

/**
 * Transitions from LOBBY -> DRAW (Round 1).
 */
export function startMatch(match: MatchState, now: number = Date.now()): MatchState {
  if (match.status !== 'LOBBY') {
    throw new Error(`Cannot start match from status ${match.status}`);
  }
  if (match.players.length !== 5) {
    throw new Error('Match requires exactly 5 seated players (humans + bots)');
  }

  const resetPlayers = match.players.map((p) => ({
    ...p,
    totalScore: 0,
    hasDrawnChit: p.isBot,
  }));

  const updatedMatch: MatchState = {
    ...match,
    status: 'IN_PROGRESS',
    currentRound: 1,
    players: resetPlayers,
    roundHistory: [],
    passAndPlayViewingSeat: 0,
    passAndPlayChitRevealed: false,
    version: match.version + 1,
    updatedAt: now,
    currentRoundState: null,
  };

  updatedMatch.currentRoundState = buildRoundState(updatedMatch, 1, now);
  return updatedMatch;
}

/**
 * Marks a player's chit as drawn during DRAW phase.
 * When all human players have drawn (or when advanceToInspectorReveal is called),
 * transitions DRAW -> INSPECTOR_REVEAL.
 */
export function markPlayerChitDrawn(
  match: MatchState,
  playerId: string,
  now: number = Date.now()
): MatchState {
  const round = match.currentRoundState;
  if (!round || round.phase !== 'DRAW') {
    return match; // Idempotent if already past DRAW
  }

  const players = match.players.map((p) =>
    p.id === playerId ? { ...p, hasDrawnChit: true } : p
  );

  const allDrawn = players.every((p) => p.hasDrawnChit || p.isBot);

  if (!allDrawn) {
    return {
      ...match,
      players,
      version: match.version + 1,
      updatedAt: now,
    };
  }

  return {
    ...match,
    players,
    currentRoundState: {
      ...round,
      phase: 'INSPECTOR_REVEAL',
    },
    version: match.version + 1,
    updatedAt: now,
  };
}

/**
 * Transitions INSPECTOR_REVEAL -> ACCUSATION and sets the 45-second server-side deadline.
 */
export function beginAccusationPhase(
  match: MatchState,
  now: number = Date.now(),
  durationMs: number = ACCUSATION_DURATION_MS
): MatchState {
  const round = match.currentRoundState;
  if (!round) {
    throw new Error('No active round');
  }
  if (round.phase === 'ACCUSATION') {
    return match; // Idempotent
  }
  if (round.phase !== 'INSPECTOR_REVEAL' && round.phase !== 'DRAW') {
    throw new Error(`Cannot enter ACCUSATION from phase ${round.phase}`);
  }

  return {
    ...match,
    players: match.players.map((p) => ({ ...p, hasDrawnChit: true })),
    currentRoundState: {
      ...round,
      phase: 'ACCUSATION',
      accusationDeadline: now + durationMs,
    },
    version: match.version + 1,
    updatedAt: now,
  };
}

/**
 * Inspector selects (or changes selection of) a suspect before locking in during ACCUSATION.
 */
export function selectSuspect(
  match: MatchState,
  inspectorId: string,
  suspectId: string,
  now: number = Date.now()
): MatchState {
  const round = match.currentRoundState;
  if (!round || round.phase !== 'ACCUSATION') {
    throw new Error('Can only select a suspect during ACCUSATION phase');
  }
  if (round.inspectorId !== inspectorId) {
    throw new Error('Only the current Inspector can select a suspect');
  }
  if (suspectId === round.inspectorId) {
    throw new Error('Inspector cannot accuse themselves');
  }
  if (!round.assignments[suspectId]) {
    throw new Error('Selected suspect is not a valid player in this round');
  }

  return {
    ...match,
    currentRoundState: {
      ...round,
      selectedSuspectId: suspectId,
    },
    version: match.version + 1,
    updatedAt: now,
  };
}

/**
 * Calculates points awarded for every role given a RoundOutcome.
 * Uses the single tunable constant AUTHORITY_CASE_CRACKED_BONUS (100).
 *
 * Rules:
 * - CAUGHT (Right guess):
 *   - Inspector keeps 500
 *   - Kaki gets 0
 *   - Each Authority gets basePts + AUTHORITY_CASE_CRACKED_BONUS (+100)
 * - ESCAPED_WRONG (Wrong guess) or ESCAPED_TIMEOUT (Timeout):
 *   - Kaki steals Inspector's 500
 *   - Inspector gets 0
 *   - Each Authority gets basePts only
 */
export function calculateRolePointsForOutcome(
  roleKey: RoleKey,
  outcome: RoundOutcome
): number {
  const base = ROLE_BASE_POINTS[roleKey];
  if (outcome === 'CAUGHT') {
    if (roleKey === 'authority_high' || roleKey === 'authority_mid') {
      return base + AUTHORITY_CASE_CRACKED_BONUS;
    }
    if (roleKey === 'inspector') {
      return INSPECTOR_STAKE_POINTS;
    }
    return 0; // thief
  } else {
    // ESCAPED_WRONG or ESCAPED_TIMEOUT
    if (roleKey === 'authority_high' || roleKey === 'authority_mid') {
      return base;
    }
    if (roleKey === 'inspector') {
      return 0;
    }
    return INSPECTOR_STAKE_POINTS; // thief steals/escapes with 500
  }
}

/**
 * Locks in the Inspector's accusation (or resolves timeout) and transitions ACCUSATION -> RESOLUTION.
 * Idempotent if already in RESOLUTION.
 */
export function resolveAccusation(
  match: MatchState,
  params: {
    accusedId: string | null; // null if timeout
    isTimeout?: boolean;
    now?: number;
  }
): MatchState {
  const now = params.now ?? Date.now();
  const round = match.currentRoundState;
  if (!round) {
    throw new Error('No active round');
  }
  if (round.phase === 'RESOLUTION') {
    return match; // Idempotent
  }
  if (round.phase !== 'ACCUSATION') {
    throw new Error(`Cannot resolve accusation from phase ${round.phase}`);
  }

  const expiredByClock =
    round.accusationDeadline !== null && now > round.accusationDeadline;
  const isTimeout = Boolean(params.isTimeout || expiredByClock || !params.accusedId);

  let accusedId: string | null = isTimeout ? null : params.accusedId;
  if (accusedId) {
    if (accusedId === round.inspectorId) {
      throw new Error('Inspector cannot accuse themselves');
    }
    if (!round.assignments[accusedId]) {
      throw new Error('Accused player does not exist in round');
    }
  }

  let outcome: RoundOutcome;
  if (isTimeout || !accusedId) {
    outcome = 'ESCAPED_TIMEOUT';
    accusedId = null;
  } else if (accusedId === round.thiefId) {
    outcome = 'CAUGHT';
  } else {
    outcome = 'ESCAPED_WRONG';
  }

  const pointsStolen = outcome === 'CAUGHT' ? 0 : INSPECTOR_STAKE_POINTS;

  const updatedAssignments: Record<string, RoundRoleAssignment> = {};
  for (const [playerId, assignment] of Object.entries(round.assignments)) {
    const awarded = calculateRolePointsForOutcome(assignment.roleKey, outcome);
    updatedAssignments[playerId] = {
      ...assignment,
      pointsAwarded: awarded,
    };
  }

  const updatedPlayers = match.players.map((p) => {
    const awarded = updatedAssignments[p.id]?.pointsAwarded ?? 0;
    return {
      ...p,
      totalScore: p.totalScore + awarded,
    };
  });

  const rng = createSeededRng((match.seed + round.roundNumber * 3571) >>> 0);
  const moment =
    outcome === 'CAUGHT'
      ? 'resolution_caught'
      : outcome === 'ESCAPED_WRONG'
      ? 'resolution_wrong'
      : 'resolution_timeout';
  const resolutionHeadline = pickBanterLine(moment, match.singlishEnabled, rng());

  const resolvedRound: RoundState = {
    ...round,
    phase: 'RESOLUTION',
    selectedSuspectId: accusedId,
    accusedId,
    outcome,
    pointsStolen,
    endedAt: now,
    assignments: updatedAssignments,
    resolutionHeadline,
  };

  return {
    ...match,
    players: updatedPlayers,
    currentRoundState: resolvedRound,
    roundHistory: [...match.roundHistory, resolvedRound],
    version: match.version + 1,
    updatedAt: now,
  };
}

/**
 * Transitions RESOLUTION -> ROUND_SUMMARY.
 */
export function advanceToRoundSummary(
  match: MatchState,
  now: number = Date.now()
): MatchState {
  const round = match.currentRoundState;
  if (!round) {
    throw new Error('No active round');
  }
  if (round.phase === 'ROUND_SUMMARY') {
    return match; // Idempotent
  }
  if (round.phase !== 'RESOLUTION') {
    throw new Error(`Cannot transition to ROUND_SUMMARY from ${round.phase}`);
  }

  const updatedRound: RoundState = {
    ...round,
    phase: 'ROUND_SUMMARY',
  };

  const updatedHistory = match.roundHistory.map((r) =>
    r.roundNumber === updatedRound.roundNumber ? updatedRound : r
  );

  return {
    ...match,
    currentRoundState: updatedRound,
    roundHistory: updatedHistory,
    version: match.version + 1,
    updatedAt: now,
  };
}

/**
 * Transitions ROUND_SUMMARY -> next round's DRAW phase, or MATCH_END if all targetRounds are complete.
 */
export function advanceNextRoundOrEndMatch(
  match: MatchState,
  now: number = Date.now()
): MatchState {
  const round = match.currentRoundState;
  if (!round) {
    throw new Error('No active round');
  }
  if (round.phase === 'MATCH_END') {
    return match; // Idempotent
  }
  if (round.phase !== 'ROUND_SUMMARY' && round.phase !== 'RESOLUTION') {
    throw new Error(`Cannot advance round from phase ${round.phase}`);
  }

  if (match.currentRound >= match.targetRounds) {
    const finalRound: RoundState = {
      ...round,
      phase: 'MATCH_END',
    };
    const updatedHistory = match.roundHistory.map((r) =>
      r.roundNumber === finalRound.roundNumber ? finalRound : r
    );
    return {
      ...match,
      status: 'COMPLETED',
      currentRoundState: finalRound,
      roundHistory: updatedHistory,
      version: match.version + 1,
      updatedAt: now,
    };
  }

  const nextRoundNumber = match.currentRound + 1;
  const resetPlayers = match.players.map((p) => ({
    ...p,
    hasDrawnChit: p.isBot,
  }));

  const nextMatch: MatchState = {
    ...match,
    currentRound: nextRoundNumber,
    players: resetPlayers,
    passAndPlayViewingSeat: 0,
    passAndPlayChitRevealed: false,
    version: match.version + 1,
    updatedAt: now,
    currentRoundState: null,
  };

  nextMatch.currentRoundState = buildRoundState(nextMatch, nextRoundNumber, now);
  return nextMatch;
}

/**
 * Dev Panel Helper: Forces an immediate outcome from any active phase in the current round.
 */
export function forceRoundOutcome(
  match: MatchState,
  mode: 'RIGHT' | 'WRONG' | 'TIMEOUT',
  now: number = Date.now()
): MatchState {
  let working = match;
  if (working.status === 'LOBBY') {
    working = startMatch(working, now);
  }
  const round = working.currentRoundState;
  if (!round) {
    throw new Error('No active round to force outcome');
  }

  if (round.phase === 'DRAW' || round.phase === 'INSPECTOR_REVEAL') {
    working = beginAccusationPhase(working, now);
  }

  const activeRound = working.currentRoundState!;
  if (activeRound.phase !== 'ACCUSATION') {
    return working;
  }

  if (mode === 'TIMEOUT') {
    return resolveAccusation(working, {
      accusedId: null,
      isTimeout: true,
      now,
    });
  }

  if (mode === 'RIGHT') {
    return resolveAccusation(working, {
      accusedId: activeRound.thiefId,
      isTimeout: false,
      now,
    });
  }

  // WRONG: pick the first authority player
  const innocentAuthority = Object.values(activeRound.assignments).find(
    (a) => a.roleKey !== 'inspector' && a.roleKey !== 'thief'
  );
  if (!innocentAuthority) {
    throw new Error('Could not find innocent authority to accuse');
  }

  return resolveAccusation(working, {
    accusedId: innocentAuthority.playerId,
    isTimeout: false,
    now,
  });
}

/**
 * Computes player standings with strict tie-break rules:
 * 1. Higher totalScore
 * 2. Higher correctAccusations
 * 3. Shared rank if both totalScore and correctAccusations are tied
 */
export function computeStandings(match: MatchState): PlayerStanding[] {
  const statsByPlayer: Record<
    string,
    {
      correctAccusations: number;
      wrongAccusations: number;
      successfulStealsAndEscapes: number;
      timesInspector: number;
      timesThief: number;
    }
  > = {};

  for (const player of match.players) {
    statsByPlayer[player.id] = {
      correctAccusations: 0,
      wrongAccusations: 0,
      successfulStealsAndEscapes: 0,
      timesInspector: 0,
      timesThief: 0,
    };
  }

  for (const round of match.roundHistory) {
    if (!round.outcome) continue;
    const inspectorStats = statsByPlayer[round.inspectorId];
    const thiefStats = statsByPlayer[round.thiefId];

    if (inspectorStats) {
      inspectorStats.timesInspector += 1;
      if (round.outcome === 'CAUGHT') {
        inspectorStats.correctAccusations += 1;
      } else {
        inspectorStats.wrongAccusations += 1;
      }
    }

    if (thiefStats) {
      thiefStats.timesThief += 1;
      if (round.outcome === 'ESCAPED_WRONG' || round.outcome === 'ESCAPED_TIMEOUT') {
        thiefStats.successfulStealsAndEscapes += 1;
      }
    }
  }

  const rawList = match.players.map((p) => {
    const st = statsByPlayer[p.id];
    return {
      playerId: p.id,
      name: p.name,
      isBot: p.isBot,
      seatOrder: p.seatOrder,
      totalScore: p.totalScore,
      correctAccusations: st.correctAccusations,
      wrongAccusations: st.wrongAccusations,
      successfulStealsAndEscapes: st.successfulStealsAndEscapes,
      timesInspector: st.timesInspector,
      timesThief: st.timesThief,
      rank: 1,
    };
  });

  rawList.sort((a, b) => {
    if (b.totalScore !== a.totalScore) {
      return b.totalScore - a.totalScore;
    }
    if (b.correctAccusations !== a.correctAccusations) {
      return b.correctAccusations - a.correctAccusations;
    }
    return a.seatOrder - b.seatOrder;
  });

  // Assign ranks; players tied on BOTH totalScore and correctAccusations share the same rank
  for (let i = 0; i < rawList.length; i++) {
    if (i === 0) {
      rawList[i].rank = 1;
    } else {
      const prev = rawList[i - 1];
      const curr = rawList[i];
      if (
        curr.totalScore === prev.totalScore &&
        curr.correctAccusations === prev.correctAccusations
      ) {
        curr.rank = prev.rank;
      } else {
        curr.rank = i + 1;
      }
    }
  }

  return rawList;
}

/**
 * Computes end-of-match awards:
 * - Sharpest Cop (most correct accusations)
 * - Master Kaki (most steals + escapes)
 * - Blur Sotong (most wrong accusations / timeouts as Inspector)
 * Ties share awards.
 */
export function computeMatchAwards(match: MatchState): MatchAward[] {
  const standings = computeStandings(match);

  const buildAward = (
    key: 'sharpest_cop' | 'master_kaki' | 'blur_sotong',
    title: string,
    singlishTitle: string,
    description: string,
    metricSelector: (s: PlayerStanding) => number,
    metricUnit: string
  ): MatchAward => {
    const maxVal = Math.max(0, ...standings.map(metricSelector));
    const winners =
      maxVal > 0 ? standings.filter((s) => metricSelector(s) === maxVal) : [];
    return {
      key,
      title,
      singlishTitle,
      description,
      winnerIds: winners.map((w) => w.playerId),
      winnerNames:
        winners.length > 0 ? winners.map((w) => w.name) : ['No qualifier this match'],
      metricValue: maxVal,
      metricLabel: `${maxVal} ${metricUnit}`,
    };
  };

  return [
    buildAward(
      'sharpest_cop',
      'Sharpest Cop',
      'Sharpest Cop · Mata Solid',
      'Most correct Kaki accusations as Inspector',
      (s) => s.correctAccusations,
      'correct catches'
    ),
    buildAward(
      'master_kaki',
      'Master Kaki',
      'Master Kaki · Conman King',
      'Most successful 500-point steals and timeout escapes as the Kaki',
      (s) => s.successfulStealsAndEscapes,
      'heists pulled off'
    ),
    buildAward(
      'blur_sotong',
      'Blur Sotong',
      'Blur Sotong · Anyhow Point',
      'Most wrong accusations or expired timers while serving as Inspector',
      (s) => s.wrongAccusations,
      'missed accusations'
    ),
  ];
}

/**
 * Redacts hidden roles from MatchState for safe network transmission to a specific player.
 * Prior to RESOLUTION:
 * - In DRAW: Only `viewerPlayerId` sees their own secret assignment (`mySecretAssignment`);
 *   `publicRoles` has `roleKey: null` for all 5 players.
 * - In INSPECTOR_REVEAL and ACCUSATION: Only the Inspector's role is publicly revealed in `publicRoles`;
 *   the other 4 players (3 authorities + Kaki) have `roleKey: null, slotId: null`.
 * - In RESOLUTION, ROUND_SUMMARY, and MATCH_END: All 5 players' roles and points are publicly revealed.
 */
export function sanitizeMatchForClient(
  match: MatchState,
  viewerPlayerId: string | null
): SanitizedClientMatchView {
  const round = match.currentRoundState;
  let mySecretAssignment: SanitizedClientMatchView['mySecretAssignment'] = null;
  const publicRoles: Record<string, PublicPlayerRoleView> = {};

  if (round) {
    if (viewerPlayerId && round.assignments[viewerPlayerId]) {
      const own = round.assignments[viewerPlayerId];
      mySecretAssignment = {
        roleKey: own.roleKey,
        slotId: own.slotId,
        basePoints: own.basePoints,
      };
    }

    const allRevealed =
      round.phase === 'RESOLUTION' ||
      round.phase === 'ROUND_SUMMARY' ||
      round.phase === 'MATCH_END';

    const inspectorRevealed =
      allRevealed ||
      round.phase === 'INSPECTOR_REVEAL' ||
      round.phase === 'ACCUSATION';

    for (const player of match.players) {
      const assignment = round.assignments[player.id];
      const isInspector = player.id === round.inspectorId;
      const shouldRevealPublicly =
        allRevealed || (isInspector && inspectorRevealed);

      publicRoles[player.id] = {
        playerId: player.id,
        roleKey: shouldRevealPublicly ? assignment.roleKey : null,
        slotId: shouldRevealPublicly ? assignment.slotId : null,
        pointsAwarded: allRevealed ? assignment.pointsAwarded : null,
        isPubliclyRevealed: shouldRevealPublicly,
      };
    }
  }

  return {
    id: match.id,
    code: match.code,
    mode: match.mode,
    hostId: match.hostId,
    rolePack: match.rolePack,
    singlishEnabled: match.singlishEnabled,
    targetRounds: match.targetRounds,
    currentRoundNumber: match.currentRound,
    status: match.status,
    version: match.version,
    myPlayerId: viewerPlayerId,
    mySecretAssignment,
    players: match.players,
    currentRound: round
      ? {
          roundNumber: round.roundNumber,
          phase: round.phase,
          inspectorId: round.inspectorId,
          selectedSuspectId: round.selectedSuspectId,
          accusedId: round.accusedId,
          outcome: round.outcome,
          pointsStolen: round.pointsStolen,
          startedAt: round.startedAt,
          accusationDeadline: round.accusationDeadline,
          endedAt: round.endedAt,
          publicRoles,
          banterCues: round.banterCues,
          resolutionHeadline: round.resolutionHeadline,
        }
      : null,
    standings: computeStandings(match),
    awards: computeMatchAwards(match),
  };
}
