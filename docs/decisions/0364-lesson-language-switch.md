# 0364 — Russian lesson chrome, with the EN/RU switch on lessons, the lesson preview and /runs

Date: 2026-12-25. Factory run `lesson-language-switch` (docs/decisions/0356). The spec is
`.factory/lesson-language-switch/spec.md`. Run 2 of the three the owner split 0361's "later runs"
item 1 into (owner, 2026-12-25; 0363's header): run 1 was 0363; run 3 is sign-in, sign-up and
reset. The owner merges it: it edits `docs/handoff.md` and passes `MAX_CODE_LINES` in
`scripts/factory/policy.mjs`. No database change, no new dependency.

## Context

0361 reversed 0080 Decision 5 (lesson chrome always English) and left the build to a later run.
Before this run the lesson page, the author's preview and its Visitor view, and `/runs` had no
switch, `pageLangForPath` returned "en" for them, and every lesson string was English, imported
by the client components that draw it. The switch's Server Action re-renders the page in place
(0080 D2), and the lesson page makes a fresh `attemptId` and re-reads the learner's history on
every render, which the player keyed its start event, its local-store read and its answered cards
on.

## Decisions

1. **The same switch, in the band.** `LessonBand` (the lesson, the preview, the Visitor view and
   the paid, sign-in and scheduled screens) and `/runs` pass
   `toggle={<LanguageToggle lang label={LANGUAGE_LABEL[lang]} tall />}` to `BandTopBar`. Signed
   in: the two-row phone bar. Signed out, preview and Visitor view: one row, logo, switch, back
   link. From `sm`: logo, switch, back link, pill. The Visitor view's "Visitors can't reach this
   lesson yet" state has no band, so its switch sits alone in a `BandTopBar` above the card.
2. **`backIconOnPhone` on the band and /runs.** Measured signed out at 360px before the prop
   (production build on the local stack, `e2e/headerSlack.ts`, both engines alike): the row
   "Floyd + EN RU + Back to course" needed 353px of a 328px box, slack -25, in English (RU 25).
   With the prop: 84 in both languages. The stacked signed-in bar ignores it (0363 D3).
3. **One read of the choice.** The lesson page, the preview, the Visitor view and `/runs` read the
   cookie once and pass `lang` to the band, `LessonUnavailable`, `StripBackLink`, `AccountPill`,
   `LocalDateTime` (`ru-RU` / `en-GB`), `getVoiceTasksContext` (which no longer reads the cookie
   itself), `getWritingCheckContext` and the player. `pageLangForPath` returns the saved choice
   for `/courses/<c>/<l>`, `/preview/lessons/<id>[/visitor]` and `/runs/<r>`.
4. **How Russian reaches the browser.** English stays where it was: each client component imports
   its own English module, so a string ships in the chunk that draws it. Each English module has a
   Russian twin (`*Ru.ts`) that no client module imports. For "ru" the page builds a payload of
   the sections it can draw (`lessonCopyPayload`: voice with a voice task, writing with a writing
   task, ask-the-teacher with a teacher, the Save chip, its panel and the "Add a phrase" dialog
   signed in, the sign-up offer signed out) and hands it, as plain JSON in the server render, to
   `LessonCopyProvider` in both lesson clients. A component reads
   `useLessonCopy(section, english)`; with no provider (Studio's `AnalysisResult` and
   `WritingCheckResult`, the frozen lesson-player demo) it gets its English. Server Components
   (`LessonBand`, `LessonUnavailable`, `TeaserBlock`, `/runs`) pick a language directly.
   `/runs` passes the analysis view's Russian labels to `AnalysisResult` as a prop.
5. **Templates, not functions.** JSON carries no function, so the copy that had `(n) => ...`
   holds `{name}` templates filled on the client (`lib/alliengll/fillTemplate.ts`): "Exercise {n}
   of {m}", "{items} left" / «Осталось {items}», "See {n} more to fix", the counters, the daily
   cap, "Play {phrase}". A line whose slot is an element (the consent line's two links, «Он
   откроется {date}.», «Запишите её в уроке {lesson}.») is cut by `templateParts`. English
   output is unchanged.
6. **The player keeps its first attempt.** `LessonPlayer` keeps the first `attemptId`, document,
   course context and server history (earlier attempts, listens, best score) for the life of its
   mount, keyed by the lesson version (or the lesson path); a different version takes the new
   ones. So the switch sends no second `lesson_start`, records no second open, does not re-read
   the local store, does not reshuffle options, shows no "Your best" for this page's own answers
   and remounts no card. The recorder's and the sign-up offer's notices are kept by name, not by
   their text, so they re-render in the new language.
7. **What follows and what does not.** Follows: every string in the spec's Copy section, Russian
   plurals, points `ru-RU` ("1,5 из 2", `formatPoints`), the voice task's limit ("2 мин 30 с",
   `formatVoiceDuration(seconds, lang)`). The writing result box is Russian at A2 under either
   choice (0313 D17); at B1/B2 it and its headline follow the choice (`checkResultCopy(level,
   lang)`, `headlineParts(level, h, lang)`; `GET /api/writing/checks/<id>` reads the cookie).
   The headline is worded on the server, so the card holds it as data seeded once at mount (and
   by the last poll). After a switch the card takes the headline from the page's new render
   whenever that render carries the same check with one (`WritingCheck.tsx` `CheckView`), which
   also covers a check that finished by polling before the switch. Considered and not taken:
   refetching the status route on every switch, a second request for what the re-render already
   brings. Round 2 code review found the stale headline; `WritingCheck.test.tsx` "the headline
   after an EN/RU switch" fails without the fix (2 of its 3 tests).
   Never changes: authored content, titles, the AI's own text, the tab title (`finalMeta`) and
   share cards, the 404 and error boundary, `PreviewBar`, `VisitorBar`, the Visitor view's editor
   cards, the ask-the-teacher attachment card (`attachmentLabelsEn`), `LessonPlayerError`.
