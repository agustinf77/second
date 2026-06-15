# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**NeonCortex** is a "Second Brain" personal memory management app with a Cyberpunk/Matrix aesthetic. It organizes information into three temporal memory tiers: RAM (short-term), Cache (medium-term), and Vault/Hard Drive (long-term). `SYSTEM_DESIGN.md` is the design spec; most of it is implemented (what remains needs external credentials — see Environment variables below).

## Commands

```bash
npm run dev      # Start dev server (localhost:3000)
npm run build    # Production build
npm run lint     # ESLint via next lint
```

> WSL note: the `node_modules/.bin` shims may be broken XSym pseudo-symlinks on this filesystem. If `npx prisma` / `npm run build` fail with `XSym: not found`, call the JS entries directly: `node node_modules/prisma/build/index.js db push`, `node node_modules/next/dist/bin/next build`.

### Database

```bash
npx prisma db push          # Apply schema changes to SQLite dev.db
npx prisma studio           # Open Prisma GUI to inspect data
npx prisma generate         # Regenerate Prisma client after schema changes
```

The SQLite file is at `prisma/dev.db`. `DATABASE_URL=file:./dev.db` is in `.env`. All other env vars are documented in `.env.example` (Telegram, Gemini, NextAuth, cron) and are optional in dev — every external integration degrades gracefully when its vars are unset.

## Architecture

### Data Model — the `MemoryNode` table

The Prisma model uses `level` internally (`"SHORT" | "MEDIUM" | "LONG"`), but the REST API maps it to `category` in all responses. This mismatch is intentional — don't collapse it without updating both the API routes and the frontend.

Key field notes:
- `tags` is stored as a comma-separated string in SQLite, serialized/deserialized to an array at the API layer.
- `linkedIds` and `metadata` are stored as JSON strings and parsed at the API layer.
- `targetDate` is only meaningful for `MEDIUM` level entries (kept after archiving as the historical record date).
- Spaced repetition fields: `strength` (base, reset to 100 on review), `nextReview`, `reviewInterval` (days, doubles on each confirmed review, capped at 365), `reviewCount`.

All API responses are produced by `serializeMemory()` in `src/lib/serialize.ts` (snake_case dates, `category`, parsed tags/JSON). The `strength` in responses is **computed at read time** with Ebbinghaus decay (rates: SHORT 0.5, MEDIUM 0.2, LONG 0.05 per day) from the last reinforcement, which is derived as `nextReview - reviewInterval` days (no extra column).

### Memory lifecycle (implemented server-side)

