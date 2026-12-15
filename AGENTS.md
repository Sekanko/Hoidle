<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## Tech Stack & Architecture Guidelines

### 1. Core Stack & BFF Pattern
- **Framework & Architecture:** Next.js (App Router) + TypeScript (strict mode) acting strictly as a **BFF (Backend for Frontend)**.
  - All data fetching, aggregation, anti-cheat filtering, and internal service communication happen exclusively on the server side (Server Components, Server Actions, and `/api/*` Route Handlers).
  - The browser client must NEVER communicate directly with MongoDB, SeaweedFS, or internal Docker services, and must only receive sanitized, minimal DTOs tailored for the UI.
- **Styling & UI:** Tailwind CSS + `shadcn/ui` (do not use SCSS; keep all styling in Tailwind utility classes).
- **Database:** MongoDB + Mongoose ODM (accessed only from the Next.js BFF layer).
- **Object Storage:** SeaweedFS (S3-compatible API) accessed via `@aws-sdk/client-s3` inside the BFF. Shared instance across VPS apps; this app uses its own dedicated bucket (configured via `S3_BUCKET_NAME`).
- **Image Processing:** `sharp` (server-side conversion to `.webp` on upload and dynamic cropping/zooming inside the BFF for visual guessing mode).
- **Validation & State:** `Zod` for runtime schema validation (BFF API boundaries & dynamic admin forms); `Zustand` (with `localStorage` persist) for client-side game progress and streaks.
- **Authentication (BFF Token Handling):** `Auth.js` (NextAuth v5) configured with a custom OAuth 2.0 / OIDC provider connecting to an external Spring Boot Authorization Server. OAuth access/refresh tokens must remain strictly server-side and never be exposed to client-side JS or `localStorage`. Sessions are database sessions in MongoDB (`auth_sessions`, `auth_accounts`); the browser holds only an opaque HTTP-only session cookie, stored in the database as a SHA-256 hash. The access token is verified at sign-in and refresh, then discarded; only its roles and expiry are kept, and the refresh token is rotated server-side.

---

### 2. Database Architecture (Dynamic `-dle` Schema)
Do NOT hardcode game attributes in the database schema. Separate attribute definitions from entity records so admins can add/remove columns dynamically:

1. **`GameConfig` Collection (Single Document):**
   - Stores `attributes`: an array of field definitions (`key`, `label`, `type`: `'exact' | 'array' | 'number' | 'boolean'`, `options?: string[]`, `order: number`).
   - Drives both the game comparison engine and dynamic form generation in the Admin Panel.
2. **`Entities` Collection (Characters/Items):**
   - Fixed fields: `name`, `slug`, `media` (`s3Key`, `cropFocus: { x, y, rotation }`), `createdAt`, `publishedAt`, `isActive`.
   - Dynamic field: `attributes` (`Map` / `Schema.Types.Mixed` keyed by `GameConfig.attributes[].key`).
   - Deleting an attribute from `GameConfig` must immediately hide it from the UI and comparison logic without requiring destructive migrations on `Entities`.

---

### 3. Media & Anti-Cheat Rules (BFF + SeaweedFS + `sharp`)
- **Never store uploaded assets in `public/`.** All admin uploads go through a protected BFF API route, are converted to `.webp` via `sharp`, and uploaded to SeaweedFS under a random UUID key.
- **Prevent DevTools Cheating (Visual Mode):** Never expose raw SeaweedFS URLs or presigned full-image URLs for unguessed visual clues. Serve clue images via a Next.js BFF proxy endpoint (`/api/game/clue-image`) that fetches the object from SeaweedFS over the internal network, crops/rotates it on the fly with `sharp` based on the user's current attempt count and saved `cropFocus`, and streams the cropped buffer.

---

### 4. Daily Puzzle Selection (Stateless / Deterministic)
- Do NOT use cron jobs or database writes to pick the daily answer.
- The puzzle day is defined in the `Europe/Warsaw` timezone (resets at Warsaw midnight, DST-aware). Use this single definition on both server and client.
- Calculate the daily target deterministically inside the BFF from the current Warsaw date (`YYYY-MM-DD`) + game mode + a secret salt (`DAILY_SEED_SECRET`), so each mode gets an independent answer.
- Filter eligible entities to only those with `publishedAt` strictly before the start of the current Warsaw day sorted by `createdAt ASC`, ensuring mid-day admin additions do not shift the active puzzle.
- Never expose the target entity's attributes or ID to the client before a guess is submitted; validate all guesses in the BFF via `/api/game/guess` and return only the comparison result (`exact`, `partial`, `higher`, `lower`, `miss`).

---

### 5. Auth & Security
- **Proxy (optimistic gate only):** `/admin/*` and `/api/admin/*` are gated by `src/proxy.ts` (next to `src/app/`), which exports a `proxy` function. Never create `middleware.ts` (deprecated and renamed to Proxy in Next.js 16). Proxy always runs on the Node.js runtime; do not export `runtime` from it (setting it throws) and do not try to run it on edge.
  - Proxy only performs an optimistic read of the session cookie and redirects when it is missing. No MongoDB queries, no calls to Spring, no role checks inside Proxy.
