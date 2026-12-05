/**
 * Pure TypeScript Game Engine Types for Catch the Kaki Lah.
 * Zero React, DOM, or database dependencies.
 */

export type RoleKey = 'authority_high' | 'authority_mid' | 'inspector' | 'thief';

export type RoleSlotId =
  | 'authority_high_a' // Towkay / King
  | 'authority_high_b' // Tai Tai / Queen
  | 'authority_mid'    // Fixer / Minister
  | 'inspector'        // SPF Inspector / The Inspector
  | 'thief';           // The Kaki (Conman) / The Thief

export type RolePackId = 'singapore_heist' | 'classic_heritage';

export type GameMode = 'solo_bots' | 'pass_and_play' | 'online_room';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type GamePhase =
  | 'LOBBY'
  | 'DRAW'
  | 'INSPECTOR_REVEAL'
  | 'ACCUSATION'
  | 'RESOLUTION'
  | 'ROUND_SUMMARY'
  | 'MATCH_END';

export type RoundOutcome = 'CAUGHT' | 'ESCAPED_WRONG' | 'ESCAPED_TIMEOUT';

export type ForceOutcomeMode = 'NONE' | 'FORCE_RIGHT' | 'FORCE_WRONG' | 'FORCE_TIMEOUT';

export interface RoleDefinition {
  slotId: RoleSlotId;
  roleKey: RoleKey;
  basePoints: number;
  displayName: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  symbolName: 'Crown' | 'Lotus' | 'Abacus' | 'StarShield' | 'Mask';
  symbolLabel: string;
  imageUrl: string;
  accentHex: string;
}

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  seatOrder: number; // 0..4
  connected: boolean;
  totalScore: number;
  hasDrawnChit: boolean;
}

export interface SuspectBanterCue {
  playerId: string;
  line: string;
  tellStrength: 'subtle' | 'nervous' | 'confident';
  isTellingTruth: boolean;
}

export interface RoundRoleAssignment {
  playerId: string;
  seatOrder: number;
  roleKey: RoleKey;
  slotId: RoleSlotId;
  basePoints: number;
  pointsAwarded: number;
}

export interface RoundState {
  roundNumber: number; // 1..targetRounds
  phase: GamePhase;
  inspectorId: string;
  thiefId: string;
  selectedSuspectId: string | null; // Inspector's current selection before locking in
  accusedId: string | null;         // Locked-in accusation
  outcome: RoundOutcome | null;
  pointsStolen: number;
  startedAt: number;                // Epoch ms
  accusationDeadline: number | null; // Epoch ms (startedAt of ACCUSATION + 45000)
  endedAt: number | null;
  assignments: Record<string, RoundRoleAssignment>; // Keyed by playerId
  banterCues: Record<string, SuspectBanterCue>;     // Keyed by suspect playerId
  resolutionHeadline: string | null;
}

export interface PlannedRoundScheduleItem {
  roundNumber: number;
  seatAssignments: Record<number, { roleKey: RoleKey; slotId: RoleSlotId }>; // Keyed by seatOrder 0..4
}

export interface PlayerStanding {
  playerId: string;
  name: string;
  isBot: boolean;
  seatOrder: number;
  totalScore: number;
  correctAccusations: number;
  wrongAccusations: number;
  successfulStealsAndEscapes: number;
  timesInspector: number;
  timesThief: number;
  rank: number; // 1-indexed; ties share rank
}

export type AwardKey = 'sharpest_cop' | 'master_kaki' | 'blur_sotong';

export interface MatchAward {
  key: AwardKey;
  title: string;
  singlishTitle: string;
  description: string;
  winnerIds: string[];
  winnerNames: string[];
  metricValue: number;
  metricLabel: string;
}

export interface MatchState {
  id: string;
  code: string;
  mode: GameMode;
  hostId: string;
  rolePack: RolePackId;
  singlishEnabled: boolean;
  targetRounds: 5 | 10;
  currentRound: number;
  status: 'LOBBY' | 'IN_PROGRESS' | 'COMPLETED';
  seed: number;
  version: number;
  createdAt: number;
  updatedAt: number;
  expiresAt: number;
  players: PlayerState[];
  schedule: PlannedRoundScheduleItem[];
  currentRoundState: RoundState | null;
  roundHistory: RoundState[];
  passAndPlayViewingSeat: number; // 0..4 for Pass-and-Play privacy handoff
  passAndPlayChitRevealed: boolean;
}

/**
 * Redacted view sent to clients over network in Online Room mode
 * so hidden roles are never leaked in network payloads before RESOLUTION.
 */
export interface PublicPlayerRoleView {
  playerId: string;
  roleKey: RoleKey | null; // null if hidden
  slotId: RoleSlotId | null;
  pointsAwarded: number | null;
  isPubliclyRevealed: boolean;
}

export interface SanitizedClientMatchView {
  id: string;
  code: string;
  mode: GameMode;
  hostId: string;
  rolePack: RolePackId;
  singlishEnabled: boolean;
  targetRounds: 5 | 10;
  currentRoundNumber: number;
  status: 'LOBBY' | 'IN_PROGRESS' | 'COMPLETED';
  version: number;
  myPlayerId: string | null;
  mySecretAssignment: {
    roleKey: RoleKey;
    slotId: RoleSlotId;
    basePoints: number;
  } | null;
  players: PlayerState[];
  currentRound: {
    roundNumber: number;
    phase: GamePhase;
    inspectorId: string;
    selectedSuspectId: string | null;
    accusedId: string | null;
    outcome: RoundOutcome | null;
    pointsStolen: number;
    startedAt: number;
    accusationDeadline: number | null;
    endedAt: number | null;
    publicRoles: Record<string, PublicPlayerRoleView>;
    banterCues: Record<string, SuspectBanterCue>;
    resolutionHeadline: string | null;
  } | null;
  standings: PlayerStanding[];
  awards: MatchAward[];
}
