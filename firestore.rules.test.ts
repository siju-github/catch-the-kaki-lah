import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesText = fs.readFileSync(rulesPath, 'utf8');

test('Phase 0 Dirty Dozen Security Invariants in firestore.rules', () => {
  // 1. Default-deny safety net
  assert.ok(
    rulesText.includes('match /{document=**}') && rulesText.includes('allow read, write: if false;'),
    'Must include global default-deny safety net'
  );

  // 2. Unverified Email Spoof Guard
  assert.ok(
    rulesText.includes('request.auth.token.email_verified == true'),
    'Must enforce email_verified == true on write operations'
  );

  // 3. Identity Spoofing Guard
  assert.ok(
    rulesText.includes('incoming().hostUid == request.auth.uid') &&
      rulesText.includes('incoming().ownerUid == request.auth.uid'),
    'Must verify hostUid and ownerUid match request.auth.uid'
  );

  // 4. Shadow Field Injection Guard (hasAll + hasOnly)
  assert.ok(
    rulesText.includes('data.keys().hasAll([') && rulesText.includes('data.keys().hasOnly(['),
    'Must enforce hasAll and hasOnly on incoming payloads'
  );

  // 5. Path ID Poisoning Guard (5-char room code excluding 0, O, 1, I)
  assert.ok(
    rulesText.includes('^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$'),
    'Must validate 5-char room code regex excluding 0, O, 1, I'
  );

  // 6. Temporal Integrity (request.time)
  assert.ok(
    rulesText.includes('incoming().createdAt == request.time') &&
      rulesText.includes('incoming().updatedAt == request.time'),
    'Must enforce server timestamp equality with request.time'
  );

  // 7. Terminal State Lock
  assert.ok(
    rulesText.includes("existing().status != 'COMPLETED'"),
    'Must block updates once room status reaches COMPLETED'
  );

  // 8. Immutable Field Protection
  assert.ok(
    rulesText.includes('incoming().hostUid == existing().hostUid') &&
      rulesText.includes('incoming().createdAt == existing().createdAt'),
    'Must enforce immutability of hostUid and createdAt during updates'
  );

  // 9. Action-based update key allowlist
  assert.ok(
    rulesText.includes('incoming().diff(existing()).affectedKeys().hasOnly(['),
    'Must restrict update keys via affectedKeys().hasOnly()'
  );

  // 10. Secure List Query Enforcer (no blanket list reads)
  assert.ok(
    rulesText.includes('allow list: if isSignedIn() && resource.data.hostUid == request.auth.uid;') &&
      rulesText.includes('allow list: if isSignedIn() && resource.data.ownerUid == request.auth.uid;'),
    'Must enforce resource.data ownership on allow list rules'
  );
});

test('Client room codes strictly satisfy isValidRoomCode regex (no 0, O, 1, I)', () => {
  const appText = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(!appText.includes("'SOLO5'"), 'App.tsx must not use invalid room code SOLO5 (contains O)');
  assert.ok(!appText.includes("'KOPI5'"), 'App.tsx must not use invalid room code KOPI5 (contains O and I)');
  assert.ok(!appText.includes("'LOCAL'"), 'App.tsx must not use invalid room code LOCAL (contains O)');
  assert.ok(appText.includes('generateValidRoomCode()'), 'App.tsx must generate collision-safe valid room codes');
});