8. **Three sections left `copy.ts` for the budget.** The first build put the free lesson signed
   out at 237,020 B against the base commit's 234,190 B (+2,830). Without the band's switch it
   was 236,499 B, so the switch cost 521 B and the rest was the player's chunk splitting in two:
   the cold load went from 16 to 17 scripts, and each script response carries about 1.2 KB of
   headers on this server (wire size against the gzipped body, e.g. 4,917 B for a 3,756 B
   body). With the sign-up offer's strings (`signupOfferCopy.ts`, loaded with the offer's own
   chunk), the course-complete card's (`courseCompleteCopy.ts`, in its chunk) and the paid
   notice (`notAvailableCopy` in `signInCopy.ts`, server only) out of `copy.ts`, and
   `templateParts` out of `fillTemplate.ts`, the lesson page has five entry chunks again.
9. **Literals.** The four the spec names moved into the copy: the strip's contents door
   ("Contents"), the matching slot's two buttons, the strip's "Add a phrase" door. Russian words
   for the voice limit's units are new (not in the spec's Copy): «мин», «с».
10. **The Notebook** names the Russian chip: «нажмите „В словарь“». The Studio Guide's Preview
    article has the tip; `lib/studioGuide/articles.test.ts` checks it.

## Measured

Local stack `http://127.0.0.1:54321`, seeded (copied from printed output):

- `npm run budget:local` ("Supabase: http://127.0.0.1:54321"), base commit `dbfe166` and branch
  head, both "All routes within budget.", no `budgetKB` changed. The free lesson signed out
  (`budget.ts:183`) 228.7 KB (234,190 B) → 229.5 KB (234,979 B), +789 B; signed in 304.5 KB
  (311,858 B) → 305.3 KB (312,580 B); `applied-practice` 256.9 KB (263,016 B) → 257.7 KB
  (263,887 B); `/` 188.7 KB (193,188 B) → 188.7 KB (193,184 B); `/courses/future-imperfect`
  172.1 KB (176,242 B) → 172.1 KB (176,234 B); `/runs/…f1a0` and `…f1a1` 174.9 KB (179,091 B) →
  175.5 KB (179,738 B), of 184 and 179. The base figure was measured twice, 234,190 B both times.
  Before Decision 8: 237,020 B (+2,830), and 236,499 B with the band's switch taken out.
