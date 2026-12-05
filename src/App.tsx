/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Catch the Kaki Lah — 5-Player Singapore English Social-Deduction Party Game.
 * Supports:
 * - Solo vs Bots (with 1-tap "Practice Round vs Bots" & ?autostart=1)
 * - Pass-and-Play on one device (with privacy handoff screens between human players)
 * - Online Room (5-char collision-safe room codes, server-authoritative timers & zero hidden-role leaks)
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Volume2,
  VolumeX,
  HelpCircle,
  Share2,
  ShieldAlert,
  Clock,
  Award,
  RotateCcw,
  Users,
  Bot,
  Smartphone,
  Globe,
  Eye,
  EyeOff,
  CheckCircle2,
  LogIn,
  LogOut,
  Cloud,
  Trash2,
  Camera,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import {
  AUTHORITY_CASE_CRACKED_BONUS,
  advanceNextRoundOrEndMatch,
  advanceToRoundSummary,
  beginAccusationPhase,
  chooseBotInspectorSuspect,
  computeMatchAwards,
  computeStandings,
  createMatch,
  forceRoundOutcome,
  markPlayerChitDrawn,
  resolveAccusation,
  sanitizeMatchForClient,
  selectSuspect,
  startMatch,
} from './engine/gameEngine';
import { getRoleDefinition, ROLE_PACKS } from './engine/packs';
import {
  BotDifficulty,
  GameMode,
  GamePhase,
  MatchState,
  RolePackId,
  SanitizedClientMatchView,
} from './engine/types';
import { KopitiamTitleEmblem, RoleSymbolIcon } from './components/RoleSymbolIcon';
import { RoleCard3D } from './components/RoleCard3D';
import { HowToPlayDrawer } from './components/HowToPlayDrawer';
import { InviteRoomModal } from './components/InviteRoomModal';
import { AvatarPhotoModal } from './components/AvatarPhotoModal';
import { DevPanel } from './components/DevPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { soundFX } from './utils/audio';
import {
  getRotatedRolePortraitUrl,
  getSeatPortraitUrl,
} from './utils/avatars';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutUser,
  generateValidRoomCode,
  syncFirestoreRoomState,
  saveMatchHistoryToFirestore,
  loadMyMatchHistory,
  deleteMatchHistoryItem,
  type FirestoreMatchHistoryDoc,
  type User,
} from './firebase';

import HeroStage3D from './components/HeroStage3D';

interface KeyedInKakiClue {
  id: string;
  authorName: string;
  authorAvatarUrl: string;
  text: string;
  targetSuspectId: string; // 'auto' or specific player id
  roundNumber: number;
}

const PHASE_BANNERS: Record<
  GamePhase,
  { step: string; title: string; instruction: string }
> = {
  LOBBY: {
    step: 'KOPITIAM LOBBY',
    title: 'Gather 5 Kakis at the Table',
    instruction: 'Choose your mode, role pack, and rounds—bots automatically fill open seats.',
  },
  DRAW: {
    step: 'PHASE 1 · SECRET CHIT DRAW',
    title: 'Peek at Your Folded Kopitiam Chit',
    instruction: 'Swipe or tap the sealed chit cover to view your secret role and base points.',
  },
  INSPECTOR_REVEAL: {
    step: 'PHASE 2 · PUBLIC INSPECTOR REVEAL',
    title: 'The Inspector Steps Forward!',
    instruction: 'The Inspector reveals their badge publicly while the other 4 players stay hidden.',
  },
  ACCUSATION: {
    step: 'PHASE 3 · 45s INTERROGATION & ACCUSATION',
    title: 'Who Is Hiding the 0-Point Kaki Chit?',
    instruction: 'Read the suspects’ banter tells, select a suspect, and lock in before 45s expires!',
  },
  RESOLUTION: {
    step: 'PHASE 4 · DRAMATIC CHIT REVEAL',
    title: 'All 5 Chits Turned Over!',
    instruction: 'Right guess grants +100 Case Cracked bonus to Authorities; wrong or timeout lets the Kaki steal 500 pts!',
  },
  ROUND_SUMMARY: {
    step: 'PHASE 5 · ROUND RECAP & STANDINGS',
    title: 'Kopitiam Scoreboard Update',
    instruction: 'Review round points and total standings before dealing the next balanced block round.',
  },
  MATCH_END: {
    step: 'FINAL PODIUM & KOPITIAM AWARDS',
    title: 'Match Complete — Final Standings & Titles',
    instruction: 'Sharpest Cop, Master Kaki, and Blur Sotong awards crowned!',
  },
};

