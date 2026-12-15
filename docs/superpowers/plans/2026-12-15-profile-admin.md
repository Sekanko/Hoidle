# Profile and catalog editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show account wins and streaks and let administrators edit the country catalog.

**Architecture:** The existing guess handler records verified guesses by user, Warsaw day and mode. Server pages read account-specific data; admin forms call role-checked Server Actions.

**Tech Stack:** Next.js 16, React 19, TypeScript, MongoDB/Mongoose, Zod, Tailwind, Vitest.

## Global Constraints

English UI. Use `Europe/Warsaw`, preserve guest play, keep account and catalog writes server-only. No migration or deletion of existing country attributes.

### 1. Profile

- [ ] In `src/server/services/streaks.test.ts` check `expect(streaks(["2026-03-28", "2026-03-29", "2026-03-29"], "2026-03-30")).toEqual({ current: 2, longest: 2 })`. In `src/app/api/game/guess/route.test.ts` assert `expect(recordGuess).toHaveBeenCalledWith("u1", "classic", RESPONSE)` only for a validated signed-in guess. Run `npm test -- streaks api/game/guess` and confirm red.
- [ ] Add `src/server/services/streaks.ts` counting consecutive distinct calendar days. In `src/server/db/repositories/results.repository.ts` implement `recordGuess(userId: string, mode: GameMode, response: GuessResponse): Promise<void>` and `listWins(userId: string)` using atomic updates and a projected, newest-first query. Wire `src/app/api/game/guess/route.ts` after success.
- [ ] Test `src/app/profile/page.tsx` with a mocked account and history; link from `src/features/auth/components/user-menu.tsx`. Show streaks and attempts; use segment feedback components. Run `npm test`, `npm run typecheck`, `npm run lint` and commit the profile after all pass.

### 2. Catalog

- [ ] In `src/app/admin/actions.test.ts` reject non-admin writes before data access (`expect(requireAdmin).toHaveBeenCalledOnce()`), reject malformed values and check invalidation. Run `npm test -- admin` and confirm red.
- [ ] Implement guarded `src/app/admin/actions.ts` for existing countries and dynamic columns. Use typed validation and field-level updates; never overwrite hidden values. Invalidate `CATALOG_CACHE_TAGS` with `updateTag`.
- [ ] Add `src/app/admin/page.tsx` and form components under `src/app/admin/_components/`, plus an admin-only `/admin` link in `src/app/profile/page.tsx`. Test ordinary and privileged users, column edits and hidden data. Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and commit the panel on success.
