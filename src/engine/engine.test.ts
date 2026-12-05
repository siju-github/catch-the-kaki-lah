import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTHORITY_CASE_CRACKED_BONUS,
  INSPECTOR_STAKE_POINTS,
  ROOM_CODE_ALPHABET,
  advanceNextRoundOrEndMatch,
  advanceToRoundSummary,
  beginAccusationPhase,
  calculateRolePointsForOutcome,
  chooseBotInspectorSuspect,
  computeMatchAwards,
  computeStandings,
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
} from './gameEngine';

test('Balanced 5-round and 10-round rotation guarantees equal Inspector and Thief assignments per seat', () => {
  for (const targetRounds of [5, 10] as const) {
    const schedule = generateBalancedSchedule(targetRounds, 424242);
    assert.equal(schedule.length, targetRounds);

    const inspectorCountBySeat = [0, 0, 0, 0, 0];
    const thiefCountBySeat = [0, 0, 0, 0, 0];

    for (const item of schedule) {
      const rolesInRound = Object.values(item.seatAssignments).map((a) => a.roleKey);
      assert.equal(rolesInRound.filter((r) => r === 'authority_high').length, 2);
      assert.equal(rolesInRound.filter((r) => r === 'authority_mid').length, 1);
      assert.equal(rolesInRound.filter((r) => r === 'inspector').length, 1);
      assert.equal(rolesInRound.filter((r) => r === 'thief').length, 1);

      for (let seat = 0; seat < 5; seat++) {
        const role = item.seatAssignments[seat].roleKey;
        if (role === 'inspector') inspectorCountBySeat[seat]++;
        if (role === 'thief') thiefCountBySeat[seat]++;
      }
    }

    const expectedPerSeat = targetRounds / 5;
    for (let seat = 0; seat < 5; seat++) {
      assert.equal(
        inspectorCountBySeat[seat],
        expectedPerSeat,
        `Seat ${seat} should be Inspector ${expectedPerSeat} times in ${targetRounds} rounds`
      );
      assert.equal(
        thiefCountBySeat[seat],
        expectedPerSeat,
        `Seat ${seat} should be Thief ${expectedPerSeat} times in ${targetRounds} rounds`
      );
    }
  }
});

test('Scoring rules match right guess, wrong guess, and timeout specifications with single tunable constant', () => {
  assert.equal(AUTHORITY_CASE_CRACKED_BONUS, 100);
  assert.equal(INSPECTOR_STAKE_POINTS, 500);

  // Right guess (CAUGHT): Inspector keeps 500, Kaki gets 0, Authorities get base + 100
  assert.equal(calculateRolePointsForOutcome('authority_high', 'CAUGHT'), 1100);
  assert.equal(calculateRolePointsForOutcome('authority_mid', 'CAUGHT'), 900);
  assert.equal(calculateRolePointsForOutcome('inspector', 'CAUGHT'), 500);
  assert.equal(calculateRolePointsForOutcome('thief', 'CAUGHT'), 0);

  // Wrong guess (ESCAPED_WRONG): Kaki steals 500, Inspector gets 0, Authorities get base only
  assert.equal(calculateRolePointsForOutcome('authority_high', 'ESCAPED_WRONG'), 1000);
  assert.equal(calculateRolePointsForOutcome('authority_mid', 'ESCAPED_WRONG'), 800);
  assert.equal(calculateRolePointsForOutcome('inspector', 'ESCAPED_WRONG'), 0);
  assert.equal(calculateRolePointsForOutcome('thief', 'ESCAPED_WRONG'), 500);

  // Timeout (ESCAPED_TIMEOUT): Kaki escapes with 500, Inspector gets 0, Authorities get base only
  assert.equal(calculateRolePointsForOutcome('authority_high', 'ESCAPED_TIMEOUT'), 1000);
  assert.equal(calculateRolePointsForOutcome('authority_mid', 'ESCAPED_TIMEOUT'), 800);
  assert.equal(calculateRolePointsForOutcome('inspector', 'ESCAPED_TIMEOUT'), 0);
  assert.equal(calculateRolePointsForOutcome('thief', 'ESCAPED_TIMEOUT'), 500);
});

