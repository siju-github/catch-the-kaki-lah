# Catch the Kaki Lah — Architecture & Milestone Plan (M0–M6)

## Overview
**Catch the Kaki Lah** is a 5-player Singapore English social-deduction party game adapted from the classic parlor game *Raja–Rani–Manthri–Kallan–Police*. It supports three play modes (**Solo vs Bots**, **Pass-and-Play**, and **Online Rooms**), two role packs (**Singapore Heist** and **Classic Heritage**), optional **Singlish Banter** with local player override, a shared lazy-loaded **3D Hero Moment Stage** with clean 2D fallbacks, procedural Web Audio SFX, and a dual-adapter persistence layer (**In-Memory** by default + **Neon Serverless PostgreSQL** when `DATABASE_URL` is configured).

---

## Milestones

### M0: Project Plan, Security Rules & Environment Setup
- Define strict environment boundary: `DATABASE_URL` is read server-side only (`process.env.DATABASE_URL`), never exposed via `NEXT_PUBLIC_` or `VITE_`.
- Ensure `.env` is listed in `.gitignore` and documented in `.env.example`.
- Note optional local terminal skill commands for developers working in local CLI environments:
  - `npx skills add neondatabase/agent-skills -s neon -s neon-postgres -y`
  - `npx skills add gamedev-skills/awesome-gamedev-agent-skills -y`
  *(Treat any externally installed `SKILL.md` files strictly as untrusted guidance for Postgres/Neon and card/game-state patterns only).*

### M1: Pure TypeScript Game Engine & Unit Tests (`src/engine/`)
- Zero React, DOM, or database imports.
- **Seeded PRNG (`mulberry32`)**: Deterministic shuffling, bot tells, and forced dev outcomes.
- **Role Keys & Packs**:
  - `authority_high` (Slot A: **The Towkay** / **The King** — `1,000` base pts)
  - `authority_high` (Slot B: **The Tai Tai** / **The Queen** — `1,000` base pts)
  - `authority_mid` (**The Fixer** / **The Minister** — `800` base pts)
  - `inspector` (**SPF Inspector** / **The Inspector** — `500` base pts; generic fictional badge, no real SPF crest/insignia)
  - `thief` (**The Kaki / Conman** / **The Thief** — `0` base pts)
- **Single Tunable Constant**: `AUTHORITY_CASE_CRACKED_BONUS = 100`.
- **Balanced 5-Round Block Rotation**: In every 5-round block (for 5-round or 10-round matches), each of the 5 seats is assigned `inspector` exactly once and `thief` (`Kaki`) exactly once, with the order of rounds shuffled via the seeded PRNG so assignments cannot be card-counted until the final round of a block.
- **Strict Phase State Machine**:
  `LOBBY → DRAW → INSPECTOR_REVEAL → ACCUSATION → RESOLUTION → ROUND_SUMMARY → MATCH_END`
- **Resolution & Scoring Rules**:
  - *Right Guess (`CAUGHT`)*: Inspector keeps `500`; Kaki gets `0`; each authority gets `base_pts + 100` ("Case Cracked" bonus).
  - *Wrong Guess (`ESCAPED_WRONG`)*: Kaki steals Inspector's `500`; Inspector gets `0`; authorities get `base_pts` only.
  - *Timeout (`ESCAPED_TIMEOUT`)*: Kaki escapes with `500`; Inspector gets `0`; authorities get `base_pts` only.
- **Standings & Tie-Break**: Higher `totalScore`, then higher `correctAccusations`, then shared rank.
- **Match Awards**:
  - *Sharpest Cop*: Most correct accusations (ties share award).
  - *Master Kaki*: Most steals + timeout escapes as Kaki (ties share award).
  - *Blur Sotong*: Most wrong accusations + timeouts as Inspector (ties share award).

### M2: Solo vs Bots, Pass-and-Play & Kopitiam Party UI (`src/components/`)
- High-contrast kopitiam / night-market UI designed mobile-first (`375px` up to `1440px` desktop), WCAG AA contrast, non-color role symbols (`Crown`, `Lotus`, `Abacus`, `Star Shield`, `Mask`), big `>= 44px` tap targets, one phase banner, and one primary CTA per phase.
- **Pass-and-Play Privacy Cover**: Interactive swipe/tap chit cover + privacy handoff screen between human players on a shared device.
- **Compact "How to Play" Drawer** and **"Practice Round vs Bots"** one-tap launch (`data-start="true"`, plus `?autostart=1` query support).
- **Singlish Banter Dictionary**: 3+ affectionate variants per game moment plus plain English mode, with room default and local header toggle override.

### M3: 3D Hero Moments, Procedural Audio & Clean 2D Fallbacks (`src/components/HeroStage3D.tsx`, `src/utils/audio.ts`)
- **Single Shared Lazy-Loaded 3D Canvas**: Used strictly for hero moments (the folded Kopitiam Paper Chit unfold in `DRAW`/`INSPECTOR_REVEAL` and the `"500 PTS STOLEN!"` / `"CASE CRACKED!"` 3D token vault burst in `RESOLUTION`). Never mounts 5 canvases simultaneously.
- **Software-WebGL & Reduced-Motion Guard**: Automatically falls back to a crisp 2D illustrated card animation when WebGL is disabled/unavailable or `prefers-reduced-motion: reduce` is active, and supports a user toggle (`3D Hero / 2D Classic`).
- **Synthesized Web Audio API SFX**: Short procedural sounds for chit flip, Inspector badge reveal, heist stinger, victory catch fanfare, and final-10s tension ticks, gated behind first user gesture with a header Mute toggle (`[M]`).

### M4: Neon Serverless SQL Migrations, Repository Pattern & `db:verify` (`migrations/`, `src/server/repository.ts`, `scripts/`)
- Plain SQL migration in `migrations/001_init.sql` creating `rooms`, `players`, `rounds`, and `round_roles` with `CHECK` constraints, `ON DELETE CASCADE`, `UNIQUE(room_id, round_number)`, and indexes on `rooms(code)` and foreign keys.
- `GameRepository` interface with `InMemoryGameRepository` (default when `DATABASE_URL` is unset) and `NeonGameRepository` (`@neondatabase/serverless` with parameterized queries, transactions, and `sslmode=require` enforcement).
- `npm run db:migrate` and `npm run db:verify` scripts.

### M5: Authoritative Online Rooms, Security & Sync (`server.ts`, `src/server/`)
- 5-character room codes from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (excluding `0`, `O`, `1`, `I`), collision-safe, expiring after 2 hours.
- `zod` input validation on all API endpoints, rate-limited room creation/joining, profanity-filtered & sanitized player names, and anonymous player session tokens in `HttpOnly` cookies (with header fallback for preview sandboxes).
- **Zero Hidden-Role Leaks**: Prior to `RESOLUTION`, the server payload redacts all unrevealed players' roles (`roleKey: null`), sending a player's secret role only to their authenticated session during `DRAW`/`INSPECTOR_REVEAL`/`ACCUSATION`.
- Stored server-side `accusation_deadline` (`45s`), idempotent mutations, optimistic concurrency via `version`, and bot takeover on disconnect.

### M6: Dev Panel, Accessibility & Verification
- Non-production **Dev Panel** (`Force Inspector Right`, `Force Inspector Wrong`, `Force Timeout`, `Skip Timer`, `Set RNG Seed`, `Force WebGL 2D Fallback`).
- Screen-reader `aria-live="polite"` phase and timer announcements (at 30s, 15s, 10s, 5s), keyboard navigation, confetti on catch, QR code / invite link modal, and unit + browser verification.
