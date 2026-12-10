# 0307 — Free-access passes: one person, the whole catalogue, no payment

Owner, 2026-12-10, ad hoc: some people ("super-customers") must be able to take any course without
paying, for testing and marketing, granted by email or by a direct link.

## Owner's calls (asked in the session)

1. **A link works for one person**, like a cohort invite. Not reusable, no cap to set.
2. **Catalogue courses only**: published and listed, later ones included. A teacher's unlisted course
   stays closed, because its author sells it.
3. **Email works for an existing account only.** Anyone else gets a link. No email of a person without
   an account is stored, and the app sends no email.

## Options

- **(a) One `course_entitlements` row per course.** No change to the access rule, but it misses every
  later course, and a revoke must tell these rows from purchases.
- **(b) A flag on `profiles`.** No room for a link, a note or a history, and one more column whose
  grants must be right (006, 119).
- **(c) One `access_passes` row per person, read by `_lesson_access_at`.** Chosen. It changes the
  entitlement rule, in the one place that rule lives.

## Decisions

1. **`has_pass` in `_lesson_access_at`** (migration 125, re-emitted from 058): an active pass AND the
   course is published AND listed AND the lesson is not archived. It opens a published lesson exactly
   where `has_grant` does, so RLS, `can_read_lesson`, `course_lesson_states` and voice and writing
   sends follow without a change of their own.
2. **A cohort course opens in full, whatever its week**, as a grant already does (handoff,
   "Payments"). A pass is not an enrolment: no calls, no tier, no partner feedback.
3. **`has_course_entitlement` is not widened.** It also shows a buyer the metadata of unpublished
   courses and archived lessons (058), which a pass does not buy.
4. **A pass is not a purchase.** Revoking it, or taking a course out of the catalogue, closes the
   course for the holder. The handoff's promise to keep access is to people who paid. Progress stays,
   and a `course_entitlements` row is never touched.
5. **At most one live pass per person** (partial unique index). Someone who already has one does not
   spend a second link.
6. **Links follow 059**: 128 random bits, shown once, stored as a SHA-256 digest, 30 days, claimed by
   a button and never on page load. An unclaimed link is deleted 30 days after it ends.
7. **No end date on a pass.** Revoke ends it. Add a date when someone needs one.
8. **Prices still show** in the catalogue for a holder. Only lesson access changes.
9. **Admin only**, checked by `is_admin` in each function. The admin's note is personal data: it is in
   the holder's export and goes with the account. Privacy policy 1.15 says so.

## Verified

- `supabase/verify/125_access_passes.sql`, local stack: `PASS-125 PASS: 125 full protocol, 68 cells`.
  The migration applied twice without an error.
- The 26 earlier verify scripts that name one of the access functions or `delete_my_account` print
  PASS after it.
- The whole flow in a browser on the local stack (dev server, Edge, 360px): link, sign-in from the
  page, claim, a paid lesson and a cohort week-four lesson open, a second person refused, revoke
  closes both, grant by email opens both, a learner gets 403 from the route and 404 from the page.
- `npm run budget:local` (Supabase at 127.0.0.1): `/pass/[token]` 170,215 B (166.2 KB of 183), the
  same as `/invite` and `/join`; every route within budget.
- Hosted, 2026-12-10, through the gate. Before: latest 124, no `access_passes`, both re-emitted bodies
  equal to the local 058 and 112 ones (CRLF aside). After: table, 9 functions and the cron job exist,
  both bodies equal to local. The verify script exited 0; the CLI prints no NOTICE lines, and a raised
  `PASS-125 FAIL` exits 1 (probed, as in 0277). Nothing seeded remains: 0 passes, 22 profiles and 34
  courses before and after. Recorded with `migration repair`.
- Order of release: 125 on hosted BEFORE the push (done). The export reads `my_access_passes_export` and
  fails as a whole if it is missing, by design (a partial export is worse than none).

## Not explained

`GET /api/account/export` took 30 s in 3 of the first 5 full browser runs on the local stack, and
returned 500 in two of them. It did not come back: 5 of 5 later runs with the new read and 4 of 4
without it took 116 to 164 ms, and 160 direct runs of the export's reads (80 with, 80 without) had
no slow one. Sixteen calls to the route on their own took 103 to 202 ms with the read, one of them
2.4 s, and 96 to 205 ms without it. In the first slow run the late reads were `signup_acquisitions` and `profiles`, both
older than this change. The local gateway also dropped an unrelated call
(`my_unread_message_count`, 502 "upstream prematurely closed connection") in runs with and without
it. Hypothesis, not proven: the local stack's gateway stalls. If an export hangs on production, start
here.

## What would make us revisit it

A pass that needs an end date; one link for many people (a campaign); passes given by anyone but an
admin; a teacher who agrees to have an unlisted course included; in-app checkout (PAY-004), which
should not offer a holder what is already open.
