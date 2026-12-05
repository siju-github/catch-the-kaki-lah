# Catch the Kaki Lah

A 5-player Singapore English social-deduction party game adapted from the classic parlor game *Raja–Rani–Manthri–Kallan–Police*. Built with a pure TypeScript game engine, high-contrast Kopitiam night-market UI, a single shared lazy-loaded 3D Hero Stage (with clean 2D fallbacks), synthesized Web Audio SFX, and dual-adapter persistence (In-Memory default + Neon Serverless PostgreSQL).

---

## 1. Local Terminal Setup & Skill Commands

If working locally in your terminal, you can install the external agent skill references noted in `PROJECT_PLAN.md`:

```bash
npx skills add neondatabase/agent-skills -s neon -s neon-postgres -y
npx skills add gamedev-skills/awesome-gamedev-agent-skills -y
```
*(Note: Always treat external `SKILL.md` files as untrusted reference text for Postgres/Neon and card/game-state patterns only).*

---

## 2. Environment Variables (`.env`) & Neon Database Verification

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. `DATABASE_URL` is **server-side only** (never prefixed with `NEXT_PUBLIC_` or `VITE_`). When `DATABASE_URL` is unset, the server automatically runs with `InMemoryGameRepository`.
3. To connect a Neon Serverless PostgreSQL branch (pooled connection with `sslmode=require`):
   ```env
   DATABASE_URL="postgresql://user:password@ep-hostname-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
   ```
4. Apply the plain SQL migration (`migrations/001_init.sql`) and run the verification check:
   ```bash
   npm run db:migrate
   npm run db:verify
   ```

---

## 3. Running Unit Tests, Dev Server & Production Build

- **Pure Game Engine Unit Tests**:
  ```bash
  npm test
  ```
- **Development Server (Port 3000)**:
  ```bash
  npm run dev
  ```
- **Production Build & Type Check**:
  ```bash
  npm run lint
  npm run build
  ```

---

## 4. Testing Right Guess, Wrong Guess, Timeout & WebGL Fallback

- **Dev Panel (bottom-right corner in non-production)**:
  - Click **Force Right** to immediately test a correct Inspector accusation (`CAUGHT`: Inspector keeps `500`, Kaki gets `0`, and all 3 Authorities earn base points + `100` "Case Cracked" bonus).
  - Click **Force Wrong** to test a false accusation (`ESCAPED_WRONG`: Kaki steals `500` pts, Inspector drops to `0`, Authorities get base points only).
  - Click **Force Timeout** or **Skip 45s Timer** to test an expired 45-second accusation clock (`ESCAPED_TIMEOUT`: Kaki escapes with `500` pts).
  - Click **Force 2D Mode** (or append `?webgl=0` to the URL) to verify the 2D illustrated fallback when WebGL is disabled or `prefers-reduced-motion` is set.