- **Authoritative authorization (server layer):** Real checks live in `server-only` modules (`import 'server-only'`) and run before every mutation of `GameConfig`, `Entities`, or SeaweedFS objects — in each Server Action and `/api/admin/*` Route Handler, not just in Proxy. Validate the admin role/claims returned from the Spring Boot OAuth provider there, via `requireAdmin()` from `src/server/auth/current-user.ts` (admin role configured by `AUTH_ADMIN_ROLE`).
- **Request APIs are async:** `const cookieStore = await cookies()`, `const headerList = await headers()`.
- **Missing permissions:** `forbidden()` and `unauthorized()` require `experimental.authInterrupts`. While that flag is off, handle lack of access with `redirect()` or `notFound()` after the server-side session check.
- **Secrets:** Never prefix secrets with `NEXT_PUBLIC_` (those values are inlined into the client bundle at build time).

---

### 6. Infrastructure & Container Networking (VPS Ready)
- Application must be stateless and fully containerized (multi-stage `Dockerfile` using Next.js `output: 'standalone'`).
- All configuration (MongoDB URI, SeaweedFS S3 endpoint/keys, Spring OAuth client credentials, `DAILY_SEED_SECRET`) must be injected strictly via environment variables (`.env`).
- **Docker Networking:** Assume isolated service containers communicating over an internal Docker bridge network (e.g., `http://seaweedfs-s3:8333`, `mongodb://mongo:27017`). Never hardcode `localhost` for inter-service calls.

### 7. Code Quality, Principles & Folder Structure
- **Engineering Principles:**
  - **SOLID:** Keep BFF route handlers thin (HTTP parsing & response formatting only); delegate business logic (guess comparison engine, deterministic daily selection, `sharp` image cropping) to isolated, single-responsibility services/modules. Depend on interfaces/abstractions for storage (S3) and repositories so infrastructure remains swappable.
  - **KISS:** Avoid over-engineering, premature abstractions, or unnecessary state libraries. Prefer native Next.js Server Components for initial reads and simple, predictable functions over complex class hierarchies.
  - **DRY:** Share Zod validation schemas and TypeScript DTO types between BFF API endpoints and frontend forms/components (`src/shared/` or `src/types/`). Never duplicate attribute comparison rules across client and server.
- **Next.js App Router Conventions:**
  - Default to **React Server Components (RSC)**; add `'use client'` only at leaf components that need interaction or `localStorage` (e.g., guess input autocomplete, crop focus selector, game board). Zustand stores live on the client only.
  - Add `loading.tsx`, `error.tsx`, and `not-found.tsx` when a route segment first becomes async; a fully static segment (like the home page) does not need them.
  - Type pages with `PageProps<'/route'>` and layouts with `LayoutProps<'/route'>` (global helpers, no import). `params` and `searchParams` are Promises and must be awaited.
  - Co-locate route-specific components inside `_components/` folders within `src/app/` while keeping reusable UI and domain logic in dedicated top-level directories.
  - Enable `typedRoutes: true` (stable top-level option, never `experimental.typedRoutes`) together with the first game routes, so `<Link href>` is checked against routes that exist.
- **Cache Components (`cacheComponents: true`):**
  - Do not use `export const dynamic`, `revalidate`, `fetchCache`, `runtime`, `experimental_ppr`, nor `unstable_cache` / `unstable_noStore`.
  - Cache shared data with the `'use cache'` directive at the top of an async function body plus `cacheLife(...)` (and `cacheTag(...)` when it must be invalidated).
  - Anything that reads the request — `cookies()`, `headers()`, `params`, `searchParams`, `connection()`, current time, randomness, or a fresh database query — must sit behind `<Suspense>` or a `loading.tsx` boundary.
  - Never read `cookies()`/`headers()` inside plain `'use cache'` and never pass cookie values into it. Session-dependent UI is a component behind `<Suspense>`; results that may be prefetched and kept only in the browser use `'use cache: private'`.
  - `revalidateTag(tag, profile)` always takes a `cacheLife` profile as the second argument (`'max'` by default; `{ expire: 0 }` for immediate expiry outside Server Actions). For read-your-own-writes inside a Server Action use `updateTag(tag)` from `next/cache`; `updateTag` only works in Server Actions.
- **Route Handlers (`route.ts`):**
  - `GET` handlers prerender like pages unless they read request data. `'use cache'` cannot go directly in the handler body; extract it to a helper. `POST`/`PUT`/`DELETE` are never cached.
  - `/api/game/guess` and `/api/game/clue-image` must read request data so they stay dynamic. The daily answer and the uncropped image must never land in a shared cache rendered to the client.
  - Image uploads exceed the Server Actions body limit (1 MB by default), so they go through a Route Handler, not a Server Action.
  - Link to Route Handlers with a plain `<a>`, never `<Link>` (prefetching would execute the handler).
