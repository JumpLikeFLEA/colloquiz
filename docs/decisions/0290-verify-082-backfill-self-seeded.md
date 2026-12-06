# 0290 — 082's verify script seeds its own backfill case (OPS-054)

## Context
`supabase/verify/082_author_seats.sql` asserted that every existing non-deleted
`course_editors` holder holds a seat. That held only when 082 was applied.
An editor without a seat is legitimate afterwards: `grant_course_editor`
(`supabase/migrations/029_course_authoring.sql:290`) is admin-only and checks
no seat, and 082 does not redefine it (`grep grant_course_editor` over
migrations: 029, 039, 041, 044, 067 only). The route
`app/api/admin/courses/[id]/editors/route.ts` mentions no seat either.
On the local stack, `author_seats` has no rows (printed: 0) and one editor
granted 2026-11-29, so the backfill never ran there; limiting the check to
pre-082 grants gives an empty set, which proves nothing.

## Options
1. Check only editors granted before the earliest seat: empty locally (fails the guard).
2. Move it out of the script as a one-time hosted check.
3. Seed a pre-082 editor in the transaction, re-run the backfill INSERT copied from 082 section 6, assert.

## Decision
Option 3. The copy is labelled in the script; it must change with 082 section 6.

## Evidence (local stack)
- `TCH-007 PASS: 082 full protocol`, no seat seeded for the existing editor.
- Negative control (backfill INSERT removed): `FAIL: backfill: the pre-082 editor now holds a seat (got 0, want 1)`.
- After both runs: 0 `v82-%` courses, 0 `@verify.test` users.

## Revisit if
082's backfill is rewritten, or hosted evidence of the real backfill is wanted (not checked on hosted).
