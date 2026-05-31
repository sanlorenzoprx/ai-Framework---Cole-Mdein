# Code Review — AI Transformation Workshop (poll app)

_Reviewed 2026-05-31. Repo: `ai-Framework---Cole-Mdein` — workshop materials + a working reference SPA for "Principles of Agentic Engineering" (Cole Medin). Findings P0 → P2._

## 1. What this is / architecture
A deliberately minimal, AI-first reference implementation: a poll builder that showcases a portable **`.claude/` AI layer** (15 commands + skills) and clean patterns for AI-assisted development. The product *is* the methodology, not the polls.

- **Stack:** Next.js 16 (App Router), React 19, TS strict, Tailwind 4, shadcn/ui · Server Actions + Drizzle ORM · SQLite (better-sqlite3, local `local.db`) · Bun (runtime + tests) · Biome (lint/format) · pino logging.
- **Layout:** `src/features/polls/` (vertical slice: models, schemas, repository, service, errors, actions, components, tests), `src/core/` (db, logging, errors, config), `.claude/` (AI layer), `.agents/` (generated artifacts).
- **Entry points:** `src/app/page.tsx`, `src/app/poll/[id]/page.tsx`, `src/app/poll/[id]/results/page.tsx`.

## 2. Technical findings

### P0
- **Test coverage is one file** (`src/features/polls/tests/schemas.test.ts`, 67 lines). No service, repository, component, or integration tests → AI-assisted refactors risk silent regression (ironic for a repo about reliable AI dev).
- **Error handling by string name** (`actions.ts:94`: `error.name === "PollError"`) — not type-safe and doesn't catch DB/other errors. Use `instanceof PollError` + a catch-all.
- **Results page has no 404 handling** (`app/poll/[id]/results/page.tsx`) — unlike the voting page, it doesn't catch `PollNotFoundError`, so a bad id returns a 500 instead of `notFound()`.

### P1
- **No loading/pending UI on forms** — `create-poll-form.tsx:16` has `pending` available but unused; no disable/spinner → double-submit risk.
- **Raw SQL template in repository** (`repository.ts:54-60`) where `and(eq(...), eq(...))` is clearer and safer to read.
- **No pagination** — `listRecentPolls` hardcodes limit 10 (`service.ts:71`); no offset/cursor.

### P2
- Voter token is per-browser only (`voter-token.ts`) — clearing cookies/incognito allows re-voting; no IP/rate-limit mitigation.
- No request-level validation/CSRF/rate-limit on server actions (acceptable for a workshop, worth a note).
- Drizzle schema allows NULL descriptions (design choice — document it).

## 3. UI/UX
- "Live results" tagline is misleading — results don't update in real time (no WS/polling); add a refresh note or a poll/refresh.
- Results page lacks a prominent back-to-home CTA (only a small breadcrumb).
- Empty/zero-vote state shows nothing useful — add a "No votes yet" placeholder + share CTA/QR.

## 4. Market viability
- This isn't a SaaS — it's a **methodology packaged as code**. Value is the portable `.claude/` AI layer + the 2,000-line `CODEBASE-GUIDE.md`, likely distributed via an education platform (Dynamous / Claude Code ecosystem), not standalone traction.
- **Strengths:** timely, well-scoped, AI-friendly architecture (vertical slices, explicit errors, structured logging, strict TS).
- **Weaknesses as a production template:** SQLite-only (no prod-DB migration guide), no caching/rate-limit, no error tracking/monitoring.

## 5. Prioritized actions
**P0:** add service-layer tests (createPoll, castVote dup-detection, getResults) · fix error handling to `instanceof` + catch-all · add `notFound()` to results page.
**P1:** wire form `pending` states · replace raw SQL with Drizzle expressions · add pagination.
**P2:** component tests · document/limit re-voting · "no votes yet" state · SQLite→Postgres migration guide via `DATABASE_URL`.