- Completing a SHORT memory (`PATCH status: COMPLETED`) mutates it to `level: LONG, status: ARCHIVED` — it disappears from the dashboard into the Vault's hidden history.
- Expired MEDIUM memories (`targetDate` in the past) are lazily archived (`LONG + ARCHIVED`) at the top of every `GET /api/memories`.
- `GET /api/memories` excludes `ARCHIVED` by default; the `X-Archived-Count` response header always carries the archive size (used by the Vault's `[ MEMORIA HISTÓRICA ]` button).

### API Routes

- `GET /api/memories?q=&include=archived&source=&level=&status=` — search/filter; `q` matches content/notes/tags
- `POST /api/memories` — create (sets `nextReview` to tomorrow)
- `PATCH /api/memories/[id]` — update status, category (→ `level`), content, `target_date`, `tags`, `notes`, `importance`
- `DELETE /api/memories/[id]` — delete a memory
- `PATCH /api/memories/[id]/review` — spaced-repetition confirm: doubles interval, resets strength, schedules next review
- `POST /api/telegram` — Telegram webhook: classifies free text with Gemini (`src/lib/gemini.ts`), saves with `source: TELEGRAM`; numeric replies ("1 3") confirm review-digest items by index; `/review` returns the digest on demand
- `GET /api/cron/review-digest` — daily 9am digest via Vercel Cron (`vercel.json`), guarded by `CRON_SECRET`, sends to `TELEGRAM_CHAT_ID`
- `POST /api/access/login` — passphrase gate: validates `ACCESS_PASSPHRASE` and sets a signed httpOnly session cookie (`nc_access`). `POST /api/access/logout` clears it.
- `/api/auth/[...nextauth]` — NextAuth (Google, single user whitelisted via `AUTHORIZED_EMAIL`). **Currently dormant** — the active access control is the passphrase gate below; these files are kept for an optional future switch to OAuth.

**Access control.** `src/middleware.ts` is a single-user passphrase gate (`src/lib/access.ts`): it protects everything except `/login`, `/api/access`, `/api/telegram`, `/api/cron`, and is a **no-op while `ACCESS_PASSPHRASE` is unset**, so local dev needs no credentials. When set, unauthenticated page requests redirect to `/login` and unauthenticated `/api/*` requests get a 401. The session cookie is an HMAC-SHA256 token (key = the passphrase, expiry embedded), verified with Web Crypto so it runs in the Edge middleware; the raw passphrase is never stored in the cookie.

### Frontend Components

- **`src/app/page.tsx`** — the single page; owns all state (active memories + lazily-fetched `archived` list) and all API calls. Implements: global search (header input, groups results RAM→CACHE→VAULT→Historial with term highlight; first keystroke triggers the one-time archived fetch), the pending-review panel (amber, shown when `next_review <= now`), tag filtering (click a chip), and mobile tab navigation (RAM|CACHE|VAULT, sticky footer under 768px; tablet gets 2 columns with Vault full-width below).
- **`src/components/MemoryColumn.tsx`** — renders one panel with its inline add/edit form, tag chips (`TagEditor`), per-item strength bar, RAM aging tint (dashed/desaturated after 72h ACTIVE), and — Vault only — the `[ MEMORIA HISTÓRICA: N REGISTROS ]` expandable archive. Exports the `MemoryItem` TypeScript interface used throughout.
- **`src/components/TerminalConsole.tsx`** — CLI-style input bar. `/help` and `/clear` are handled internally; all other commands are forwarded to `handleTerminalCommand` in `page.tsx`.
- **`src/components/BootSequence.tsx`** — animated splash screen shown on first load per browser session (tracked via `sessionStorage['neoncortex_booted']`).
- **`src/components/MatrixRain.tsx`** — canvas-based falling characters background.
- **`src/utils/audio.ts`** — Web Audio API helpers (`playClick`, `playHover`) for sound effects.
- **`src/lib/prisma.ts`** — singleton Prisma client (prevents connection pool exhaustion during Next.js hot reloads).

### Shared libs

- **`src/lib/serialize.ts`** — `serializeMemory()` + `computeStrength()` (single source of truth for API response shape).
- **`src/lib/review.ts`** — `getDueMemories()` (ordering shared with the Telegram digest so index replies line up), `reinforceMemory()`, `buildDigestMessage()`.
- **`src/lib/telegram.ts`** / **`src/lib/gemini.ts`** — Telegram send/validate helpers; Gemini classification (lazy client so builds don't need the API key).
- **`src/lib/auth.ts`** — NextAuth options (Google provider + `AUTHORIZED_EMAIL` whitelist).

### Terminal Commands (CLI)

Parsed in `handleTerminalCommand` in `page.tsx`:

| Command | Description |
|---|---|
| `/ram <text>` | Add to SHORT-term RAM |
| `/cache <days> <text>` | Add to MEDIUM Cache, scheduled N days out |
| `/hdd <text>` | Add to LONG-term Vault |
| `/promote "<search>" hdd` | Move a matching memory to LONG |
| `/promote "<search>" cache <days>` | Move a matching memory to MEDIUM |

### Styling

All CSS variables (colors, fonts) are defined in `src/app/globals.css` under `:root` (includes `--neon-amber` for the review panel). Utility classes (`terminal-panel`, `cyber-button`, `glitch-text`, `terminal-glow`) are global. Per-page layout uses CSS Modules (`page.module.css`), including the responsive grid (3 cols desktop / 2 cols tablet with `vaultWrap` spanning / single column + `mobileTabs` under 768px). The three columns are color-coded: green (RAM), purple (Cache), red (Vault).

### Database seeding

If the database returns 0 records on first load, `page.tsx` auto-seeds it with the mock data in `INITIAL_MEMORIES`. This runs once client-side and does not require a separate seed script. **The seed only runs in development** (`process.env.NODE_ENV === 'development'`); in production an empty database stays empty, so the real second brain doesn't start with demo data.

## Pending external setup (blocked on credentials, see SYSTEM_DESIGN.md §5-6, §9-10)

Telegram bot token + webhook registration, Gemini API key, Google OAuth credentials, PostgreSQL migration for production, and the Vercel deploy itself. The code paths for all of these already exist and activate via env vars.
