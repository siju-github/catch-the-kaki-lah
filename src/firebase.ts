/**
 * Firebase SDK Initialization, Connection Validator, Structured Error Handler,
 * and Firestore Room & MatchHistory Synchronization Helpers.
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  getDocFromServer,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  GameMode,
  GamePhase,
  MatchState,
  RolePackId,
  RoundOutcome,
} from './engine/types.ts';

const app = initializeApp(firebaseConfig);

/** CRITICAL: Always pass firebaseConfig.firestoreDatabaseId */
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

/** Validate connection to Firestore on boot */
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export { onAuthStateChanged, type User };

/**
 * Schema-bounded string helper matching firebase-blueprint.json & firestore.rules
 */
function clampString(val: string | null | undefined, maxLen: number, fallback = 'Player'): string {
  const cleaned = (val ?? '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

export interface FirestoreRoomDoc {
  code: string;
  hostUid: string;
  hostName: string;
  rolePack: RolePackId;
  singlishEnabled: boolean;
  targetRounds: 5 | 10;
  currentRoundNumber: number;
  phase: GamePhase;
  status: 'LOBBY' | 'IN_PROGRESS' | 'COMPLETED';
  seed: number;
  version: number;
  inspectorSeat: number;
  selectedSuspectSeat: number;
  accusedSeat: number;
  outcome: 'PENDING' | RoundOutcome;
  pointsStolen: 0 | 500;
  accusationDeadlineMs: number;
  resolutionHeadline: string;
  revealedRolesSummary: string;
  seat0Name: string;
  seat1Name: string;
  seat2Name: string;
  seat3Name: string;
  seat4Name: string;
  seat0Score: number;
  seat1Score: number;
  seat2Score: number;
  seat3Score: number;
  seat4Score: number;
}

export interface FirestoreMatchHistoryDoc {
  matchId: string;
  ownerUid: string;
  playerName: string;
  mode: GameMode;
  rolePack: RolePackId;
  targetRounds: 5 | 10;
  finalScore: number;
  rank: number;
  correctAccusations: number;
  heistsPulledOff: number;
}

/**
 * Valid 32-character room code alphabet (strictly excludes 0, O, 1, I)
 * matching `isValidRoomCode` in `firestore.rules` and `firebase-blueprint.json`.
 */
const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const VALID_ROOM_CODE_REGEX = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/;

/**
 * Generates a fresh 5-character collision-safe room code from ROOM_CODE_ALPHABET.
 */
export function generateValidRoomCode(): string {
  const bytes = new Uint32Array(5);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 5; i++) {
      bytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Guarantees any room code string conforms to `^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$`
 * by replacing forbidden characters (`0`->`2`, `O`->`P`, `1`->`3`, `I`->`J`).
 */
export function normalizeFirestoreRoomCode(rawCode: string): string {
  const upper = (rawCode || '').toUpperCase().trim();
  if (VALID_ROOM_CODE_REGEX.test(upper)) {
    return upper;
  }
  const charMap: Record<string, string> = {
    '0': '2',
    O: 'P',
    '1': '3',
    I: 'J',
  };
  let cleaned = '';
  for (const ch of upper) {
    const mapped = charMap[ch] ?? ch;
    if (ROOM_CODE_ALPHABET.includes(mapped)) {
      cleaned += mapped;
    }
  }
  while (cleaned.length < 5) {
    cleaned += ROOM_CODE_ALPHABET[(cleaned.length * 7 + 3) % ROOM_CODE_ALPHABET.length];
  }
  return cleaned.slice(0, 5);
}

// Track created and completed rooms in memory so updateDoc never races ahead of setDoc
// and never attempts to mutate a room that has already reached terminal COMPLETED status.
const roomCreationInFlight = new Map<string, Promise<boolean>>();
const createdRoomsInSession = new Set<string>();
const completedRoomsInSession = new Set<string>();
const lastSyncedSignature = new Map<string, string>();

/**
 * Extracts a schema-compliant FirestoreRoomDoc from a MatchState.
 * Notice: `revealedRolesSummary` is strictly empty (`""`) prior to RESOLUTION
 * so hidden roles are never leaked in the public room document!
 */
export function buildFirestoreRoomPayload(match: MatchState, hostUid: string) {
  const code = normalizeFirestoreRoomCode(match.code);
  const r = match.currentRoundState;
  const phase: GamePhase = r ? r.phase : 'LOBBY';

  const inspectorSeat = r
    ? match.players.find((p) => p.id === r.inspectorId)?.seatOrder ?? 0
    : 0;
  const selectedSuspectSeat =
    r && r.selectedSuspectId
      ? match.players.find((p) => p.id === r.selectedSuspectId)?.seatOrder ?? -1
      : -1;
  const accusedSeat =
    r && r.accusedId
      ? match.players.find((p) => p.id === r.accusedId)?.seatOrder ?? -1
      : -1;

  const isResolved =
    phase === 'RESOLUTION' || phase === 'ROUND_SUMMARY' || phase === 'MATCH_END';

  let revealedRolesSummary = '';
  if (r && isResolved) {
    revealedRolesSummary = match.players
      .map((p) => {
        const a = r.assignments[p.id];
        return `${p.seatOrder + 1}:${a?.slotId ?? 'thief'}(+${a?.pointsAwarded ?? 0})`;
      })
      .join(' | ')
      .slice(0, 300);
  }

  return {
    code,
    hostUid,
    hostName: clampString(match.players[0]?.name, 32, 'Kopitiam Host'),
    rolePack: match.rolePack,
    singlishEnabled: Boolean(match.singlishEnabled),
    targetRounds: match.targetRounds,
    currentRoundNumber: Math.max(0, Math.min(10, match.currentRound)),
    phase,
    status: match.status,
    seed: Math.max(0, Math.floor(match.seed)),
    version: Math.max(1, Math.floor(match.version)),
    inspectorSeat: Math.max(0, Math.min(4, inspectorSeat)),
    selectedSuspectSeat: Math.max(-1, Math.min(4, selectedSuspectSeat)),
    accusedSeat: Math.max(-1, Math.min(4, accusedSeat)),
    outcome: (r?.outcome ?? 'PENDING') as 'PENDING' | RoundOutcome,
    pointsStolen: (r?.pointsStolen === 500 ? 500 : 0) as 0 | 500,
    accusationDeadlineMs: r?.accusationDeadline ? Math.max(0, Math.floor(r.accusationDeadline)) : 0,
    resolutionHeadline: (r?.resolutionHeadline ?? '').slice(0, 160),
    revealedRolesSummary,
    seat0Name: clampString(match.players[0]?.name, 32, 'Seat 1'),
    seat1Name: clampString(match.players[1]?.name, 32, 'Seat 2'),
    seat2Name: clampString(match.players[2]?.name, 32, 'Seat 3'),
    seat3Name: clampString(match.players[3]?.name, 32, 'Seat 4'),
    seat4Name: clampString(match.players[4]?.name, 32, 'Seat 5'),
    seat0Score: Math.max(0, Math.min(50000, Math.floor(match.players[0]?.totalScore ?? 0))),
    seat1Score: Math.max(0, Math.min(50000, Math.floor(match.players[1]?.totalScore ?? 0))),
    seat2Score: Math.max(0, Math.min(50000, Math.floor(match.players[2]?.totalScore ?? 0))),
    seat3Score: Math.max(0, Math.min(50000, Math.floor(match.players[3]?.totalScore ?? 0))),
    seat4Score: Math.max(0, Math.min(50000, Math.floor(match.players[4]?.totalScore ?? 0))),
  };
}

function computeSyncSignature(p: ReturnType<typeof buildFirestoreRoomPayload>): string {
  return `${p.version}:${p.status}:${p.phase}:${p.currentRoundNumber}:${p.selectedSuspectSeat}:${p.accusedSeat}:${p.outcome}`;
}

/**
 * Creates a room document at `/rooms/{roomCode}` in Firestore.
 * Serialized so concurrent `syncFirestoreRoomState` calls wait for creation to finish.
 */
export async function createFirestoreRoom(match: MatchState): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const basePayload = buildFirestoreRoomPayload(match, uid);
  const code = basePayload.code;
  const path = `rooms/${code}`;

  if (createdRoomsInSession.has(code)) {
    return;
  }
  const existingPromise = roomCreationInFlight.get(code);
  if (existingPromise) {
    await existingPromise;
    return;
  }

  const createPromise = (async (): Promise<boolean> => {
    try {
      await setDoc(doc(db, 'rooms', code), {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdRoomsInSession.add(code);
      lastSyncedSignature.set(code, computeSyncSignature(basePayload));
      if (basePayload.status === 'COMPLETED') {
        completedRoomsInSession.add(code);
      }
      return true;
    } catch (error) {
      roomCreationInFlight.delete(code);
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  })();

  roomCreationInFlight.set(code, createPromise);
  await createPromise;
}

/**
 * Updates an active room document at `/rooms/{roomCode}` in Firestore.
 * Automatically awaits any in-flight `createFirestoreRoom` call or creates the room first
 * if the user signed in mid-match, and skips redundant or post-COMPLETED writes.
 */
export async function syncFirestoreRoomState(match: MatchState): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const p = buildFirestoreRoomPayload(match, uid);
  const code = p.code;
  const path = `rooms/${code}`;

  // Respect terminal state lock (`existing().status != 'COMPLETED'` in firestore.rules)
  if (completedRoomsInSession.has(code)) {
    return;
  }

  // Wait if room creation is currently in flight
  const inFlight = roomCreationInFlight.get(code);
  if (inFlight) {
    try {
      await inFlight;
    } catch {
      return;
    }
  }

  // If the room has not been created in Firestore yet (e.g. user signed in after starting a match), create it first
  if (!createdRoomsInSession.has(code)) {
    await createFirestoreRoom(match);
    return;
  }

  // Skip no-op writes if nothing changed since creation or last update
  const sig = computeSyncSignature(p);
  if (lastSyncedSignature.get(code) === sig) {
    return;
  }

  try {
    await updateDoc(doc(db, 'rooms', code), {
      rolePack: p.rolePack,
      singlishEnabled: p.singlishEnabled,
      targetRounds: p.targetRounds,
      currentRoundNumber: p.currentRoundNumber,
      phase: p.phase,
      status: p.status,
      seed: p.seed,
      version: p.version,
      inspectorSeat: p.inspectorSeat,
      selectedSuspectSeat: p.selectedSuspectSeat,
      accusedSeat: p.accusedSeat,
      outcome: p.outcome,
      pointsStolen: p.pointsStolen,
      accusationDeadlineMs: p.accusationDeadlineMs,
      resolutionHeadline: p.resolutionHeadline,
      revealedRolesSummary: p.revealedRolesSummary,
      seat0Name: p.seat0Name,
      seat1Name: p.seat1Name,
      seat2Name: p.seat2Name,
      seat3Name: p.seat3Name,
      seat4Name: p.seat4Name,
      seat0Score: p.seat0Score,
      seat1Score: p.seat1Score,
      seat2Score: p.seat2Score,
      seat3Score: p.seat3Score,
      seat4Score: p.seat4Score,
      updatedAt: serverTimestamp(),
    });
    lastSyncedSignature.set(code, sig);
    if (p.status === 'COMPLETED') {
      completedRoomsInSession.add(code);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Fetches a room document from `/rooms/{roomCode}`.
 */
export async function getFirestoreRoom(roomCode: string): Promise<FirestoreRoomDoc | null> {
  if (!auth.currentUser) return null;
  const code = normalizeFirestoreRoomCode(roomCode);
  const path = `rooms/${code}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', code));
    if (!snap.exists()) return null;
    return snap.data() as FirestoreRoomDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Subscribes to live changes on `/rooms/{roomCode}` via `onSnapshot`.
 */
export function subscribeToFirestoreRoom(
  roomCode: string,
  onUpdate: (room: FirestoreRoomDoc) => void
): Unsubscribe {
  const code = normalizeFirestoreRoomCode(roomCode);
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as FirestoreRoomDoc);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

/**
 * Persists a completed match record to `/match_history/{matchId}` in Firestore.
 */
export async function saveMatchHistoryToFirestore(params: {
  matchId: string;
  playerName: string;
  mode: GameMode;
  rolePack: RolePackId;
  targetRounds: 5 | 10;
  finalScore: number;
  rank: number;
  correctAccusations: number;
  heistsPulledOff: number;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const cleanId = params.matchId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `match_history/${cleanId}`;
  try {
    await setDoc(doc(db, 'match_history', cleanId), {
      matchId: cleanId,
      ownerUid: uid,
      playerName: clampString(params.playerName, 32, 'Kopitiam Boss'),
      mode: params.mode,
      rolePack: params.rolePack,
      targetRounds: params.targetRounds,
      finalScore: Math.max(0, Math.min(50000, Math.floor(params.finalScore))),
      rank: Math.max(1, Math.min(5, Math.floor(params.rank))),
      correctAccusations: Math.max(0, Math.min(10, Math.floor(params.correctAccusations))),
      heistsPulledOff: Math.max(0, Math.min(10, Math.floor(params.heistsPulledOff))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Loads the signed-in player's recent match history from `/match_history` (bounded with limit(10)).
 */
export async function loadMyMatchHistory(): Promise<FirestoreMatchHistoryDoc[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'match_history';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FirestoreMatchHistoryDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Deletes a match history item owned by the signed-in user.
 */
export async function deleteMatchHistoryItem(matchId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `match_history/${matchId}`;
  try {
    await deleteDoc(doc(db, 'match_history', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