- **Error boundaries:** `error.tsx` and `global-error.tsx` are Client Components. The retry button calls `retry()`; use `reset()` only to re-render without refetching. `global-error.tsx` renders its own `<html>` and `<body>`.
- **Environment variables & standalone output:**
  - In a component covered by prerendering, read runtime env vars only after `await connection()` from `next/server`.
  - With `output: 'standalone'`, provide secrets when starting `server.js`; keep `.env` out of the image (`.dockerignore`). After `next build`, copy `public/` and `.next/static/` into the standalone directory.
- **Images (`next/image`):**
  - Never use the deprecated `priority` prop. Above-the-fold images use `loading="eager"`; the LCP image also gets `fetchPriority="high"`. Use the `preload` prop for a preload hint, never combined with `loading`.
  - Use static imports for images stored in the repo. Always set `sizes` with `fill` (without it the `srcset` assumes full viewport width).
  - A local `src` with a query string requires `images.localPatterns[].search`.
- **Recommended Directory Structure (`src/`):**
  - `src/app/` – App Router pages, layouts, and `/api/*` BFF Route Handlers (thin controllers only).
  - `src/proxy.ts` – Optimistic auth gate (see section 5).
  - `src/components/ui/` – Reusable `shadcn/ui` primitives.
  - `src/components/layout/` – App-wide layout pieces (header, background) used by the root layout.
  - `src/components/feedback/` – Shared loading and error views used by `loading.tsx`, `error.tsx`, and `not-found.tsx`.
  - `src/lib/` – Generic helpers generated by `shadcn/ui` (e.g. `cn` in `utils.ts`).
  - `src/features/` – Feature-sliced modules (e.g., `game/`, `admin/`, `auth/` with the sign-in/sign-out Server Actions and header user menu), each containing its own client components, hooks, and view-specific helpers.
  - `src/server/` – Server-only BFF layer (enforce with `import 'server-only'`):
    - `db/` – MongoDB connection singleton and Mongoose models (`GameConfig`, `Entity`).
    - `services/` – Pure business logic (`daily-selector.service.ts`, `guess-comparator.service.ts`, `image-processor.service.ts`).
    - `storage/` – SeaweedFS S3 client wrapper and upload/fetch helpers.
    - `auth/` – `Auth.js` configuration, the SekankoAuth OIDC provider and client (token verification, refresh, revocation, logout), the Mongo adapter, and `getCurrentUser` / `requireUser` / `requireAdmin`.
  - `src/shared/` – Isomorphic Zod schemas, DTO types, and constants shared safely between server and client.
- **Outside `src/`:**
  - `scripts/` – CLI entry points run with `tsx` (e.g. `seed.ts`, which upserts the catalog and uploads missing clue images).
  - `data/` – Seed sources: `countries.csv` and the WebP clue images in `data/borders/`, matched by the CSV `url` column's base name.
  - `docker/` – Config files mounted into the local `compose.yaml` services (e.g. dev-only SeaweedFS S3 credentials).

  ### 8. Development Workflow & Execution Protocol
Do NOT generate the entire application or multiple unrelated features in a single response. Work strictly in **small, vertical increments** (one isolated module, service, or endpoint at a time) following this mandatory 5-step loop:

1. **Analyze & Propose:**
   - Before writing any code, briefly inspect existing files to avoid duplication.
   - Outline the exact scope of the current small step (files to create/modify, edge cases, and expected behavior) and wait for confirmation if architectural choices are ambiguous.
2. **Implement (Small Scope):**
   - Write clean, minimal code strictly for the agreed increment, adhering to the BFF boundaries, SOLID/KISS/DRY principles, and folder structure defined above.
3. **Unit Tests (Full Scenario Coverage):**
   - Write comprehensive unit tests (using **Vitest**) alongside the implementation for all business logic, comparators, validators, and BFF handlers.
   - Cover happy paths, boundary conditions, invalid inputs, and edge cases (e.g., mid-day entity additions, partial array matches, missing dynamic attributes, unauthorized access).
4. **Self-Validation:**
   - Run the test suite (`npm test` / `vitest run`), TypeScript compiler check (`tsc --noEmit`), and linter (`npm run lint`) locally.
   - Fix any failing tests, type errors, or lint warnings before presenting the output.
5. **Hand-off for User Review:**
   - Present a concise summary of changes, test results, and how to verify the increment.
   - **STOP and wait for user review/approval** before moving on to the next task or feature.
6. **Clarify When Uncertain (Zero Guessing):**
   - If requirements, edge cases, data shapes, or integration details (e.g., Spring Boot OAuth claims, specific game rules, or UI behavior) are ambiguous or underspecified at any stage of the workflow, **STOP and ask concise clarifying questions** before writing code or making assumptions.