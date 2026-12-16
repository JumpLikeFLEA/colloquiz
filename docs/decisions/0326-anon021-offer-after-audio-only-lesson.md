# 0326 — The sign-up offer after a finished audio-only lesson

2026-12-16, ANON-021 (#389), decided unattended under `--no-approval`. Amends 0079 D7's offer
gate; 0310 Decision 4 (an exercise-free lesson with clips is complete once every clip is
listened) is unchanged.

## Context

`RegistrationOffer` mounted only after a complete, scored lesson (`LessonCompletion.tsx`,
`complete && score.status === "scored"`; docs/decisions/0311, "Observations for PLAY-027"). A
lesson with clips and no exercises is never scored, so an anonymous learner who finished one was
never offered sign-up, and their listens reached an account only if they later finished a scored
lesson. The claim path already carried listens (`RegistrationOffer.stashLocalAttempts` sends a
listens-only payload; migration 126's `claim_pending_claim` records the listen elements).

## Decision

1. **The offer also follows an exercise-free lesson whose clips are all listened.**
   `LessonCompletion` takes `clipCount` (the lesson's clips in all, `clips.total` from
   `LessonPlayer`) and shows the offer when `progress.total === 0 && clipCount > 0 &&
   clipsLeft === 0`, beside the scored-lesson rule, which is unchanged. Same card, same place,
   same inert drawing in the author's preview.
2. **A theory-only lesson (no exercises, no clips) still gets no offer.** It is complete on
   opening (0143), so the offer would appear the moment the lesson opens, before anything was
   finished, and it has nothing to carry to an account. Options weighed: offer on every complete
   lesson (rejected for those two reasons); offer only on audio-only (chosen).
3. **A lesson with exercises and clips is unchanged**: `complete` already requires every clip
   (0310 Decision 4), and it is scored.

## Evidence

- `LessonCompletion.test.tsx`, "an audio-only lesson (no exercises)": the offer after every clip;
  none with one clip left and the offer once it is heard (positive control in the same test);
  none signed in; none on a theory-only lesson (whose card is shown). With the component change
  stashed, the two positive tests fail (2 failed | 18 passed); with it, 27 of 27 pass with the
  listens tests.
- Local stack (all 133 migrations, `db reset` + seed), a scratch audio-only lesson (two WAV
  clips, `published_audio_count = 2`) in `play-006-smoke`, email confirmations on locally (the
  ANON-014 recipe), Edge headless at 360px:
  - before playing: "2 audio clips" left, offer 0; after clip 1: "1 audio clip" left, offer 0;
    after clip 2: offer 1. The browser's `alliengll.listens.v1` held `a1` and `a2`.
  - 360px: offer collapsed 360/360, offer form 360/360.
  - Sign-up from the offer: `/api/pending-claims` 201. The Mailpit link opened in a **fresh**
    browser context (listens store `null`), so only the claim could carry them:
    `lesson_listens` for the new account held `a1|played` and `a2|played`. Signing in on
    `localhost` and opening the lesson: 2 "Listened" marks, no clips left, no offer.
  - Cleanup: the scratch lesson, its version, the 5 `@verify.test` users and the pending claims
    deleted (0 | 0 | 0 | 0); `supabase/config.toml` restored.
- Budget: see "Budget" below.

## Budget

`npm run budget:local`, `Supabase: http://127.0.0.1:54321 (--local: the local stack)`, the
change stashed (before) and restored (after), same build otherwise:

| route | before | after | budget |
|---|---|---|---|
| `/courses/future-imperfect/applied-practice` | 297.0 KB (304146 B) ⚠ OVER | 297.0 KB (304174 B) ⚠ OVER | 297 KB |
| `/courses/future-imperfect/true-or-false` | FAIL (goto timeout 15 s) | 268.9 KB (275354 B) | 269 KB |
| `/courses` | FAIL (goto timeout 15 s) | 176.5 KB (180717 B) | 184 KB |
| `/` | 193.5 KB (198136 B) | 193.5 KB (198136 B) | 202 KB |

Every other route printed the same bytes before and after. The change costs the lesson route
28 B. `applied-practice` was already over its budget before it (304146 B > 297 × 1024 = 304128
B), so the guard exits 1 on master too; that is proposed as its own card, not absorbed here. The
two "before" timeouts are `page.goto` waits on a cold `next start`; both routes printed figures
in the "after" run.

## Observations (not changed here)

- **Local stack only:** the confirmation email links to `site_url` (`127.0.0.1:3000`) and the
  confirm route redirects to the absolute `next` on `localhost:3000`, so the session cookie is on
  `127.0.0.1` (`sb-127-auth-token@127.0.0.1`, printed) and the first landing renders signed out
  ("2 audio clips left", even after a reload in that context). Production has one host. The
  verify skill's ANON-014 note says to drive `localhost`; it does not say the link itself is
  `127.0.0.1`.
- **Hypothesis, not verified on a phone:** the listen watcher is a chunk loaded on a clip's
  first `play` (`AudioBlock.tsx`, `listenOnPlay.ts`). On the cold dev server a 2-second clip
  ended before the chunk arrived, and nothing counted it until it was replayed. A very short clip
  on a slow connection might do the same in production.

## Revisit if

- Theory-only lessons gain something to carry (a read or open that is claimed), or the owner
  wants the offer on every complete lesson.
