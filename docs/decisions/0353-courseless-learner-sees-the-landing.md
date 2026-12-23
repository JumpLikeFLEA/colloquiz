# 0353 — A learner with no course yet sees the landing, not an empty /my

Status: built, 2026-12-23, ad hoc (owner). No migration, no new dependency, no access change.
Changes 0308 owner call 2. 0308's other decisions stand.

## Context

Owner, 2026-12-23, reported as a bug: a learner who signed up but has not started a course lands on
their cabinet. We want them to take the onboarding quiz or pick a course from the carousel as fast
and easily as possible.

Under 0308 a signed-in learner's `/` was `/my`, after a sign-in and on every later visit. For a new
account, `/my` puts the notebook link and the empty Quiz card first, and its "Start for free" and
"Browse courses" buttons sit at the bottom of the empty courses box (`app/(english)/my/page.tsx`).
The landing leads with "Start for free" and has the dino course stage.

## Owner's calls (2026-12-23, asked in the session)

1. Send that learner to the landing. `/my` itself is not changed.

## Decisions

1. **"Has a course"** is an answered exercise (`lesson_attempts`), a listened clip
   (`lesson_listens`, a started lesson since 135), a live run enrolment (`run_enrolments`,
   `revoked_at` null) or a grant (`course_entitlements`): close to what `/my` lists
   (`lib/learnerHome.ts` `listedCourses`). Four owner-read head+count reads under the learner's
   session, in `lib/learnerHasCourse.ts`; `lib/learnerHasCourseServer.ts` runs them for the caller.
2. **The landing decides, once.** `landingRedirect(view, { isEditor, hasCourse })`
   (`lib/postSignInDest.ts`): editor → `/studio`, learner with a course → `/my`, learner with none →
   the landing, with the "My learning" pill. The course read runs only for a signed-in non-editor
   without `view=landing`, so a visitor and an editor pay nothing more.
3. **Sign-in leaves a learner's `/` on `/`.** `postSignInDest("/", false)` is `/` (an editor's is
   still `/studio`), and the landing applies decision 2. The alternative, the read in each sign-in
   path, fails for the password sign-in, which decides in the browser (`AuthScreen`).
4. **A failed read sends to `/my`**, the behaviour before this change. It decides where to send,
   never what anyone may open.

5. **The wordmark follows the same rule** (owner, 2026-12-23, a second commit in the same session).
   `wordmarkHref` (`lib/postSignInDest.ts`): signed out `/`; a learner `/`, so the landing sends one
   with a course on to `/my` and keeps one with none; an editor still `/my` (0308 Decision 5 stands
   for editors). Used by `BandTopBar` and the landing header. `BandTopBar` asks
   `getSignedInAccount()` only when it shows a pill; every such caller has already called it, and
   `cache()` makes the second call free.

## Accepted

- A learner with a course who taps the wordmark takes one 307 (`/` → `/my`); before, the link was
  `/my` itself.
- A learner with a course who signs in from the landing takes one more 307: `/auth/after-sign-in`
  → `/` → `/my` (before: straight to `/my`). The e2e still lands them on `/my` in both engines.
- A lesson with no exercise or clip that was only opened counts on `/my` but not here: that learner
  sees the landing.
- A row on a course that is no longer published counts here but not on `/my`: that learner still
  sees an empty `/my`, as everyone did before.
- A learner linked to a teacher who has homework but no started course sees the landing; their
  `/my` is one tap away on the pill.

## Measured

Local stack (`http://127.0.0.1:54321`), `npm run e2e -- e2e/signedInHome.spec.ts`, WebKit and
Chromium phones at 360px: 10 passed. New fixture `onb-new-learner@example.com`, no course. The same
hops in both engines:

| Request | Learner with a course | New learner |
|---|---|---|
| `/` | `307 /my` | no redirect |
| `/?fbclid=abc&utm_source=instagram` | `307 /my` | no redirect |
| `/login` | `307 /`, `307 /my` | `307 /` |
| `/?level=B1` | `307 /courses?level=B1` | `307 /courses?level=B1` |
| `/?view=landing` | no redirect | no redirect |

The new learner signs in from the landing's "Log in" and lands on `/`; «Начать бесплатно» opens
`/start`. `/` signed in with no course: `scrollWidth/innerWidth` 360/360, EN and RU, both engines.
`npm run budget:local` (same stack): all routes within budget; `/` 188.6 KB (193,116 B) of 202 KB,
the same as 0352's figure; `/my` 170.4 KB (174,504 B).

Wordmark (decision 5), the same spec after the change, both engines: 10 passed. Its `href` is `/` on
`/courses/future-imperfect` for the new learner, who lands on `/` with no query and the pill, and for
the learner with a course, who lands on `/my`; it is `/my` for the editor. The first run failed in
the suite's sign-in setup with `fetch failed` to `127.0.0.1:54321` (the local-gateway drop recorded
in 0308 "Local runs"); the gateway's health check then answered 200 five times out of five and the
rerun passed.

Full `npm run e2e` after decision 5 (fresh build, local stack, both engines): 105 passed, 24 failed,
3 skipped; `signedInHome` passed. The 24 are three specs, none touched here:
- `catalogueFilters` (14) and `dinoGame` (8) expect seven listed courses including `cal-demo`; this
  local database has no `cal-demo` and lists three (`no-way`, `tricky-pairs`,
  `songs-enjoy-the-silence`; `select slug, listed from courses`), so the landing has no phrase of a
  listed course. Local data, not code: nothing in this change reads or writes `listed`.
- `accountPill` (2): the landing header at `/?view=landing` signed in, EN, reported slack -2 against
  a minimum of 8. First read as crowding inferred from VIS-012 (`d4cd97f`). That reading was wrong:
  it was the measurement (`e2e/headerSlack.ts`). The header's row 2 (toggle and "Courses",
  `col-span-2`, 182 px) was counted against the `1fr` track alone, so the row-1 need came out as
  182 + 12 + 136 = 330 in 328 px. Fixed in the helper, in its own commit: a spanning child counts
  against the tracks it spans, and each row now also prints its rendered gaps. After the fix, both
  engines, `accountPill` and `signedInHome`: 12 passed; landing signed in, row 1 (logo 161 + "My
  learning" 136), need 309 of 328, slack 19, rendered gap 12 px; RU slack 42; signed out EN 86, RU
  84. No header change.

Not driven end to end: Google and Telegram sign-in and the emailed confirmation (their route tests
now expect `/`). Not measured: a real phone, an in-app browser, dark theme.

## Revisit if

- Learners with a course complain about the extra hop after sign-in, or it shows in timings.
- New learners who reach the landing still don't start a lesson: then the landing's signed-in state
  needs its own design, not a redirect.