- After `next build`, `rg -l -F` for «Нажмите, чтобы сопоставить», «Сохраните свой прогресс» and
  «Разбор ответов» under `.next/static` printed nothing (the same search under `.next/server`
  finds them, so the search works).
- `npm run e2e -- e2e/lessonLanguage.spec.ts` inside the full `npm run e2e` (WebKit iPhone and
  Chromium Pixel at 360px): 24 passed, 1 skipped. The skip is WebKit's voice test, which printed
  "voice: skipped, the engine has no MediaRecorder or mediaDevices here: not measured"; on
  Chromium a take recorded from the faked microphone stayed under «Ваши записи» after RU. Header
  slack at 360px, both engines alike: signed out, the preview and the Visitor view 84 (EN and RU,
  every route); as prog002 and prog007 (two rows) 69 EN, 119 RU. The switch 44px high on every
  route; at 1280px left of the back link and the pill (signed out x 735, `/runs` x 895, prog002 x
  570, prog007 x 730). The gaps test: "go" typed and kept through RU, "on" typed while the Server
  Action was held back 3s and kept, the checked result, score and strip count unchanged through
  RU and EN, one `lesson_start` POST across both switches, the local attempt store unchanged by
  the switches; the page measured 360/360 after the check.
- The full `npm run e2e`: "272 passed", "2 failed", "4 skipped", "4 did not run". Both failures
  are in `e2e/languageSwitch.spec.ts` on Chromium, on pages this run does not touch: `/start`'s
  heading also read by Next's route announcer (a strict-mode match of two elements), and the
  buyer's login form timing out (`scripts/fixtureSignIn.ts:28`, the 0363 D7 intermittent), which
  left its four checkout tests unrun. `npm run e2e -- e2e/languageSwitch.spec.ts` then printed
  "50 passed".
- `npm run viewport360` against the dev server on the local keys, each with a state-specific
  `--expect`, with and without `--cookie=colloquiz_landing_lang=ru`: 22 runs, every one
  `scrollWidth/innerWidth 360/360` and exit 0 — signed out on the free, paid, sign-in, gaps,
  writing and voice lessons and `/runs/…f1a0`; as prog002 on the free lesson; as prog007 on
  `/runs/…f1a1`; as play006-editor on the preview and the Visitor view.
- `npm test`: "Test Files  363 passed (363)", "Tests  4413 passed (4413)"; render tests in
  `lessonLanguage.test.tsx`, `runs/[runId]/page.test.tsx`, `WritingCheckResult.lang.test.tsx`,
  the twins and payload in `lessonCopy.test.ts`, the switch keeping state in
  `LessonPlayer.languageSwitch.test.tsx` (which fails with the pin removed).
- Screenshots at 360 and 1280 in `.factory/lesson-language-switch/shots/`.

## Not verified

- WebKit recording a take (no MediaRecorder in that engine here), and a voice take or sent
  recording with AI feedback in Russian in a browser: the analysis panel's strings are covered by
  the twin test and `/runs`'s render test only.
- A writing check result at B1 in Russian in a browser (no local fixture has a finished check);
  `WritingCheckResult.lang.test.tsx`, `lib/writing/analysis/headline.test.ts` and the switch
  tests in `WritingCheck.test.tsx` cover it.
- Ask-the-teacher, the Save chip, its panel and the "Add a phrase" dialog in Russian in a browser:
  their strings travel only signed in with the right fixture; covered by the twin and payload
  tests, not driven.
- The scheduled screen in a browser (no local cohort lesson is scheduled for these fixtures); the
  render test checks the `ru-RU` date.
- A real phone and an in-app browser.
- Screen-reader-only English left in the player, not in the spec's Copy section: the carousel
  slide's "1 of 3", the typed gap's "Gap 1", a drag gap's "Gap 1, empty" and "… in gap 1. Tap to
  remove, or drag to move", the ordering handle's "Drag to reorder …", matching's "used N times".

## What would make us revisit it

Partner edits to the Russian (all of it is pending her review; the consent line the owner's), run
3 reusing the sign-up strings, a lesson chunk that splits again (the budget's free lesson has
about 0.2 KB left under this spec's 1.0 KB bar), or a learner reading «Notebook» as untranslated.
