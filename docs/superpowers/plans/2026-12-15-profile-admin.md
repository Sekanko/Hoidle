# Profile and catalog editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show account wins and streaks and let administrators edit the country catalog.

**Architecture:** The existing guess handler records verified guesses by user, Warsaw day and mode. Server pages read account-specific data; admin forms call role-checked Server Actions.

**Tech Stack:** Next.js 16, React 19, TypeScript, MongoDB/Mongoose, Zod, Tailwind, Vitest.

## Global Constraints

English UI. Use `Europe/Warsaw`, preserve guest play, keep account and catalog writes server-only. No migration or deletion of existing country attributes.

### 1. Profile

- [x] Test duplicate days, missed days and DST in `src/server/services/streaks.test.ts`. Verify that `src/app/api/game/guess/route.ts` records only validated signed-in guesses.
- [x] Count distinct calendar days and implement atomic `recordGuess` and newest-first `listWins` in `src/server/db/repositories/results.repository.ts`.
- [x] Add `src/app/profile/page.tsx`, link the header, separate account boards and test history, streaks and attempts.

### 2. Catalog

- [x] In `src/app/admin/actions.test.ts` verify role checks before data access, input validation and invalidation.
- [x] Implement guarded `src/app/admin/actions.ts` with field-level updates, preserving hidden values. Invalidate `CATALOG_CACHE_TAGS` with `updateTag`.
- [x] Add `src/app/admin/page.tsx`, editor components and an admin-only `/admin` link in `src/app/profile/page.tsx`. Test ordinary and privileged users, column edits and hidden data. Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`.
