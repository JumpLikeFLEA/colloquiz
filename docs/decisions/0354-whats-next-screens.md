# 0354 — "What's next?": the screens after a course and after a package

Status: decided 2026-12-23 (owner, in chat); being built under PROG-028 and PROG-029. Changes
PROG-008's (0209) "Next course" for every course the spec lists. Bundle pricing is 0355.

## Context

Owner, 2026-12-23: after one course a learner should move on to the next one or buy the whole
package. Spec: `Floyd_тексты_финального_экрана_курсов.md` (every RU and EN string, the per-course
tables, prices); mockups: the Design canvas "Floyd: экраны «Что дальше?»". Today the course-complete
card offers the next listed course by `created_at` (`lib/courseCompletion.ts` `nextCatalogueCourse`,
0209 Decision 7), whatever the learner just finished.

The spec keys the screen to the course finished, not to the onboarding quiz: many learners pick a
course themselves and never take the quiz. The packages are the quiz's (0257), with the spec's
membership and order.

## Owner's calls (2026-12-23, asked in the session)

1. Bundle purchase is part of this work (PAY-011), with upgrade credit (0355).
2. A learner reaches the page with one tap from the course-complete card, not automatically.
3. The next-course card shows the course's cover image, not the mockups' drawings.

## Decisions

1. **Its own page, in the saved language.** `/courses/[courseSlug]/next` (after a course or a
   package) and `/practice/[level]` (the picker), server-rendered, RU or EN by the surface cookie
   (`lib/alliengll/surfaceLang.ts`). Lesson chrome stays English (0080 Decision 5); the
   course-complete card's "What's next?" button is chrome.
2. **One tap.** The course-complete card in the player and the course hero replace "Next course: X"
   with "What's next?" for a course the resolver knows. The lesson score, the two progress numbers,
   Share and the sign-up offer stay where they are. Courses the spec does not list (teacher
   courses, `present-perfect`, cohorts) keep "Next course" (0209).
3. **Packages stay in code**, in `lib/onboarding/routes.ts`, one list for the quiz and this
   feature, as 0257 decided for the quiz. Their membership and order become the spec's; the quiz's
   route cards for packages 2 and 3 then list five courses. The copy lives beside the pages
   (`whatsNextCopy.ts`), keyed by course slug and package key; the partner does not edit it in
   Studio.
4. **The next course is the next unfinished live course in the package's cycle**, starting after
   the course finished. The spec's pitch and button are written for the TARGET course, and in each
   package every course is the target exactly once, so the text is looked up by the target and a
   skipped course still gets the right pitch. The headline is looked up by the course finished.
5. **Every course of the package complete** shows the package screen instead. After an A2 package
   the target is the B1 package the spec names; after a B1 or B1+ package, the package or songs it
   names. When that package is complete too, the next unfinished package of B1 and B1+ in spec
   order, then songs (the spec's B1 rule, applied after A2 as well). A fallback target shows its
   practice-card text, because the spec's text describes the package it named.
6. **The practice link** ("I want more practice at A2/B1") shows while a package at that level is
   unfinished; `/practice/[level]` lists exactly those, and its heading changes when one is left.
7. **Ownership is SQL's.** "Already in your package" means no published lesson of the package's
   courses is `needs_entitlement` in `course_lesson_states`, the function RLS and the course page
   already use; the page never recomputes access. A learner who owns the package sees no band and
   no other-direction link.
8. **Before/after recordings** come from the course's voice tasks marked `compare: before|after`
   (`lib/voice/beforeAfter.ts`; every authored course has the pair) and the learner's own
   submissions. The block shows only when both takes exist and play; its line is the final
   analysis's `summary`, shown only while `VOICE_ANALYSIS_MODE` is on and the analysis exists. The
   browser's own audio controls (`SignedAudio`), no drawn waveform.
9. **Anonymous visitors** get the course screen without recordings; package completion is not
   checked for them (their progress is in the browser, and a whole package of fully free courses
   does not exist). A signed-in learner who opens the page for a course they have not finished is
   sent to the course page.
10. **Buttons.** The main button and "Try it for free" open the first open lesson of the target
    course (lesson 1 for a learner who has not started it); the other-direction link opens the
    course page; "Help me choose" opens `/start`; the songs target opens `/courses?topic=songs`.

## Built under PROG-028 (decided unattended, 2026-12-23)

11. **The package screen ships with the course screen**, without its practice link: a learner whose
    package is complete taps "What's next?" too, and must not land on a half-built page. Its
    headline, text, button, the ticked course list and the target card are here; the "I want more
    practice" link and `/practice/[level]` stay PROG-029's (built, Decisions 19-22).
12. **Not a listed course, or not a course at all.** A course the spec does not list, and a
    signed-in learner who has not finished the course, are redirected to the course page; a slug
    that is no course is a 404.
13. **The band's currency** is the buy page's rule: the visitor's country (`x-vercel-ip-country`)
    when the bundle has a top-up in it, else EUR first. The band names the courses
    `bundle_quote` would open (`left`, entitlement-based, 0355), while "Already in your package"
    and the hidden band follow `course_lesson_states` (Decision 7). The two differ only for a
    course open without an entitlement (free, or a pass): see "Found while building".
14. **The other-direction link and the outside package link** show only while their course is
    live (published and listed); an unlisted course has no page a visitor should be sent to.
15. **A signed-out visitor** whose package has only the finished course live gets the package
    screen: the resolver counts the finished course as done, and there is nothing else left.
16. **The author's lesson preview** shows "What's next?" like the player, so the author sees the
    learner's card.
17. **A local fixture, opt-in:** `scripts/seed-whats-next-local.ts` lists three more p1 courses, a
    bundle and three learners, and `--unlist` takes them back out. It is not part of `seed:local`,
    because the e2e catalogue spec counts seven listed courses (OPS-061).

18. **The page follows the saved choice at +3 B on every English route.** `npm run budget:local`
    (local stack, `http://127.0.0.1:54321`) at dc41746 and with this work: every English route
    +3 B gzip (e.g. `/courses/play-006-smoke` 176163 -> 176166 B, `/courses` 178825 -> 178828 B,
    `/courses/play-006-smoke/buy` 170566 -> 170569 B), the two lessons +4 B
    (`/courses/future-imperfect/true-or-false` 234138 -> 234142 B, `applied-practice` 262964 ->
    262968 B), every route within budget. The +3 B is `pageLangForPath`'s checkout pattern taking
    `next` (shared chunk; without it the page would say `lang="en"` under the RU choice, since the
    path otherwise matches the lesson pattern). Measured, not assumed: putting the card's label in
    `lib/alliengll/copy.ts` cost the lessons +20 B (234158 B), and omitting a null
    `whatsNextHref` from the page props changed nothing (234158 B again), so the label moved to
    its own lazy-only module, `whatsNextLinkCopy.ts`, as `notebookLinkCopy.ts` did (234142 B).
    The new route, `/courses/no-way/next` signed out: 170989 B, budget 183 KB. The acceptance
    asks for the free lesson and the course page "unchanged": not met to the byte. The owner kept
    the +3/+4 B "for now" (2026-12-24, in chat), as with PAY-011's +10 B.

## Built under PROG-029 (decided unattended, 2026-12-24)

19. **The practice card follows the mockups** ("Floyd: экраны «Что дальше?»", `en-practice`,
    `ru-practice`, `*-practice-b1`): a pill with the package's size and tag ("4 courses · B1+",
    `PACKAGES[pkg].level`), the package name, the spec's card text, "Full package" over the price
    row, then "Try it for free". The mockups' drawings are replaced by the card course's cover, as
    owner's call 3 did for the next-course card. The A2 table's "Full package: €60" and the B1
    table's "€60 instead of €75, save €15" are drawn the same way (the price, the struck sum, the
    saving), since the acceptance asks for all three at both levels.
