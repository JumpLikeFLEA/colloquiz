# 0362 — My learning redesign

Date: 2026-12-25. Factory run `my-learning-redesign` (docs/decisions/0356). The spec is
`.factory/my-learning-redesign/spec.md`; the owner's spec and mockups are in
`docs/design/my-learning/`. The owner merges it: it edits `docs/handoff.md` and deletes
`MyTabs.test.tsx` with the component it tested.

## Context

Every card on `/my` looked alike and the course to continue sat halfway down (spec, "What happens
today"). The owner's redesign puts one main block at the top, Notebook and Quiz blocks with a
preview, a "Keep Talking" block, and one header with the EN/RU switch (0361) and a Settings gear
on every My learning page.

## Decisions

1. **One header on every My learning page** (`app/(english)/my/MyHeader.tsx`): the Floyd logo,
   then "All courses" (from `sm`), the shared `LanguageToggle`, the pill and a 44px gear link to
   `/my/settings`. `MyTabs` (0251), its copy and its test are deleted; the Notebook is reached
   from its block, Settings from the gear, Messages from `/my`'s Messages section. Pages that had
   a back link keep it as a link under the header: the Quiz hub "← My learning", a Quiz mode
   "← Quiz", a thread "← Messages" (the list's title, not the old "All messages"). The
   Notebook's download moved from the bar to its title row. Other pages keep their column width.
2. **The switch is 44px high in this header only** (`LanguageToggle`'s new `tall` prop). The
   landing, catalogue and course headers keep their size: the spec leaves those headers alone.
3. **The pill** (`AccountPill`): "My learning" / «Моё обучение»; below `sm` the circle only, the
   accessible name unchanged (superseding 0252's never-hidden label, on every English page). An
   editor's pill is a native `<details>` with "My learning" and "Studio" (the 0086 precedent, no
   client JS; the open menu's `::before` covers the page so a tap outside closes it). The Studio
   row left `/my`.
4. **The main block's pick is pure** (`lib/myLearning/home.ts`, tested):
   - New: the home lists no course.
   - Continue: of the courses with a `continueLesson` that are not finished, the latest
     `lesson_opens.last_opened_at`; never-opened courses last, in the home's order.
   - Start: else the first purchased course that is not started, opening its first lesson whose
     SQL state is `open`, else the course page.
   - Choose: anything else.
   "Purchased" is a live `course_entitlements` row or a live run enrolment; an access pass does
   not count. "Finished" is `attempted === total` with `total > 0`.
5. **"Not started" is never a course with progress.** A course with completed lessons but nothing
   left the learner can open (the rest paid or scheduled) counts as in progress in My courses,
   numbered "Lesson {completed + 1} of {total}"; it is never the Continue block (no lesson to open).
6. **A revoked grant is not a purchase.** The home's `course_entitlements` read now filters
   `revoked_at IS NULL` (058: "revoked_at IS NULL is the one rule everywhere"). Before, a revoked
   grant still listed the course on `/my`; with this change it no longer turns Keep Talking open or
   offers Start. The filter only drops rows.
7. **One new read for "opened last"**: the learner's own `lesson_opens` (056, owner-read RLS),
   reduced to the latest per course, fail-soft (a failure leaves the home's order).
8. **The greeting's name** is the first word of `profiles.full_name`, else of `display_name`
   unless it is "Student" (`handle_new_user`'s default, migration 054) or "Deleted user"; read
   from the learner's own row, fail-soft. No fallback from the email or username. A fixture whose
   full name is "Student Purchased" is greeted "Welcome back, Student!", by this rule.
9. **The Notebook block's preview** is the 4 newest Vocabulary entries (`my_vocabulary`, one page
   of 4) and the 3 newest fixes (`my_notebook` through `fixRows`), rendered on the server; the
   client island (`NotebookPreviewTabs`) only swaps which list shows. The tabs are the real
   Notebook's names (Phrases was retired, 0339), so the Phrases hint is dropped and the Words hint
   serves Vocabulary. A pending translation reads the Notebook's `trPending`; a word with none and
   none coming reads `trNone`. A failed read shows the block without the tabs.
10. **The Quiz block's count is the playable words** (`getQuizWordTotal`, 0341 Decision 2). A mode
    link goes to the mode when that count meets `QUIZ_MIN`, else to the hub. The mode pages check
    distinct translations, so a learner whose count meets a minimum on words but not on distinct
    translations is sent on to the hub by the mode page, which says why. With 0 words the block
    keeps `quizCopy.emptyBody` and has no links. The block is left out when the count read fails.
11. **Keep Talking is a block only.** Open (`night-sky`, a "Coming soon" label in `highlight`
    where "Start talking" will go) right after the main block for a learner with a purchase;
    locked (`muted`, a `muted-foreground` outline, a grey ring and a lock, "Choose a course") after
    Notebook + Quiz otherwise. No route, no game, no access check: nothing in it links to a game
    that does not exist. The record visual is decorative and `aria-hidden`.
12. **My courses** is every listed course but the main block's: in progress (latest opened first),
    purchased not started, other not started, finished. A 4:3 cover, a thin bar, a status. The
    average score left `/my`; it stays on the course page (two numbers, never blended).
13. **The names are never translated**: in Russian, the Notebook and Quiz page titles, the hub's
    mode titles and the mode pages' titles read Notebook, Quiz, Study, Test, Match, Dino Doors.
    Descriptive lines and the players' own buttons stay Russian. «Кабинет» became «Моё обучение»
    wherever it named this place (the pill, `/my`'s title, the join page and the link statement's
    "leave" line).
14. **Colours map to existing tokens**, no new token or hex value: lilac `night-cloud`, yellow
    `highlight`, the Fixes tab `--door-wrong-fill` (through `bg-[var(--door-wrong-fill)]`: the
    token has no Tailwind colour alias and `app/globals.css` is not edited), mode buttons
    `brand-subtle-hover`, the dark block `night-sky`/`night-text`, the record centre
    `destructive-text`, the rainbow `rainbow-1..6`, the locked block `muted`/`muted-foreground`,
    the fix highlight `success-subtle`/`success`. Theme-invariant fills carry
    `text-highlight-foreground`. The dino floats on `dd-bob`
    (`motion-safe:animate-[dd-bob_4s_ease-in-out_infinite]`); the cloud word is a fixed "hello".
15. **Local fixtures** (`scripts/seed-local-fixtures.ts`): three published, unlisted one-question
    courses and `myl-free`, `myl-start`, `myl-done`, `myl-three@example.com`, one per main-block
    state. Unlisted, so the catalogue's seven listed courses and the landing are unchanged.

## Measured

Copied from printed output (local stack `http://127.0.0.1:54321`):

- `npm run budget:local`: `/my` 171.4 KB against 180/182/182; `/my/notebook` 174.2 (180);
  `/my/quiz` 167.2 (174); `/my/quiz/study` 171.0, `/test` 170.2, `/match` 171.0 (174);
  `/my/quiz/doors` 174.6 (178); `/my/messages` 167.2 (184); `/my/settings` 200.4 (208). "All
  routes within budget." No budget was raised.
- e2e/myLearning.spec.ts, 56 passed: header slack 26px per row on all ten routes, EN and RU; the
  locked Keep Talking text 4.62:1 light, 5.86:1 dark; `animation-name: none` under reduced motion
  (`dd-bob` without); the `/my` column 1040px at 1280px.
- `npm run viewport360`: 360/360 on `/my` in all five states and every other My learning route,
  EN and RU.

## What would make us revisit it

The Keep Talking run (the block then links to the game and its server access check; done by
docs/decisions/0366, run 1 of 2: the block links to `/my/keep-talking` and both read
`getKeepTalkingAccess`), the sample-words run (the Quiz block's empty state), a Studio field for "where you stopped", or a
measured budget overrun on `/my` from the Notebook island.