test('Strict phase state machine transitions LOBBY -> DRAW -> INSPECTOR_REVEAL -> ACCUSATION -> RESOLUTION -> ROUND_SUMMARY -> MATCH_END', () => {
  let match = createMatch({
    id: 'test-match-1',
    mode: 'solo_bots',
    targetRounds: 5,
    seed: 12345,
    now: 1_000_000,
    humanPlayers: [{ id: 'p1', name: 'Player One' }],
  });

  assert.equal(match.status, 'LOBBY');
  assert.equal(match.players.length, 5);

  match = startMatch(match, 1_001_000);
  assert.equal(match.status, 'IN_PROGRESS');
  assert.equal(match.currentRound, 1);
  assert.equal(match.currentRoundState?.phase, 'DRAW');

  // Mark human player chit drawn -> transitions to INSPECTOR_REVEAL
  match = markPlayerChitDrawn(match, 'p1', 1_002_000);
  assert.equal(match.currentRoundState?.phase, 'INSPECTOR_REVEAL');

  // Begin ACCUSATION phase -> sets 45s deadline
  match = beginAccusationPhase(match, 1_003_000);
  assert.equal(match.currentRoundState?.phase, 'ACCUSATION');
  assert.equal(match.currentRoundState?.accusationDeadline, 1_003_000 + 45_000);

  // Inspector selects and changes suspect selection before locking in
  const inspectorId = match.currentRoundState!.inspectorId;
  const thiefId = match.currentRoundState!.thiefId;
  const innocentId = match.players.find(
    (p) => p.id !== inspectorId && p.id !== thiefId
  )!.id;

  match = selectSuspect(match, inspectorId, innocentId, 1_004_000);
  assert.equal(match.currentRoundState?.selectedSuspectId, innocentId);

  match = selectSuspect(match, inspectorId, thiefId, 1_005_000);
  assert.equal(match.currentRoundState?.selectedSuspectId, thiefId);

  // Lock in right accusation -> RESOLUTION
  match = resolveAccusation(match, { accusedId: thiefId, now: 1_006_000 });
  assert.equal(match.currentRoundState?.phase, 'RESOLUTION');
  assert.equal(match.currentRoundState?.outcome, 'CAUGHT');
  assert.equal(match.currentRoundState?.pointsStolen, 0);

  // Advance to ROUND_SUMMARY
  match = advanceToRoundSummary(match, 1_007_000);
  assert.equal(match.currentRoundState?.phase, 'ROUND_SUMMARY');

  // Complete remaining 4 rounds using forceRoundOutcome helper
  for (let r = 2; r <= 5; r++) {
    match = advanceNextRoundOrEndMatch(match, 1_007_000 + r * 10_000);
    assert.equal(match.currentRound, r);
    assert.equal(match.currentRoundState?.phase, 'DRAW');

    const mode = r % 2 === 0 ? 'WRONG' : 'TIMEOUT';
    match = forceRoundOutcome(match, mode, 1_008_000 + r * 10_000);
    assert.equal(match.currentRoundState?.phase, 'RESOLUTION');
    match = advanceToRoundSummary(match, 1_009_000 + r * 10_000);
  }

  // Final transition from round 5 ROUND_SUMMARY -> MATCH_END
  match = advanceNextRoundOrEndMatch(match, 2_000_000);
  assert.equal(match.status, 'COMPLETED');
  assert.equal(match.currentRoundState?.phase, 'MATCH_END');

  const standings = computeStandings(match);
  assert.equal(standings.length, 5);
  const awards = computeMatchAwards(match);
  assert.equal(awards.length, 3);
  assert.deepEqual(
    awards.map((a) => a.key),
    ['sharpest_cop', 'master_kaki', 'blur_sotong']
  );
});

test('Payload sanitization never leaks hidden roles prior to RESOLUTION', () => {
  let match = createMatch({
    id: 'leak-test',
    mode: 'online_room',
    seed: 999,
    humanPlayers: [
      { id: 'u1', name: 'Alice' },
      { id: 'u2', name: 'Bob' },
    ],
  });
  match = startMatch(match, 1000);

  const inspectorId = match.currentRoundState!.inspectorId;
  const thiefId = match.currentRoundState!.thiefId;

  // During DRAW: nobody's role is in publicRoles; viewer only sees mySecretAssignment
  const drawView = sanitizeMatchForClient(match, 'u1');
  assert.ok(drawView.mySecretAssignment);
  for (const pubRole of Object.values(drawView.currentRound!.publicRoles)) {
    assert.equal(pubRole.roleKey, null);
    assert.equal(pubRole.slotId, null);
  }

  // During INSPECTOR_REVEAL and ACCUSATION: only Inspector is revealed in publicRoles
  match = beginAccusationPhase(match, 2000);
  const accusationView = sanitizeMatchForClient(match, 'u1');
  assert.equal(
    accusationView.currentRound!.publicRoles[inspectorId].roleKey,
    'inspector'
  );
  assert.equal(
    accusationView.currentRound!.publicRoles[thiefId].roleKey,
    null,
    'Thief role must remain null in publicRoles during ACCUSATION'
  );

  // During RESOLUTION: all roles are revealed
  match = resolveAccusation(match, { accusedId: thiefId, now: 3000 });
  const resolutionView = sanitizeMatchForClient(match, 'u1');
  assert.equal(
    resolutionView.currentRound!.publicRoles[thiefId].roleKey,
    'thief'
  );
});

test('5-char room codes exclude ambiguous characters 0, O, 1, I and bot suspect selector respects force modes', () => {
  const rng = createSeededRng(777);
  for (let i = 0; i < 50; i++) {
    const code = generateRoomCode(rng);
    assert.equal(code.length, 5);
    assert.equal(/[0O1I]/.test(code), false);
    for (const ch of code) {
      assert.equal(ROOM_CODE_ALPHABET.includes(ch), true);
    }
  }

  let match = createMatch({
    id: 'bot-test',
    mode: 'solo_bots',
    seed: 555,
    humanPlayers: [{ id: 'p1', name: 'Jay' }],
  });
  match = startMatch(match, 1000);
  match = beginAccusationPhase(match, 2000);
  const round = match.currentRoundState!;

  const forcedRight = chooseBotInspectorSuspect(round, 'medium', 555, 'FORCE_RIGHT');
  assert.equal(forcedRight, round.thiefId);

  const forcedWrong = chooseBotInspectorSuspect(round, 'medium', 555, 'FORCE_WRONG');
  assert.notEqual(forcedWrong, round.thiefId);
  assert.notEqual(forcedWrong, round.inspectorId);
});