20. **The top-up label.** When part of the package is owned, "Full package" becomes the band's count
    line ("One more course", `moreCoursesLabel`) over the top-up, so the figure never reads as the
    whole package's price. A package the learner fully owns (Decision 7) has no price and shows
    "Already in your package". A package without a bundle offer, or with a free course in its
    bundle (PAY-015), shows no price line rather than a wrong one.
21. **"Try it for free" opens the card's course at the learner's next open lesson** (`practiceView`
    picks the first live course of the package not completed; lesson 1 when not started, Decision
    10). The spec's "lesson 1 of No Way!" is the case of a learner who has not started the package.
22. **Routes.** `/practice/a2` and `/practice/b1` only; any other segment is a 404. A level with
    nothing left (a learner who has finished every package of it) redirects to `/courses`: the
    link to it is not shown then, so only a typed or stale URL lands there. The top bar's back
    link goes to the catalogue ("Catalogue", the page has no one parent). The `<html lang>`
    follows the saved choice through the onboarding quiz's pattern (`START_PAGE`), extended to the
    two paths.
23. **Budget.** `npm run budget:local` (local stack, `http://127.0.0.1:54321`), signed out, on
    seed:local's catalogue: `/practice/a2` and `/practice/b1` 170583 B each (budget 183 KB); "All
    routes within budget." Against Decision 18's figures every English route is +14 B
    (`/courses/play-006-smoke` 176166 -> 176180 B, `/courses/no-way/next` 170989 -> 171003 B,
    `/courses/future-imperfect/true-or-false` 234142 -> 234156 B). Cause NOT isolated. Hypothesis,
    unverified: the longer `START_PAGE` regex in `pageLangForPath`, which ships in the shared
    chunk (Decision 18 measured the same mechanism at +3 B). Decision 18's baseline is 476dda3;
    f199a05 and c605feb lie between, so a rebuild with the regex reverted is what would settle it.

## Found while building (for the owner)

- **A free course in a package hides the band.** `bundle_quote`'s `left` is every course without an
  active entitlement (145), so a free course (for example a free first course of a package) is in
  it with no single-course offer to sum, and `bundlePrice` refuses an incomplete sum rather than
  print a wrong one (`lib/whatsNext/bundlePrice.ts`). If a package on hosted holds a free course,
  its band never shows until the bundle leaves that course out or the struck sum is allowed to skip
  free courses. Not changed here: it is the credit rule's (0355) and the owner's call. Filed as PAY-015 (#445).

## Accepted

- Packages 2 and 3 grow to five courses in the quiz's results too.
- The copy is code: a new course needs a code change to appear on these screens.
- A package whose courses are all free counts as owned: there is nothing to sell, so no band.

## Revisit if

- The partner needs to edit these texts herself: move them to Studio with the packages.
- Packages need to differ between the quiz and this screen.
- A whole package of free courses appears, and anonymous visitors should see its package screen.
