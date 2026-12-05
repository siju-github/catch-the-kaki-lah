# Phase 0: Payload-First Security TDD (`security_spec.md`)

## 1. Data Invariants
1. **Identity Integrity (`hostUid` & `ownerUid`)**:
   - A `Room` document at `/rooms/{roomCode}` can only be created when `incoming().hostUid == request.auth.uid` and `request.auth.token.email_verified == true`.
   - A `MatchHistory` document at `/match_history/{matchId}` can only be created when `incoming().ownerUid == request.auth.uid` and `request.auth.token.email_verified == true`.
2. **Path Variable Hardening (`roomCode` & `matchId`)**:
   - `roomCode` must match `^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$` and equal `incoming().code`.
   - `matchId` must match `^[a-zA-Z0-9_\-]+$` (length 1..128) and equal `incoming().matchId`.
3. **Strict Key Allowlisting & Anti-Update-Gap**:
   - Every `create` and `update` on `/rooms/{roomCode}` must pass `isValidRoom(incoming())` enforcing `hasAll` and `hasOnly` on the 29 defined schema keys, string `.size()` bounds, and enum/range constraints.
   - Updates on `/rooms/{roomCode}` are forbidden once `existing().status == 'COMPLETED'` (terminal state lock, unless `isAdmin()`), and must preserve immutable fields (`code`, `hostUid`, `createdAt`) while updating `updatedAt == request.time`.
4. **Secure List Queries**:
   - `allow list` on `/rooms/{roomCode}` enforces `resource.data.hostUid == request.auth.uid`.
   - `allow list` on `/match_history/{matchId}` enforces `resource.data.ownerUid == request.auth.uid`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unverified Email Spoof**: Authenticated user with `email_verified: false` attempting to create `/rooms/KAKI5`. -> `PERMISSION_DENIED`
2. **Identity Spoofing on Room Create**: User `uid_attacker` creating `/rooms/KAKI5` with `hostUid: "uid_victim"`. -> `PERMISSION_DENIED`
3. **Shadow Field Injection on Create**: Creating `/rooms/KAKI5` with an extra key `isAdminOverride: true`. -> `PERMISSION_DENIED`
4. **Path ID Poisoning**: Creating `/rooms/INVALID_1000_CHAR_CODE` or `/rooms/01OIK` (containing forbidden ambiguous chars `0`, `1`, `O`, `I`). -> `PERMISSION_DENIED`
5. **Client Timestamp Forgery**: Creating `/rooms/KAKI5` with a past or future `createdAt` instead of `request.time`. -> `PERMISSION_DENIED`
6. **Terminal State Mutation**: Attempting to update `/rooms/KAKI5` after `existing().status == 'COMPLETED'`. -> `PERMISSION_DENIED`
7. **Immutable Field Tampering**: Updating `/rooms/KAKI5` to change `hostUid` or `createdAt`. -> `PERMISSION_DENIED`
8. **Value Poisoning on Update**: Updating `rolePack` to `"hacked_pack"` or `seat0Name` to a 5,000-character string. -> `PERMISSION_DENIED`
9. **Unauthorized Room Hijack**: Non-host user attempting to update `phase` or `seat0Score` on `/rooms/KAKI5`. -> `PERMISSION_DENIED`
10. **Unscoped List Scraping on Match History**: User `uid_attacker` running an unfiltered `list` query on `/match_history` to read other users' history. -> `PERMISSION_DENIED`
11. **Match History Mutation**: Owner attempting to `update` an existing `/match_history/{matchId}` record to inflate `finalScore`. -> `PERMISSION_DENIED`
12. **Out-of-Bounds Game Values**: Creating `/match_history/m1` with `targetRounds: 99` or `rank: 0`. -> `PERMISSION_DENIED`