export default function App() {
  // Global UI preferences & accessibility state
  const [muted, setMuted] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [force2DFallback, setForce2DFallback] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('webgl') === '0') return true;
    }
    return false;
  });
  const [adapterStatus, setAdapterStatus] = useState<string>('firebase-firestore + server');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudHistory, setCloudHistory] = useState<FirestoreMatchHistoryDoc[]>([]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<string>('Firebase Connected');
  const savedMatchIdRef = useRef<string | null>(null);

  // Per-game portrait rotation counter (increments every time a new game starts so person images change!)
  const [gameGeneration, setGameGeneration] = useState<number>(0);

  // User custom uploaded photo or selected Kopitiam avatar (can be changed anytime while playing)
  const [userCustomAvatar, setUserCustomAvatar] = useState<string | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState<boolean>(false);

  // Interactive "Key In Clue to Find the Kaki" state
  const [clueInputText, setClueInputText] = useState<string>('');
  const [clueTargetSuspectId, setClueTargetSuspectId] = useState<string>('auto');
  const [keyedClues, setKeyedClues] = useState<KeyedInKakiClue[]>([]);

  // Local player Singlish override (null = follow room default)
  const [localSinglishOverride, setLocalSinglishOverride] = useState<boolean | null>(null);

  // Lobby Configuration State
  const [selectedMode, setSelectedMode] = useState<GameMode>('solo_bots');
  const [rolePack, setRolePack] = useState<RolePackId>('singapore_heist');
  const [roomSinglishDefault, setRoomSinglishDefault] = useState<boolean>(true);
  const [targetRounds, setTargetRounds] = useState<5 | 10>(5);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [rngSeed, setRngSeed] = useState<number>(20260809);

  // Player Names for Solo / Pass-and-Play / Online
  const [soloPlayerName, setSoloPlayerName] = useState('You (Kopitiam Boss)');
  const [passAndPlayCount, setPassAndPlayCount] = useState<number>(3);
  const [passAndPlayNames, setPassAndPlayNames] = useState<string[]>([
    'Player 1 (Wei Ming)',
    'Player 2 (Siti)',
    'Player 3 (Karthik)',
    'Player 4 (Chloe)',
    'Player 5 (Marcus)',
  ]);
  const [onlinePlayerName, setOnlinePlayerName] = useState('Kaki Jay');
  const [onlineJoinCode, setOnlineJoinCode] = useState('');
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineLoading, setOnlineLoading] = useState(false);

  // Local match state (used for Solo vs Bots & Pass-and-Play)
  const [localMatch, setLocalMatch] = useState<MatchState>(() =>
    createMatch({
      id: 'local_match_init',
      code: generateValidRoomCode(),
      mode: 'solo_bots',
      rolePack: 'singapore_heist',
      singlishEnabled: true,
      targetRounds: 5,
      botDifficulty: 'medium',
      seed: 20260809,
      humanPlayers: [{ id: 'human_0', name: 'You (Kopitiam Boss)' }],
    })
  );

  // Online Room synchronized view & in-memory session token
  const [onlineView, setOnlineView] = useState<SanitizedClientMatchView | null>(null);
  const onlineTokenRef = useRef<string | null>(null);

  // Chit cover peek state during DRAW phase
  const [chitUnfolded, setChitUnfolded] = useState(false);

  // Countdown timer state & screen-reader live announcement
  const [remainingSeconds, setRemainingSeconds] = useState<number>(45);
  const [srTimerAnnouncement, setSrTimerAnnouncement] = useState<string>('');
  const lastTickSecondRef = useRef<number | null>(null);

  // Determine whether we are actively in an Online Room or Local Match
  const isOnlineActive = selectedMode === 'online_room' && onlineView !== null;

  // Derive active client view
  const activeViewerId =
    selectedMode === 'pass_and_play'
      ? localMatch.players[localMatch.passAndPlayViewingSeat]?.id ?? 'human_0'
      : 'human_0';

  const activeView: SanitizedClientMatchView = isOnlineActive
    ? onlineView!
    : sanitizeMatchForClient(localMatch, activeViewerId);

  const effectiveSinglish =
    localSinglishOverride !== null ? localSinglishOverride : activeView.singlishEnabled;

  const activePhase: GamePhase =
    activeView.status === 'LOBBY'
      ? 'LOBBY'
      : activeView.currentRound?.phase ?? 'LOBBY';

  // Mirror state machine to document.body.dataset.state for Ultra Mode verification
  useEffect(() => {
    if (activePhase === 'LOBBY') {
      document.body.dataset.state = 'title';
    } else if (activePhase === 'MATCH_END') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
    document.body.dataset.phase = activePhase;
  }, [activePhase]);

  // Listen to Firebase Auth state & load user's cloud match history when authenticated
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const history = await loadMyMatchHistory();
          setCloudHistory(history);
          setCloudSyncStatus('Firestore Synced');
        } catch {
          setCloudSyncStatus('Firestore Ready');
        }
      } else {
        setCloudHistory([]);
      }
    });
    return () => unsub();
  }, []);

  // Fetch backend health / adapter status on mount and check URL query parameters (?autostart=1 or ?room=XXXXX)
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.adapter) {
          setAdapterStatus(`firebase-firestore + ${data.adapter}`);
        }
      })
      .catch(() => {
        setAdapterStatus('firebase-firestore');
      });

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room');
      if (roomParam && /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/i.test(roomParam.trim())) {
        setSelectedMode('online_room');
        setOnlineJoinCode(roomParam.trim().toUpperCase());
      } else if (params.get('autostart') === '1') {
        // Immediately launch practice round vs bots
        const match = createMatch({
          id: `solo_${Date.now()}`,
          code: generateValidRoomCode(),
          mode: 'solo_bots',
          rolePack: 'singapore_heist',
          singlishEnabled: true,
          targetRounds: 5,
          botDifficulty: 'medium',
          seed: 20260809,
          humanPlayers: [{ id: 'human_0', name: 'You (Kopitiam Boss)' }],
        });
        setLocalMatch(startMatch(match));
        setGameGeneration((g) => g + 1);
        setKeyedClues([]);
        setChitUnfolded(false);
      }
    }
  }, []);

  // Persist completed match to Firestore (/match_history/{matchId}) and sync room state when signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (activePhase === 'MATCH_END' && activeView.id && savedMatchIdRef.current !== activeView.id) {
      savedMatchIdRef.current = activeView.id;
      const myStanding =
        activeView.standings.find((s) => s.playerId === activeView.myPlayerId) ??
        activeView.standings[0];
      if (myStanding) {
        saveMatchHistoryToFirestore({
          matchId: `${activeView.id}_${firebaseUser.uid.slice(0, 6)}`,
          playerName: myStanding.name,
          mode: activeView.mode,
          rolePack: activeView.rolePack,
          targetRounds: activeView.targetRounds,
          finalScore: myStanding.totalScore,
          rank: myStanding.rank,
          correctAccusations: myStanding.correctAccusations,
          heistsPulledOff: myStanding.successfulStealsAndEscapes,
        })
          .then(() => loadMyMatchHistory())
          .then((items) => {
            setCloudHistory(items);
            setCloudSyncStatus('Match Saved to Firestore');
          })
          .catch(() => {
            // Handled by structured Firestore error logger
          });
      }
    }
  }, [activePhase, activeView, authReady, firebaseUser]);

  // Trigger celebratory confetti & audio fanfare/stinger on entering RESOLUTION
  useEffect(() => {
    if (activePhase === 'RESOLUTION' && activeView.currentRound?.outcome) {
      if (activeView.currentRound.outcome === 'CAUGHT') {
        soundFX.playCaseCrackedFanfare();
        try {
          confetti({
            particleCount: 55,
            spread: 65,
            origin: { y: 0.6 },
          });
        } catch {
          // Ignore confetti errors in headless canvas
        }
      } else {
        soundFX.playHeistStinger();
      }
    }
  }, [activePhase, activeView.currentRound?.outcome]);

  // Reset chit cover unfold state when round or viewing seat changes
  useEffect(() => {
    setChitUnfolded(false);
  }, [activeView.currentRound?.roundNumber, localMatch.passAndPlayViewingSeat]);

  // Start a new Local Match (Solo vs Bots or Pass-and-Play) and rotate all person images
  const handleStartLocalMatch = useCallback(
    (overrideMode?: GameMode) => {
      soundFX.unlockOnUserGesture();
      soundFX.playChitFlip();

      const targetMode = overrideMode ?? selectedMode;
      if (overrideMode) {
        setSelectedMode(overrideMode);
      }

      const humanPlayers =
        targetMode === 'pass_and_play'
          ? Array.from({ length: passAndPlayCount }, (_, idx) => ({
              id: `human_${idx}`,
              name: passAndPlayNames[idx]?.trim() || `Player ${idx + 1}`,
            }))
          : [{ id: 'human_0', name: soloPlayerName.trim() || 'You (Kopitiam Boss)' }];

      const created = createMatch({
        id: `local_${Date.now()}`,
        code: generateValidRoomCode(),
        mode: targetMode,
        rolePack,
        singlishEnabled: roomSinglishDefault,
        targetRounds,
        botDifficulty,
        seed: rngSeed + gameGeneration + 1,
        humanPlayers,
      });

      const started = startMatch(created);
      setLocalMatch(started);
      setGameGeneration((g) => g + 1);
      setKeyedClues([]);
      setChitUnfolded(false);
    },
    [
      selectedMode,
      passAndPlayCount,
      passAndPlayNames,
      soloPlayerName,
      rolePack,
      roomSinglishDefault,
      targetRounds,
      botDifficulty,
      rngSeed,
      gameGeneration,
    ]
  );

  // Sync local match transitions to Firestore room when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser || isOnlineActive) return;
    if (localMatch.status === 'IN_PROGRESS' || localMatch.status === 'COMPLETED') {
      syncFirestoreRoomState(localMatch)
        .then(() => setCloudSyncStatus('Room Synced to Firestore'))
        .catch(() => {
          // Logged by handleFirestoreError
        });
    }
  }, [
    authReady,
    firebaseUser,
    isOnlineActive,
    localMatch,
    localMatch.version,
    localMatch.status,
  ]);

  // Keyboard support: Enter or Space on title screen triggers primary start CTA
  useEffect(() => {
    if (activePhase !== 'LOBBY') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStartLocalMatch('solo_bots');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhase, handleStartLocalMatch]);

  // Online Room API helper
  const sendOnlineAction = useCallback(
    async (payload: Record<string, unknown>) => {
      if (!onlineView) return;
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'CatchTheKakiLah',
        };
        if (onlineTokenRef.current) {
          headers['X-Player-Token'] = onlineTokenRef.current;
        }
        const res = await fetch(`/api/rooms/${onlineView.code}/action`, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          setOnlineError(data.error || 'Action failed');
          return;
        }
        if (data.view) {
          setOnlineView(data.view);
          setOnlineError(null);
        }
      } catch {
        setOnlineError('Network error communicating with room server');
      }
    },
    [onlineView]
  );

  // Online Room polling sync (every 1.2s while in an active online room)
  useEffect(() => {
    if (!isOnlineActive || !onlineView?.code) return;
    const interval = window.setInterval(async () => {
      try {
        const headers: Record<string, string> = {};
        if (onlineTokenRef.current) {
          headers['X-Player-Token'] = onlineTokenRef.current;
        }
        const res = await fetch(`/api/rooms/${onlineView.code}`, { headers });
        if (res.ok) {
          const data = await res.json();
          if (data.view) {
            setOnlineView(data.view);
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1200);
    return () => clearInterval(interval);
  }, [isOnlineActive, onlineView?.code]);

  // Accusation 45s countdown timer + final-10s audio ticks + Bot Inspector auto-accusation in local modes
  useEffect(() => {
    if (activePhase !== 'ACCUSATION' || !activeView.currentRound?.accusationDeadline) {
      lastTickSecondRef.current = null;
      return;
    }

    const deadline = activeView.currentRound.accusationDeadline;
    const inspectorId = activeView.currentRound.inspectorId;
    const inspectorPlayer = activeView.players.find((p) => p.id === inspectorId);

    const updateClock = () => {
      const now = Date.now();
      const msLeft = Math.max(0, deadline - now);
      const secLeft = Math.ceil(msLeft / 1000);
      setRemainingSeconds(secLeft);

      if (lastTickSecondRef.current !== secLeft) {
        lastTickSecondRef.current = secLeft;
        if (secLeft <= 10 && secLeft > 0) {
          soundFX.playTensionTick(secLeft <= 3);
        }
        if (secLeft === 30 || secLeft === 15 || secLeft === 10 || secLeft === 5) {
          setSrTimerAnnouncement(`${secLeft} seconds remaining for Inspector accusation.`);
        }
      }

      // In local mode, handle timeout or bot inspector deduction
      if (!isOnlineActive) {
        if (msLeft <= 0) {
          setLocalMatch((prev) =>
            prev.currentRoundState?.phase === 'ACCUSATION'
              ? resolveAccusation(prev, { accusedId: null, isTimeout: true, now })
              : prev
          );
          return;
        }

        // If Inspector is a Bot in local mode, automatically select & lock in after 2.8 seconds
        const elapsedMs = 45_000 - msLeft;
        if (inspectorPlayer?.isBot && elapsedMs >= 2800) {
          setLocalMatch((prev) => {
            if (prev.currentRoundState?.phase !== 'ACCUSATION') return prev;
            const suspectId = chooseBotInspectorSuspect(
              prev.currentRoundState,
              inspectorPlayer.botDifficulty,
              prev.seed
            );
            return resolveAccusation(prev, {
              accusedId: suspectId,
              isTimeout: false,
              now,
            });
          });
        }
      }
    };

    updateClock();
    const timerId = window.setInterval(updateClock, 250);
    return () => clearInterval(timerId);
  }, [
    activePhase,
    activeView.currentRound?.accusationDeadline,
    activeView.currentRound?.inspectorId,
    activeView.players,
    isOnlineActive,
  ]);

  // Create Online Room handler (supports both Express /api/rooms and static Firebase Hosting fallback)
  const handleCreateOnlineRoom = async () => {
    soundFX.unlockOnUserGesture();
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'CatchTheKakiLah',
        },
        body: JSON.stringify({
          playerName: onlinePlayerName,
          rolePack,
          singlishEnabled: roomSinglishDefault,
          targetRounds,
          botDifficulty,
          seed: rngSeed,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('STATIC_HOSTING_FALLBACK');
      }
      const data = await res.json();
      if (!res.ok) {
        setOnlineError(data.error || 'Could not create room');
        return;
      }
      onlineTokenRef.current = data.sessionToken;
      setOnlineView(data.view);
    } catch {
      // Static Firebase Hosting fallback: create room directly in client + Firestore
      const fallbackCode = generateValidRoomCode();
      const created = createMatch({
        id: `room_${Date.now()}`,
        code: fallbackCode,
        mode: 'online_room',
        rolePack,
        singlishEnabled: roomSinglishDefault,
        targetRounds,
        botDifficulty,
        seed: rngSeed,
        humanPlayers: [{ id: 'human_0', name: onlinePlayerName.trim() || 'Kaki Host' }],
      });
      setLocalMatch(startMatch(created));
    } finally {
      setOnlineLoading(false);
    }
  };

  // Join Online Room handler
  const handleJoinOnlineRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    soundFX.unlockOnUserGesture();
    if (!onlineJoinCode.trim()) {
      setOnlineError('Please enter a 5-character room code');
      return;
    }
    setOnlineLoading(true);
    setOnlineError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CatchTheKakiLah',
      };
      if (onlineTokenRef.current) {
        headers['X-Player-Token'] = onlineTokenRef.current;
      }
      const res = await fetch('/api/rooms/join', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          code: onlineJoinCode.trim().toUpperCase(),
          playerName: onlinePlayerName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setOnlineError(data.error || 'Could not join room');
        return;
      }
      onlineTokenRef.current = data.sessionToken;
      setOnlineView(data.view);
    } catch {
      setOnlineError('Failed to join online room');
    } finally {
      setOnlineLoading(false);
    }
  };

  // Phase 1 (DRAW): Handle unfolding chit and advancing
  const handleUnfoldChit = () => {
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();
    setChitUnfolded(true);
  };

  const handleConfirmChitDrawn = () => {
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();

    if (isOnlineActive) {
      sendOnlineAction({ action: 'DRAW_CHIT' });
      return;
    }

    if (selectedMode === 'pass_and_play') {
      const currentSeat = localMatch.passAndPlayViewingSeat;
      const currentPlayer = localMatch.players[currentSeat];
      let updated = markPlayerChitDrawn(localMatch, currentPlayer.id);

      // Find next human seat that has not drawn yet
      const nextHumanSeat = updated.players.findIndex(
        (p, idx) => idx > currentSeat && !p.isBot && !p.hasDrawnChit
      );

      if (nextHumanSeat !== -1) {
        updated = {
          ...updated,
          passAndPlayViewingSeat: nextHumanSeat,
          passAndPlayChitRevealed: false,
        };
        setLocalMatch(updated);
        setChitUnfolded(false);
        return;
      }

      setLocalMatch(updated);
      setChitUnfolded(false);
      return;
    }

    // Solo vs Bots
    const updated = markPlayerChitDrawn(localMatch, 'human_0');
    setLocalMatch(updated);
    setChitUnfolded(false);
  };

  // Phase 2 (INSPECTOR_REVEAL) -> Phase 3 (ACCUSATION)
  const handleBeginAccusation = () => {
    soundFX.unlockOnUserGesture();
    soundFX.playInspectorReveal();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'BEGIN_ACCUSATION' });
    } else {
      setLocalMatch((prev) => beginAccusationPhase(prev));
    }
  };

  // Phase 3 (ACCUSATION): Inspector selects a suspect
  const handleSelectSuspect = (suspectId: string) => {
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'SELECT_SUSPECT', suspectId });
    } else {
      const inspectorId = localMatch.currentRoundState?.inspectorId;
      if (!inspectorId) return;
      setLocalMatch((prev) => selectSuspect(prev, inspectorId, suspectId));
    }
  };

  // Key in a custom clue to help find (or bluff about) the Kaki
  const handlePostKakiClue = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clueInputText.trim();
    if (!trimmed) return;
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();

    const myPlayer =
      activeView.players.find((p) => p.id === activeView.myPlayerId) ??
      activeView.players[0];
    const myAvatar = getSeatPortraitUrl({
      seatOrder: myPlayer?.seatOrder ?? 0,
      gameGeneration,
      isMySeat: true,
      userCustomAvatar,
    });

    const newClue: KeyedInKakiClue = {
      id: `clue_${Date.now()}`,
      authorName: myPlayer?.name ?? 'You',
      authorAvatarUrl: myAvatar,
      text: trimmed,
      targetSuspectId: clueTargetSuspectId,
      roundNumber: activeView.currentRound?.roundNumber ?? 1,
    };

    setKeyedClues((prev) => [newClue, ...prev].slice(0, 8));
    setClueInputText('');

    // If the user explicitly linked a suspect and can control the Inspector during ACCUSATION, also target them
    if (
      clueTargetSuspectId !== 'auto' &&
      activePhase === 'ACCUSATION' &&
      canViewerControlInspector
    ) {
      handleSelectSuspect(clueTargetSuspectId);
    }
  };

  // Helper: Check if a suspect matches any keyed-in clue in the current round
  const getMatchingClueForSuspect = (
    suspect: { id: string; name: string; seatOrder: number },
    tellStrength?: string
  ): KeyedInKakiClue | undefined => {
    const roundNum = activeView.currentRound?.roundNumber ?? 1;
    return keyedClues.find((c) => {
      if (c.roundNumber !== roundNum) return false;
      if (c.targetSuspectId === suspect.id) return true;
      const lower = c.text.toLowerCase();
      if (lower.includes(suspect.name.toLowerCase().split(' ')[0])) return true;
      if (
        lower.includes(`#${suspect.seatOrder + 1}`) ||
        lower.includes(`seat ${suspect.seatOrder + 1}`)
      ) {
        return true;
      }
      if (
        tellStrength === 'nervous' &&
        (lower.includes('sweat') || lower.includes('nervous') || lower.includes('panic'))
      ) {
        return true;
      }
      if (
        tellStrength === 'subtle' &&
        (lower.includes('deflect') || lower.includes('blur') || lower.includes('point'))
      ) {
        return true;
      }
      if (
        tellStrength === 'confident' &&
        (lower.includes('steady') || lower.includes('confident') || lower.includes('vip'))
      ) {
        return true;
      }
      return false;
    });
  };

  // Phase 3 (ACCUSATION): Inspector locks in accusation
  const handleLockInAccusation = () => {
    soundFX.unlockOnUserGesture();
    const selectedId = activeView.currentRound?.selectedSuspectId;
    if (!selectedId) return;
    if (isOnlineActive) {
      sendOnlineAction({ action: 'LOCK_ACCUSATION', suspectId: selectedId });
    } else {
      setLocalMatch((prev) => resolveAccusation(prev, { accusedId: selectedId }));
    }
  };

  // Phase 4 (RESOLUTION) -> Phase 5 (ROUND_SUMMARY) -> Next Round or MATCH_END
  const handleAdvanceFromResolutionOrSummary = () => {
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'ADVANCE_PHASE' });
    } else {
      setLocalMatch((prev) => {
        const phase = prev.currentRoundState?.phase;
        if (phase === 'RESOLUTION') {
          return advanceToRoundSummary(prev);
        }
        if (phase === 'ROUND_SUMMARY') {
          return advanceNextRoundOrEndMatch(prev);
        }
        return prev;
      });
    }
  };

  // Rematch handler
  const handleRematch = () => {
    soundFX.unlockOnUserGesture();
    soundFX.playChitFlip();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'REMATCH' });
    } else {
      handleStartLocalMatch(selectedMode);
    }
  };

  // Return to Title / Lobby
  const handleReturnToLobby = () => {
    soundFX.unlockOnUserGesture();
    setOnlineView(null);
    setLocalMatch((prev) => ({
      ...prev,
      status: 'LOBBY',
      currentRound: 0,
      currentRoundState: null,
      roundHistory: [],
    }));
  };

  // Dev Panel Handlers
  const handleDevForceOutcome = (mode: 'RIGHT' | 'WRONG' | 'TIMEOUT') => {
    soundFX.unlockOnUserGesture();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'DEV_FORCE_OUTCOME', outcomeMode: mode });
    } else {
      setLocalMatch((prev) => forceRoundOutcome(prev, mode));
    }
  };

  const handleDevSkipTimer = () => {
    soundFX.unlockOnUserGesture();
    if (isOnlineActive) {
      sendOnlineAction({ action: 'DEV_SKIP_TIMER' });
    } else {
      setLocalMatch((prev) => {
        if (prev.currentRoundState?.phase === 'ACCUSATION') {
          return resolveAccusation(prev, { accusedId: null, isTimeout: true });
        }
        return forceRoundOutcome(prev, 'TIMEOUT');
      });
    }
  };

  const handleDevApplySeed = (newSeed: number) => {
    setRngSeed(newSeed);
    if (!isOnlineActive) {
      const updated = createMatch({
        id: `seeded_${Date.now()}`,
        code: generateValidRoomCode(),
        mode: selectedMode,
        rolePack,
        singlishEnabled: roomSinglishDefault,
        targetRounds,
        botDifficulty,
        seed: newSeed,
        humanPlayers: [{ id: 'human_0', name: soloPlayerName }],
      });
      setLocalMatch(
        localMatch.status === 'IN_PROGRESS' ? startMatch(updated) : updated
      );
    }
  };

  const banner = PHASE_BANNERS[activePhase];
  const currentRound = activeView.currentRound;
  const inspectorPlayer = currentRound
    ? activeView.players.find((p) => p.id === currentRound.inspectorId)
    : null;

  // Determine whether the current human viewer can control the Inspector's accusation
  const canViewerControlInspector = (() => {
    if (!currentRound || currentRound.phase !== 'ACCUSATION') return false;
    if (isOnlineActive) {
      return activeView.myPlayerId === currentRound.inspectorId;
    }
    if (selectedMode === 'pass_and_play') {
      return !inspectorPlayer?.isBot;
    }
    // In Solo vs Bots, human is human_0
    return currentRound.inspectorId === 'human_0';
  })();

  const mySecretRoleDef = activeView.mySecretAssignment
    ? getRoleDefinition(activeView.rolePack, activeView.mySecretAssignment.slotId)
    : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1C1046] via-[#152058] to-[#0E2F56] text-white flex flex-col justify-between selection:bg-cyan-400 selection:text-[#160F38]">
      {/* Screen-Reader Live Region for Timer & Phase Announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        { `${banner.step}: ${banner.title}. ${srTimerAnnouncement}` }
      </div>

      {/* Compact Game Utility Bar (<= 10% viewport height, Tropical Pop-Arcade styling) */}
      <div className="w-full border-b-2 border-cyan-400/40 bg-gradient-to-r from-[#231454] via-[#1B1D54] to-[#132954] px-3 sm:px-6 py-2.5 shadow-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          {/* Brand Title / Return to Lobby */}
          <button
            type="button"
            onClick={handleReturnToLobby}
            className="text-left font-display font-extrabold text-sm sm:text-base tracking-tight text-amber-300 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
          >
            Catch the Kaki Lah
          </button>

          {/* Match Metadata (Unboxed text with typographic separators) */}
          <div className="hidden md:flex items-center gap-2 text-xs text-cyan-200 font-mono tabular-nums">
            <span>{ROLE_PACKS[activeView.rolePack].name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeView.currentRound
                ? `Round ${activeView.currentRound.roundNumber} of ${activeView.targetRounds}`
                : `${activeView.targetRounds} Rounds`}
            </span>
            {isOnlineActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-bold">Room {activeView.code}</span>
              </>
            )}
          </div>

          {/* Interactive Utility Controls: Singlish Override, How to Play, Mute */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFX.unlockOnUserGesture();
                setLocalSinglishOverride(!effectiveSinglish);
              }}
              aria-pressed={effectiveSinglish}
              aria-label={`Singlish Banter: ${effectiveSinglish ? 'On' : 'Plain English'}`}
              className={`min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                effectiveSinglish
                  ? 'bg-pink-500/25 border-pink-400 text-pink-100'
                  : 'bg-[#291B62] border-indigo-400/45 text-indigo-100'
              }`}
            >
              {effectiveSinglish ? 'Singlish: ON' : 'English: ON'}
            </button>

            {isOnlineActive && (
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                aria-label="Open Room Invite and QR Code"
                className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[#291B62] hover:bg-indigo-700/60 border border-cyan-400/50 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 text-cyan-300" />
                <span>{activeView.code}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setAvatarModalOpen(true)}
              aria-label="Open 3D Character Creator and Photo Upload"
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-gradient-to-r from-fuchsia-600/40 to-cyan-600/40 hover:from-fuchsia-500/50 hover:to-cyan-500/50 border border-cyan-300/60 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              {userCustomAvatar ? (
                <img
                  src={userCustomAvatar}
                  alt="Your custom 3D character or photo"
                  className="w-5 h-5 rounded-full object-cover border border-amber-300"
                />
              ) : (
                <Camera className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>3D Character / Photo</span>
            </button>

            <button
              type="button"
              onClick={() => setHowToPlayOpen(true)}
              aria-label="Open How to Play Rules Drawer"
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[#291B62] hover:bg-indigo-700/60 border border-amber-400/50 text-amber-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">How to Play</span>
            </button>

            {firebaseUser ? (
              <button
                type="button"
                onClick={() => signOutUser()}
                aria-label="Sign Out of Firebase Cloud Sync"
                className="min-h-[38px] px-2.5 py-1 rounded-xl bg-emerald-950/80 hover:bg-emerald-900/70 border border-emerald-400/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {firebaseUser.displayName || firebaseUser.email || 'Cloud Active'}
                </span>
                <LogOut className="w-3 h-3 opacity-80" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  signInWithGooglePopup().catch(() => {
                    setCloudSyncStatus('Sign-in popup closed');
                  });
                }}
                aria-label="Sign in with Google for Firebase Cloud Persistence"
                className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[#291B62] hover:bg-indigo-700/60 border border-cyan-400/45 text-cyan-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-cyan-300" />
                <span className="hidden sm:inline">Cloud Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const nextMuted = !muted;
                setMuted(nextMuted);
                soundFX.setMuted(nextMuted);
              }}
              aria-label={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#291B62] hover:bg-indigo-700/60 border border-indigo-400/45 flex items-center justify-center text-cyan-200"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Playfield Container (375px mobile-first up to 1080px centered arena) */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 flex flex-col gap-5">
        {/* Single Unified Phase Banner */}
        <section
          aria-label="Current Game Phase Banner"
          className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-[#361670] via-[#1F276D] to-[#133A63] p-4 sm:p-5 shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold tracking-wider text-amber-300">
              {banner.step}
            </span>
            {activePhase !== 'LOBBY' && (
              <span className="font-mono tabular-nums text-xs font-semibold text-cyan-200">
                Round {activeView.currentRound?.roundNumber ?? 1} / {activeView.targetRounds} ·{' '}
                {ROLE_PACKS[activeView.rolePack].name}
              </span>
            )}
          </div>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white mt-1">
            {banner.title}
          </h1>
          <p className="text-xs sm:text-sm text-cyan-100 mt-1">{banner.instruction}</p>
        </section>

        {/* =====================================================================
            PHASE 0: LOBBY / TITLE SCREEN
           ===================================================================== */}
        {activePhase === 'LOBBY' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Column: Title Emblem, One-Tap Practice Round CTA & Mode Configuration */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border-2 border-indigo-400/45 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl space-y-5">
              <div className="space-y-4">
                <KopitiamTitleEmblem className="w-full" />

                {/* Primary Hero CTA: Practice Round vs Bots (data-start="true") */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-[#3A176D] via-[#262169] to-[#163464] border-2 border-amber-400/60 shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="font-display font-bold text-base text-amber-300">
                        First Time at the Kopitiam Table?
                      </div>
                      <p className="text-xs text-cyan-100 mt-0.5">
                        Jump straight into an interactive 5-player practice match against 4 kopitiam bots.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-start="true"
                      onClick={() => handleStartLocalMatch('solo_bots')}
                      className="min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm sm:text-base shadow-lg transition-transform active:scale-98 whitespace-nowrap shrink-0"
                    >
                      Practice Round vs Bots
                    </button>
                  </div>
                </div>

                {/* Mode Selector Tabs: (a) Solo vs Bots, (b) Pass-and-Play, (c) Online Room */}
                <div>
                  <label className="block font-mono text-xs font-bold text-cyan-300 mb-2">
                    SELECT GAME MODE
                  </label>
                  <div className="grid grid-cols-3 gap-2 p-1.5 bg-[#140E36] rounded-xl border border-indigo-400/45">
                    <button
                      type="button"
                      onClick={() => setSelectedMode('solo_bots')}
                      className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        selectedMode === 'solo_bots'
                          ? 'bg-gradient-to-r from-cyan-400 to-emerald-400 text-[#160F38] font-bold shadow'
                          : 'text-indigo-100 hover:text-cyan-200'
                      }`}
                    >
                      <Bot className="w-4 h-4 shrink-0" />
                      <span>Solo vs Bots</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode('pass_and_play')}
                      className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        selectedMode === 'pass_and_play'
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#160F38] font-bold shadow'
                          : 'text-indigo-100 hover:text-amber-200'
                      }`}
                    >
                      <Smartphone className="w-4 h-4 shrink-0" />
                      <span>Pass &amp; Play</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMode('online_room')}
                      className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        selectedMode === 'online_room'
                          ? 'bg-gradient-to-r from-pink-400 to-rose-400 text-[#160F38] font-bold shadow'
                          : 'text-indigo-100 hover:text-pink-200'
                      }`}
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>Online Room</span>
                    </button>
                  </div>
                </div>

                {/* Role Pack, Rounds, Bot Difficulty & Singlish Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-mono text-xs font-bold text-cyan-300 mb-1.5">
                      ROLE PACK
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#140E36] rounded-xl border border-indigo-400/45">
                      <button
                        type="button"
                        onClick={() => setRolePack('singapore_heist')}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          rolePack === 'singapore_heist'
                            ? 'bg-cyan-400/25 border border-cyan-300 text-white'
                            : 'text-indigo-100 hover:text-cyan-200'
                        }`}
                      >
                        Singapore Heist
                      </button>
                      <button
                        type="button"
                        onClick={() => setRolePack('classic_heritage')}
                        className={`min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          rolePack === 'classic_heritage'
                            ? 'bg-amber-400/25 border border-amber-300 text-white'
                            : 'text-indigo-100 hover:text-amber-200'
                        }`}
                      >
                        Classic Heritage
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-mono text-xs font-bold text-cyan-300 mb-1.5">
                      MATCH LENGTH &amp; BOT LEVEL
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="grid grid-cols-2 gap-1 p-1 bg-[#140E36] rounded-xl border border-indigo-400/45 flex-1">
                        {([5, 10] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setTargetRounds(r)}
                            className={`min-h-[38px] px-2 py-1 rounded-lg text-xs font-mono font-bold transition-colors whitespace-nowrap ${
                              targetRounds === r
                                ? 'bg-pink-500/30 border border-pink-300 text-white'
                                : 'text-indigo-100'
                            }`}
                          >
                            {r} Rnds
                          </button>
                        ))}
                      </div>
                      <select
                        aria-label="Bot Difficulty"
                        value={botDifficulty}
                        onChange={(e) => setBotDifficulty(e.target.value as BotDifficulty)}
                        className="min-h-[42px] px-2.5 py-1.5 rounded-xl bg-[#140E36] border border-cyan-400/45 text-xs font-semibold text-cyan-100"
                      >
                        <option value="easy">Easy Bots</option>
                        <option value="medium">Medium Bots</option>
                        <option value="hard">Hard Bots</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Mode-Specific Setup Form */}
                {selectedMode === 'solo_bots' && (
                  <div className="p-4 rounded-xl bg-[#16103C] border border-cyan-400/40 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="solo-player-name"
                        className="block text-xs font-semibold text-cyan-100"
                      >
                        Your Kopitiam Seat Name &amp; 3D Character / Photo
                      </label>
                      <button
                        type="button"
                        onClick={() => setAvatarModalOpen(true)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-pink-500/25 hover:bg-pink-500/35 border border-pink-400/60 text-pink-100 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5 text-amber-300" />
                        <span>{userCustomAvatar ? 'Edit 3D Character' : 'Create 3D Character'}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setAvatarModalOpen(true)}
                        title="Click to upload your photo or create a 3D character"
                        className="w-11 h-11 rounded-xl overflow-hidden border-2 border-cyan-300 bg-[#23195A] shrink-0"
                      >
                        <img
                          src={getSeatPortraitUrl({
                            seatOrder: 0,
                            gameGeneration,
                            isMySeat: true,
                            userCustomAvatar,
                          })}
                          alt="Your active seat portrait"
                          className="w-full h-full object-cover object-top"
                        />
                      </button>
                      <input
                        id="solo-player-name"
                        type="text"
                        maxLength={24}
                        value={soloPlayerName}
                        onChange={(e) => setSoloPlayerName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#221756] border border-indigo-400/50 text-sm text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartLocalMatch('solo_bots')}
                      className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-[#160F38] font-display font-extrabold text-base shadow-lg transition-colors"
                    >
                      Start Solo Match vs 4 Bots (New Portraits Every Game)
                    </button>
                  </div>
                )}

                {selectedMode === 'pass_and_play' && (
                  <div className="p-4 rounded-xl bg-[#16103C] border border-amber-400/40 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-200">
                        Human Players Sharing This Device (Bots fill to 5)
                      </span>
                      <div className="flex items-center gap-1">
                        {[2, 3, 4, 5].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setPassAndPlayCount(cnt)}
                            className={`min-w-[36px] min-h-[36px] px-2.5 rounded-lg font-mono text-xs font-bold border ${
                              passAndPlayCount === cnt
                                ? 'bg-amber-400 text-[#160F38] border-amber-300'
                                : 'bg-[#221756] text-indigo-100 border-indigo-400/45'
                            }`}
                          >
                            {cnt}P
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {Array.from({ length: passAndPlayCount }, (_, idx) => (
                        <input
                          key={idx}
                          type="text"
                          aria-label={`Pass and Play Player ${idx + 1} Name`}
                          maxLength={24}
                          value={passAndPlayNames[idx] ?? ''}
                          onChange={(e) => {
                            const next = [...passAndPlayNames];
                            next[idx] = e.target.value;
                            setPassAndPlayNames(next);
                          }}
                          className="min-h-[42px] px-3 py-1.5 rounded-xl bg-[#221756] border border-indigo-400/50 text-xs text-white"
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartLocalMatch('pass_and_play')}
                      className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-base shadow-lg transition-colors"
                    >
                      Start Pass-and-Play Table ({passAndPlayCount} Humans + {5 - passAndPlayCount} Bots)
                    </button>
                  </div>
                )}

                {selectedMode === 'online_room' && !isOnlineActive && (
                  <div className="p-4 rounded-xl bg-[#16103C] border border-pink-400/45 space-y-3">
                    <div>
                      <label
                        htmlFor="online-player-name"
                        className="block text-xs font-semibold text-pink-200 mb-1"
                      >
                        Your Player Name (Sanitized &amp; Profanity-Filtered)
                      </label>
                      <input
                        id="online-player-name"
                        type="text"
                        maxLength={24}
                        value={onlinePlayerName}
                        onChange={(e) => setOnlinePlayerName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#221756] border border-indigo-400/50 text-sm text-white"
                      />
                    </div>

                    {onlineError && (
                      <div
                        role="alert"
                        className="p-2.5 rounded-xl bg-rose-950/85 border border-rose-400/70 text-xs text-rose-200"
                      >
                        {onlineError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={onlineLoading}
                        onClick={handleCreateOnlineRoom}
                        className="min-h-[48px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-400 via-rose-400 to-amber-400 hover:from-pink-300 hover:to-amber-300 text-[#160F38] font-display font-extrabold text-sm shadow-lg transition-colors"
                      >
                        {onlineLoading ? 'Creating...' : 'Create Online Room'}
                      </button>

                      <form onSubmit={handleJoinOnlineRoom} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label="5-Character Room Code"
                          placeholder="CODE (e.g. KAKI5)"
                          maxLength={5}
                          value={onlineJoinCode}
                          onChange={(e) => setOnlineJoinCode(e.target.value.toUpperCase())}
                          className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-[#221756] border border-cyan-400/50 font-mono uppercase text-sm text-amber-200"
                        />
                        <button
                          type="submit"
                          disabled={onlineLoading}
                          className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#2E1F72] hover:bg-indigo-700/70 border border-cyan-400/50 text-cyan-100 font-display font-bold text-sm shrink-0"
                        >
                          Join
                        </button>
                      </form>
                    </div>
                  </div>
                )}

                {selectedMode === 'online_room' && isOnlineActive && (
                  <div className="p-4 rounded-xl bg-[#16103C] border border-cyan-400/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs text-cyan-200">Online Room Active</div>
                        <div className="font-mono font-bold text-2xl text-amber-300 tracking-widest">
                          {activeView.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInviteModalOpen(true)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#291B66] border border-cyan-400/45 text-cyan-100 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Invite / QR</span>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {activeView.players.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#221756] border border-indigo-400/40 text-xs"
                        >
                          <span className="font-semibold text-white">
                            Seat {p.seatOrder + 1}: {p.name}
                          </span>
                          <span className="font-mono text-cyan-200">
                            {p.isBot ? `Bot (${p.botDifficulty})` : 'Human Connected'}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => sendOnlineAction({ action: 'START_MATCH' })}
                      className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-base shadow-lg transition-colors"
                    >
                      Deal Round 1 Chits Now
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Single-Line Control Hint at Bottom of Title Panel */}
              <div className="pt-2 border-t border-indigo-400/30 text-center text-xs text-cyan-200/90">
                Press Enter or Space to start Practice Round · Tap role cards on the right to inspect pack art
              </div>
            </div>

            {/* Right Column: Live Role Pack Character Showcase (5 Stylized 3D-Look Cards that change every new game) */}
            <div className="lg:col-span-5 rounded-2xl border-2 border-indigo-400/45 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display font-bold text-lg text-amber-300">
                    {ROLE_PACKS[rolePack].name} Pack
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      soundFX.unlockOnUserGesture();
                      soundFX.playChitFlip();
                      setGameGeneration((g) => g + 1);
                    }}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#2C1D6A] hover:bg-indigo-700/60 border border-cyan-400/50 text-cyan-100 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-cyan-300" />
                    <span>New Portraits (#{gameGeneration + 1})</span>
                  </button>
                </div>
                <p className="text-xs text-cyan-100 mt-0.5">
                  {ROLE_PACKS[rolePack].tagline} · Character images rotate automatically every new game!
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    'authority_high_a',
                    'authority_high_b',
                    'authority_mid',
                    'inspector',
                  ] as const
                ).map((slotId) => {
                  const rotated = getRotatedRolePortraitUrl(slotId, gameGeneration);
                  return (
                    <RoleCard3D
                      key={slotId}
                      role={getRoleDefinition(rolePack, slotId)}
                      overrideImageUrl={rotated.imageUrl}
                      personaBadge={rotated.personaName}
                      compact
                    />
                  );
                })}
              </div>

              {/* Featured 5th Role Card: The Kaki / The Thief */}
              {(() => {
                const rotatedKaki = getRotatedRolePortraitUrl('thief', gameGeneration);
                return (
                  <RoleCard3D
                    role={getRoleDefinition(rolePack, 'thief')}
                    overrideImageUrl={rotatedKaki.imageUrl}
                    personaBadge={rotatedKaki.personaName}
                    compact
                  />
                );
              })()}

              {/* Firebase Firestore Cloud Persistence & Match History Panel */}
              <div className="p-3.5 rounded-xl bg-[#16103C] border border-cyan-400/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-cyan-300">
                    <Cloud className="w-3.5 h-3.5 text-cyan-300" />
                    <span>FIREBASE FIRESTORE &amp; CLOUD HOSTING</span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-300">
                    {cloudSyncStatus}
                  </span>
                </div>

                {firebaseUser ? (
                  <div className="space-y-2">
                    <div className="text-xs text-indigo-100">
                      Signed in as <strong className="text-amber-300">{firebaseUser.email || firebaseUser.displayName}</strong>. Completed matches &amp; rooms sync automatically to Firestore.
                    </div>
                    {cloudHistory.length > 0 ? (
                      <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                        {cloudHistory.map((item) => (
                          <div
                            key={item.matchId}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#231858] border border-indigo-400/40 text-xs"
                          >
                            <span className="truncate text-white">
                              #{item.rank} · {item.finalScore} pts ({item.targetRounds}R)
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] text-cyan-200">
                                {item.correctAccusations}C / {item.heistsPulledOff}H
                              </span>
                              <button
                                type="button"
                                aria-label="Delete Match Record"
                                onClick={() => {
                                  deleteMatchHistoryItem(item.matchId)
                                    .then(() => loadMyMatchHistory())
                                    .then(setCloudHistory)
                                    .catch(() => {});
                                }}
                                className="text-indigo-200 hover:text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-indigo-200">
                        No saved cloud matches yet—complete a 5 or 10 round match to record your standings in Firestore.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-indigo-100">
                      Play immediately offline/locally, or sign in with Google to save rooms &amp; match history in Firebase Firestore.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        signInWithGooglePopup().catch(() => {
                          setCloudSyncStatus('Sign-in cancelled');
                        });
                      }}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-300/60 text-cyan-100 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 1: DRAW (SECRET CHIT PEEK + PASS-AND-PLAY PRIVACY COVER)
           ===================================================================== */}
        {activePhase === 'DRAW' && currentRound && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl space-y-5">
              {selectedMode === 'pass_and_play' && (
                <div className="p-3.5 rounded-xl bg-amber-500/20 border border-amber-400/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-amber-300 shrink-0" />
                    <div>
                      <div className="text-xs font-mono uppercase text-amber-300">
                        PASS-AND-PLAY PRIVACY HANDOFF
                      </div>
                      <div className="font-display font-bold text-base text-white">
                        Pass Device to:{' '}
                        {localMatch.players[localMatch.passAndPlayViewingSeat]?.name}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-amber-200">
                    Seat {localMatch.passAndPlayViewingSeat + 1} / 5
                  </span>
                </div>
              )}

              {/* Single Shared 3D Hero Stage: Kopitiam Chit Unfold */}
              <ErrorBoundary>
                <HeroStage3D
                  mode="CHIT_UNFOLD"
                  isUnfolded={chitUnfolded}
                  role={mySecretRoleDef}
                  force2DFallback={force2DFallback}
                  onInteract={handleUnfoldChit}
                />
              </ErrorBoundary>

              {/* Tap / Swipe Cover & Primary CTA */}
              {!chitUnfolded ? (
                <div className="space-y-3 text-center">
                  <p className="text-xs sm:text-sm text-cyan-100">
                    Make sure nobody else is peeking at your screen, then tap below to unfold your secret chit.
                  </p>
                  <button
                    type="button"
                    onClick={handleUnfoldChit}
                    className="w-full min-h-[52px] py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-base shadow-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <Eye className="w-5 h-5" />
                    <span>Tap to Unfold &amp; Peek at Secret Chit</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#2A1B66] border border-cyan-400/50 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-cyan-300">YOUR SECRET ROLE</div>
                      <div className="font-display font-extrabold text-xl text-white">
                        {mySecretRoleDef?.displayName}
                      </div>
                      <p className="text-xs text-indigo-100 mt-0.5">
                        {mySecretRoleDef?.description}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-lg font-bold text-amber-300">
                        {mySecretRoleDef?.basePoints} PTS
                      </div>
                      <div className="text-[11px] text-cyan-200">Base Value</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmChitDrawn}
                    className="w-full min-h-[52px] py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-[#160F38] font-display font-extrabold text-base shadow-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <EyeOff className="w-5 h-5" />
                    <span>
                      {selectedMode === 'pass_and_play'
                        ? 'Hide Chit & Pass to Next Player'
                        : 'Memorized! Close Chit & Proceed'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Your Secret Character Card (or Sealed Cover) */}
            <div className="lg:col-span-5">
              {chitUnfolded && mySecretRoleDef ? (
                (() => {
                  const myPlayer = activeView.players.find(
                    (p) => p.id === activeView.myPlayerId
                  );
                  const mySeatAvatar = getSeatPortraitUrl({
                    seatOrder: myPlayer?.seatOrder ?? 0,
                    gameGeneration,
                    isMySeat: true,
                    userCustomAvatar,
                  });
                  const rotated = activeView.mySecretAssignment
                    ? getRotatedRolePortraitUrl(
                        activeView.mySecretAssignment.slotId,
                        gameGeneration
                      )
                    : null;
                  return (
                    <RoleCard3D
                      role={mySecretRoleDef}
                      overrideImageUrl={userCustomAvatar || rotated?.imageUrl || null}
                      playerAvatarUrl={mySeatAvatar}
                      playerName={myPlayer?.name ?? 'Your Seat'}
                    />
                  );
                })()
              ) : (
                <div className="rounded-2xl border-2 border-indigo-400/45 bg-gradient-to-b from-[#231557] to-[#181342] p-6 text-center space-y-4 shadow-xl">
                  <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden bg-[#2F1F74] border-2 border-cyan-400/60 flex items-center justify-center text-amber-300 font-mono font-bold text-3xl">
                    {userCustomAvatar ? (
                      <img
                        src={userCustomAvatar}
                        alt="Your custom photo or avatar"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      '?'
                    )}
                  </div>
                  <h2 className="font-display font-bold text-lg text-amber-300">
                    Chit Currently Sealed
                  </h2>
                  <p className="text-xs text-cyan-100 leading-relaxed">
                    Your role card will appear here as soon as you tap the unfold button. You can also tap <strong>3D Character / Photo</strong> in the top bar anytime to build your 3D character!
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 2: INSPECTOR_REVEAL (PUBLIC INSPECTOR STEPS FORWARD)
           ===================================================================== */}
        {activePhase === 'INSPECTOR_REVEAL' && currentRound && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5">
              <RoleCard3D
                role={getRoleDefinition(activeView.rolePack, 'inspector')}
                overrideImageUrl={getSeatPortraitUrl({
                  seatOrder: inspectorPlayer?.seatOrder ?? 0,
                  gameGeneration,
                  isMySeat: inspectorPlayer?.id === activeView.myPlayerId,
                  userCustomAvatar,
                })}
                playerAvatarUrl={getSeatPortraitUrl({
                  seatOrder: inspectorPlayer?.seatOrder ?? 0,
                  gameGeneration,
                  isMySeat: inspectorPlayer?.id === activeView.myPlayerId,
                  userCustomAvatar,
                })}
                playerName={inspectorPlayer?.name ?? 'Inspector'}
              />
            </div>

            <div className="lg:col-span-7 rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl space-y-5">
              <div className="space-y-2">
                <div className="font-mono text-xs font-bold text-cyan-300">
                  PUBLIC BADGE REVEALED
                </div>
                <h2 className="font-display font-extrabold text-2xl text-white">
                  {inspectorPlayer?.name} is the{' '}
                  {getRoleDefinition(activeView.rolePack, 'inspector').displayName}!
                </h2>
                <p className="text-sm text-cyan-100 leading-relaxed">
                  The other 4 seats hold <strong>3 Authorities</strong> and <strong>1 Kaki</strong>. None of the 4 suspects can reveal their chits—only their words, keyed-in clues, and bluffing tells can guide the Inspector!
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {activeView.players
                  .filter((p) => p.id !== currentRound.inspectorId)
                  .map((suspect) => {
                    const seatAvatar = getSeatPortraitUrl({
                      seatOrder: suspect.seatOrder,
                      gameGeneration,
                      isMySeat: suspect.id === activeView.myPlayerId,
                      userCustomAvatar,
                    });
                    return (
                      <div
                        key={suspect.id}
                        className="p-3 rounded-xl bg-[#2B1B66] border border-cyan-400/40 text-center"
                      >
                        <img
                          src={seatAvatar}
                          alt={`${suspect.name} portrait`}
                          className="w-12 h-12 mx-auto rounded-xl object-cover object-top border-2 border-amber-300/70 mb-1.5"
                        />
                        <div className="font-display font-bold text-xs text-white truncate">
                          {suspect.name}
                        </div>
                        <div className="text-[11px] text-cyan-200">Hidden Suspect</div>
                      </div>
                    );
                  })}
              </div>

              <button
                type="button"
                onClick={handleBeginAccusation}
                className="w-full min-h-[52px] py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-base shadow-lg transition-colors"
              >
                Start 45-Second Interrogation &amp; Accusation
              </button>
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 3: ACCUSATION (45s DEADLINE, SUSPECT TELLS & LOCK-IN)
           ===================================================================== */}
        {activePhase === 'ACCUSATION' && currentRound && (
          <div className="space-y-5">
            {/* Timer & Inspector Status Bar */}
            <div className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-[#27165E] via-[#1E205E] to-[#152E5B] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-sky-500/25 border-2 border-sky-300 flex items-center justify-center text-sky-200 shrink-0">
                  <RoleSymbolIcon symbolName="StarShield" className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs font-mono font-bold text-amber-300">
                    ACTIVE INSPECTOR ON DUTY (500 PTS AT STAKE)
                  </div>
                  <div className="font-display font-bold text-lg text-white">
                    {inspectorPlayer?.name}{' '}
                    {canViewerControlInspector
                      ? '(Your Turn to Accuse!)'
                      : inspectorPlayer?.isBot
                      ? '(Bot Inspector Deliberating...)'
                      : '(Inspecting Suspects...)'}
                  </div>
                </div>
              </div>

              {/* 45s Server-Backed Countdown Readout */}
              <div
                className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl border-2 font-mono tabular-nums ${
                  remainingSeconds <= 10
                    ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                    : 'bg-[#140E36] border-cyan-400/50 text-amber-300'
                }`}
              >
                <Clock className="w-5 h-5 shrink-0" />
                <div>
                  <div className="text-[10px] uppercase tracking-wider opacity-85">
                    DEADLINE
                  </div>
                  <div className="text-xl font-extrabold">{remainingSeconds}s</div>
                </div>
              </div>
            </div>

            {/* Interactive "Key In Clue to Find the Kaki" Deduction Bar */}
            <div className="rounded-2xl border-2 border-indigo-400/45 bg-gradient-to-b from-[#231557] to-[#181342] p-4 sm:p-5 space-y-3 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="font-mono text-xs font-bold text-cyan-300">
                    KEY IN CLUE TO FIND THE KAKI
                  </span>
                </div>
                <span className="text-xs text-indigo-100">
                  Enter a clue (e.g. &ldquo;Sweating tell&rdquo;, &ldquo;Seat #2&rdquo;, or pick a suspect) to flag matching suspects!
                </span>
              </div>

              <form
                onSubmit={handlePostKakiClue}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <select
                  aria-label="Suspect Linked to Clue"
                  value={clueTargetSuspectId}
                  onChange={(e) => setClueTargetSuspectId(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#140E36] border border-cyan-400/45 text-xs font-semibold text-cyan-100 shrink-0"
                >
                  <option value="auto">Auto-Match Clue Text</option>
                  {activeView.players
                    .filter((p) => p.id !== currentRound.inspectorId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        Suspect #{s.seatOrder + 1}: {s.name}
                      </option>
                    ))}
                </select>

                <input
                  type="text"
                  aria-label="Key in clue to find the Kaki"
                  placeholder="Type a clue to find the Kaki (e.g. 'Watch who is sweating or deflecting!')"
                  maxLength={120}
                  value={clueInputText}
                  onChange={(e) => setClueInputText(e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#140E36] border border-cyan-400/45 text-xs sm:text-sm text-white"
                />

                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-[#160F38] font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shrink-0 shadow"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Post Clue</span>
                </button>
              </form>

              {keyedClues.filter((c) => c.roundNumber === currentRound.roundNumber).length > 0 && (
                <div className="pt-2 border-t border-indigo-400/35 space-y-1.5">
                  <div className="text-[11px] font-mono text-amber-300">
                    ACTIVE CLUE BOARD (ROUND {currentRound.roundNumber}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {keyedClues
                      .filter((c) => c.roundNumber === currentRound.roundNumber)
                      .map((clue) => (
                        <div
                          key={clue.id}
                          className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#2C1D6B] border border-cyan-300/60 text-xs text-white"
                        >
                          <img
                            src={clue.authorAvatarUrl}
                            alt={clue.authorName}
                            className="w-5 h-5 rounded-full object-cover border border-amber-300 shrink-0"
                          />
                          <span className="font-semibold text-amber-300">{clue.authorName}:</span>
                          <span>“{clue.text}”</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* 4 Hidden Suspect Cards with Rotated Portraits, Custom Avatar Support & Probabilistic Banter / Tells */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {activeView.players
                .filter((p) => p.id !== currentRound.inspectorId)
                .map((suspect) => {
                  const cue = currentRound.banterCues[suspect.id];
                  const isSelected = currentRound.selectedSuspectId === suspect.id;
                  const seatPortrait = getSeatPortraitUrl({
                    seatOrder: suspect.seatOrder,
                    gameGeneration,
                    isMySeat: suspect.id === activeView.myPlayerId,
                    userCustomAvatar,
                  });
                  const matchedClue = getMatchingClueForSuspect(suspect, cue?.tellStrength);

                  return (
                    <div
                      key={suspect.id}
                      className={`rounded-2xl border-2 p-4 sm:p-5 transition-all flex flex-col justify-between gap-4 ${
                        isSelected
                          ? 'bg-gradient-to-b from-[#3A1A78] to-[#231757] border-amber-300 ring-2 ring-amber-300/60 shadow-xl'
                          : matchedClue
                          ? 'bg-gradient-to-b from-[#311A6E] to-[#1D164F] border-cyan-300 shadow-lg'
                          : 'bg-gradient-to-b from-[#251659] to-[#181342] border-indigo-400/45 hover:border-cyan-400/60 shadow-md'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-[#2E1E6E] border-2 border-cyan-300/60 shrink-0">
                              <img
                                src={seatPortrait}
                                alt={`${suspect.name} portrait`}
                                className="w-full h-full object-cover object-top"
                              />
                              <span className="absolute bottom-0 right-0 px-1 rounded-tl bg-[#160F38]/95 font-mono text-[10px] font-bold text-amber-300">
                                #{suspect.seatOrder + 1}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-display font-bold text-base text-white truncate">
                                {suspect.name}
                              </h3>
                              <div className="text-xs text-cyan-200 font-mono tabular-nums">
                                Match Score: {suspect.totalScore} pts · Role Hidden
                              </div>
                            </div>
                          </div>

                          {cue && (
                            <span className="text-xs font-mono font-bold text-amber-300 shrink-0">
                              {cue.tellStrength === 'nervous'
                                ? 'Sweating Tell'
                                : cue.tellStrength === 'confident'
                                ? 'Steady Alibi'
                                : 'Deflecting'}
                            </span>
                          )}
                        </div>

                        {matchedClue && (
                          <div className="px-2.5 py-1 rounded-lg bg-cyan-500/25 border border-cyan-300/70 text-[11px] font-mono text-cyan-100 flex items-center gap-1.5">
                            <Search className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span className="truncate">
                              Matches Clue: “{matchedClue.text}”
                            </span>
                          </div>
                        )}

                        {/* Banter Speech Bubble */}
                        {cue && (
                          <blockquote className="p-3 rounded-xl bg-[#140E36] border border-indigo-400/40 text-xs sm:text-sm italic text-cyan-100 leading-relaxed">
                            “{cue.line}”
                          </blockquote>
                        )}
                      </div>

                      {/* Suspect Selection Button */}
                      <button
                        type="button"
                        disabled={!canViewerControlInspector}
                        onClick={() => handleSelectSuspect(suspect.id)}
                        aria-pressed={isSelected}
                        className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl font-display font-bold text-xs sm:text-sm transition-colors ${
                          isSelected
                            ? 'bg-gradient-to-r from-amber-300 to-orange-400 text-[#160F38]'
                            : canViewerControlInspector
                            ? 'bg-[#2E1E6E] hover:bg-indigo-700/70 border border-cyan-400/50 text-cyan-100'
                            : 'bg-[#1D1546] text-indigo-300/70 cursor-not-allowed'
                        }`}
                      >
                        {isSelected
                          ? `Suspect Targeted: ${suspect.name}`
                          : canViewerControlInspector
                          ? `Target ${suspect.name} as Suspect`
                          : 'Waiting for Inspector Selection'}
                      </button>
                    </div>
                  );
                })}
            </div>

            {/* Single Primary CTA: Lock In Accusation */}
            <div className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-r from-[#27165E] to-[#17285A] p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
              <div className="text-xs sm:text-sm text-cyan-100">
                {currentRound.selectedSuspectId ? (
                  <>
                    Targeting{' '}
                    <strong className="text-amber-300">
                      {
                        activeView.players.find(
                          (p) => p.id === currentRound.selectedSuspectId
                        )?.name
                      }
                    </strong>
                    . You can still switch suspects before locking in!
                  </>
                ) : (
                  'Select one of the 4 hidden suspects above to prepare your official accusation.'
                )}
              </div>

              <button
                type="button"
                disabled={!canViewerControlInspector || !currentRound.selectedSuspectId}
                onClick={handleLockInAccusation}
                className={`w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl font-display font-extrabold text-sm sm:text-base transition-colors whitespace-nowrap ${
                  canViewerControlInspector && currentRound.selectedSuspectId
                    ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] shadow-lg'
                    : 'bg-[#241A54] text-indigo-300/60 cursor-not-allowed'
                }`}
              >
                Lock In Accusation Now
              </button>
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 4: RESOLUTION (3D HERO MOMENT + ALL 5 CHITS REVEALED)
           ===================================================================== */}
        {activePhase === 'RESOLUTION' && currentRound && (
          <div className="space-y-5">
            {/* Shared 3D Hero Stage: Heist vs Case Cracked */}
            <ErrorBoundary>
              <HeroStage3D
                mode="RESOLUTION_HEIST"
                outcome={currentRound.outcome}
                force2DFallback={force2DFallback}
              />
            </ErrorBoundary>

            {/* Verdict Banner */}
            <div
              className={`rounded-2xl border-2 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg ${
                currentRound.outcome === 'CAUGHT'
                  ? 'bg-emerald-950/75 border-emerald-400'
                  : 'bg-rose-950/75 border-rose-400'
              }`}
            >
              <div className="space-y-1">
                <div className="font-mono text-xs font-bold uppercase tracking-wider text-amber-300">
                  {currentRound.outcome === 'CAUGHT'
                    ? `CASE CRACKED · +${AUTHORITY_CASE_CRACKED_BONUS} BONUS TO ALL AUTHORITIES`
                    : currentRound.outcome === 'ESCAPED_TIMEOUT'
                    ? '45s TIMER EXPIRED · KAKI ESCAPED WITH 500 PTS!'
                    : 'WRONG ACCUSATION · KAKI STOLE 500 PTS!'}
                </div>
                <h2 className="font-display font-extrabold text-xl text-white">
                  “{currentRound.resolutionHeadline}”
                </h2>
              </div>

              <button
                type="button"
                onClick={handleAdvanceFromResolutionOrSummary}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm sm:text-base shadow-lg whitespace-nowrap shrink-0"
              >
                View Round Standings Recap
              </button>
            </div>

            {/* All 5 Revealed Role Cards (Using Per-Game Rotated Portraits & Custom User Photo/Avatar) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {activeView.players.map((player) => {
                const pubRole = currentRound.publicRoles[player.id];
                const slotId = pubRole?.slotId ?? 'thief';
                const roleDef = getRoleDefinition(activeView.rolePack, slotId);
                const seatPortrait = getSeatPortraitUrl({
                  seatOrder: player.seatOrder,
                  gameGeneration,
                  isMySeat: player.id === activeView.myPlayerId,
                  userCustomAvatar,
                });
                return (
                  <RoleCard3D
                    key={player.id}
                    role={roleDef}
                    overrideImageUrl={seatPortrait}
                    playerAvatarUrl={seatPortrait}
                    playerName={player.name}
                    pointsAwarded={pubRole?.pointsAwarded ?? 0}
                    compact
                    isSelected={currentRound.accusedId === player.id}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 5: ROUND_SUMMARY (SCOREBOARD & NEXT ROUND CTA)
           ===================================================================== */}
        {activePhase === 'ROUND_SUMMARY' && currentRound && (
          <div className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-indigo-400/35">
              <div>
                <h2 className="font-display font-extrabold text-xl text-amber-300">
                  End of Round {currentRound.roundNumber} Standings
                </h2>
                <p className="text-xs text-cyan-100 mt-0.5">
                  Tie-break order: Total Points, then Most Correct Accusations as Inspector, then Shared Rank.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAdvanceFromResolutionOrSummary}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm sm:text-base shadow-lg whitespace-nowrap"
              >
                {activeView.currentRound &&
                activeView.currentRound.roundNumber >= activeView.targetRounds
                  ? 'Finish Match & Crown Awards'
                  : `Deal Round ${(activeView.currentRound?.roundNumber ?? 1) + 1} Chits`}
              </button>
            </div>

            <div className="space-y-2.5">
              {activeView.standings.map((st) => {
                const pubRole = currentRound.publicRoles[st.playerId];
                const roleDef = pubRole?.slotId
                  ? getRoleDefinition(activeView.rolePack, pubRole.slotId)
                  : null;

                return (
                  <div
                    key={st.playerId}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#2A1B66] border border-indigo-400/45"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#140E36] border border-cyan-400/50 flex items-center justify-center font-mono font-bold text-sm text-amber-300 shrink-0">
                        #{st.rank}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                          {st.name}
                        </div>
                        <div className="text-xs text-cyan-100 truncate">
                          Round Role: {roleDef?.displayName ?? 'Hidden'} (+
                          {pubRole?.pointsAwarded ?? 0} pts) · Catches: {st.correctAccusations} · Heists: {st.successfulStealsAndEscapes}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-base sm:text-lg font-extrabold text-amber-300">
                        {st.totalScore} PTS
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =====================================================================
            PHASE 6: MATCH_END (FINAL PODIUM, AWARDS & REMATCH)
           ===================================================================== */}
        {activePhase === 'MATCH_END' && (
          <div className="space-y-6">
            {/* Final Podium & Awards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeView.awards.map((award) => (
                <div
                  key={award.key}
                  className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#311A6E] to-[#1A1344] p-5 shadow-xl flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-amber-300 mb-2">
                      <span className="font-mono text-xs font-bold uppercase">
                        KOPITIAM TITLE AWARD
                      </span>
                      <Award className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-extrabold text-lg text-white">
                      {effectiveSinglish ? award.singlishTitle : award.title}
                    </h3>
                    <p className="text-xs text-cyan-100 mt-1">{award.description}</p>
                  </div>

                  <div className="pt-3 border-t border-indigo-400/35 flex items-center justify-between">
                    <div className="font-display font-bold text-sm text-amber-200 truncate">
                      {award.winnerNames.join(' & ')}
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-cyan-300 shrink-0">
                      {award.metricLabel}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Final Standings Table + Primary Rematch CTA */}
            <div className="rounded-2xl border-2 border-cyan-400/50 bg-gradient-to-b from-[#231557] to-[#181342] p-5 sm:p-6 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-indigo-400/35">
                <div>
                  <h2 className="font-display font-extrabold text-xl text-amber-300">
                    Final Match Leaderboard ({activeView.targetRounds} Rounds)
                  </h2>
                  <p className="text-xs text-cyan-100 mt-0.5">
                    Balanced rotation complete—every player served as Inspector and Kaki equally often!
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={handleRematch}
                    className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-orange-400 to-pink-500 hover:from-amber-300 hover:to-pink-400 text-[#160F38] font-display font-extrabold text-sm sm:text-base shadow-lg flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Play Rematch</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {activeView.standings.map((st) => (
                  <div
                    key={st.playerId}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border ${
                      st.rank === 1
                        ? 'bg-gradient-to-r from-amber-400/25 to-pink-500/20 border-amber-300'
                        : 'bg-[#2A1B66] border-indigo-400/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[#140E36] border border-cyan-400/50 flex items-center justify-center font-mono font-bold text-sm text-amber-300 shrink-0">
                        #{st.rank}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                          {st.name}
                        </div>
                        <div className="text-xs text-cyan-100 font-mono tabular-nums">
                          Catches: {st.correctAccusations} · Wrong/Timeouts: {st.wrongAccusations} · Kaki Heists: {st.successfulStealsAndEscapes}
                        </div>
                      </div>
                    </div>

                    <div className="font-mono tabular-nums text-lg font-extrabold text-amber-300 shrink-0">
                      {st.totalScore} PTS
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Compact How to Play Drawer */}
      <HowToPlayDrawer
        isOpen={howToPlayOpen}
        onClose={() => setHowToPlayOpen(false)}
        rolePack={activeView.rolePack}
      />

      {/* Online Room Invite & QR Modal */}
      <InviteRoomModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        roomCode={activeView.code}
      />

      {/* Custom Player Photo Upload & Kopitiam Avatar Picker Modal (usable in Lobby & mid-game) */}
      <AvatarPhotoModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        currentAvatarUrl={userCustomAvatar}
        onSelectAvatar={(url) => setUserCustomAvatar(url)}
        onShuffleGamePortraits={() => {
          soundFX.unlockOnUserGesture();
          soundFX.playChitFlip();
          setGameGeneration((g) => g + 1);
        }}
        playerName={
          activeView.players.find((p) => p.id === activeView.myPlayerId)?.name ??
          soloPlayerName
        }
      />

      {/* Non-Production Dev Verification Panel */}
      <DevPanel
        onForceOutcome={handleDevForceOutcome}
        onSkipTimer={handleDevSkipTimer}
        currentSeed={rngSeed}
        onApplySeed={handleDevApplySeed}
        force2DFallback={force2DFallback}
        onToggle2DFallback={() => setForce2DFallback((v) => !v)}
        adapterStatus={adapterStatus}
      />
    </div>
  );
}
