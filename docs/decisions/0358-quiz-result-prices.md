# 0358 — The quiz result shows each recommended course's price and buy link

2026-12-24, feature factory run on `factory/pay-012-quiz-result-prices`, built to the spec in
`.factory/pay-012-quiz-result-prices/spec.md`. Card PAY-012 (#413); 0323 Decision 5 lifts the quiz
spec's "No price, no buy button" for prices only. No schema, migration, dependency or entitlement
change. The owner merges it: it reads `course_offers` and adds an entry point into checkout.

## What was built

- **The rule.** A course row on the `/start` result shows a buy link when `PAYMENTS_MODE` is on, the
  course is live (published and listed), it is not a cohort course, it has an active offer, and not
  every published lesson is `open` to the viewer per `course_lesson_states`. That last condition is
  the course page's `!totals.allOpen` (`app/(english)/courses/[courseSlug]/page.tsx`,
  `lib/coursePageProgress.ts` `courseTotals`), false for a course with no published lesson. The
  price is the first offer, EUR first (`sortOffers`); the label is the course hero's
  (`checkoutCopy[lang].buyCourse` + " · " + `formatPrice(..., "short")`); the href is the buy page
  signed in and `/login?next=<buy page>` signed out, as the course page builds it.
- **The reads** (`lib/onboarding/liveRead.ts`). `readQuizLiveState` takes `{ payments }`, which the
  page fills with `paymentsOn()`. With payments off nothing new is read (the existing call-log
  tests in `liveRead.test.ts` are unchanged). With payments on: one `course_offers` read over the
  live, self-paced courses the result draws as rows (`rowSlugs`: each route's courses, and the songs
  when their card shows; never p1's fallback courses, which are not rows), started beside the
  start-candidate walk; then one `course_lesson_states` call per course with an offer, all in
  parallel, through the walk's memo, which now holds each course's state rows rather than its first
  open slug, so no course is asked twice. `courses` now also selects `format`.
- **The shape** (`lib/onboarding/playable.ts`). `LiveCourse.offer` (optional) carries the price;
  `ShownCourse.buy` is `{ href, offer } | null`; `showResult` takes `signedIn` (default false), which
  picks only the href.
- **The row** (`app/(english)/start/StartResult.tsx`): a `PAPER_LINK_CLASS` link under the badges,
  described by the row's title (an id `route-<card>-<slug>`, set only on a priced row).

## Decided unattended

1. **"The learner's currency choice as the course page does" means `offers[0]`, EUR first.** The
   course page has no currency choice, and the result should match the page the learner taps
   through to. (Spec assumption.)
2. **A course open to the viewer in full gets no link**, as on the course page: offering "Buy" for a
   course you own would be wrong. (Spec assumption.)
3. **Signed out, the link goes to `/login?next=<buy page>`**, as on the course hero. That is still
   "a link to its buy page", and it saves the redirect the buy page would make. (Spec assumption.)
4. **The songs card's courses are recommended courses** and follow the same rule. (Spec assumption.)
5. **A live course with an offer and no published lesson shows the link**, the course page's own
   edge (`allOpen` is false). (Spec assumption.)
6. **A lesson with no state row hides the price.** The course page throws in that case
   (`attachLessonStates`, an invariant break); the result does not throw for a price, and does not
   price a course whose state it cannot read either.
7. **A failure costs the price only.** A failed offers read logs its code (`course_offers read:`,
   getActiveOffers' way) and no row is priced; a thrown read is caught and logged the same way; a
   failed state call made for a price leaves that row unpriced. A failure in the start walk still
   throws, as before.
8. **A row with no price renders exactly as before**, with no title id, so `PAYMENTS_MODE=off` and
   unpriced rows are the HTML of before PAY-012 (`page.test.tsx`, "no offer on any row").
9. **`-ml-1` on the link**, so its text lines up with the course title over `PAPER_LINK_CLASS`'s
   `px-1`, the buy page's own use (`app/(english)/courses/[courseSlug]/buy/page.tsx`). Seen in the
   first 360 screenshot, where the link sat 4px right of the title.
10. **No e2e.** Unit tests, `viewport360` and the screenshots on the opt-in fixture cover the
    states. (Spec assumption.)

## Measured

- `npm run budget:local`, Supabase `http://127.0.0.1:54321`: `/start` and
  `/start?g=talk&l=1&talk=1`, desktop and phone, 166.6 KB (170583 B) before the change (fixture
  unlisted) and after it (fixture listed, so p1's two paid courses had offers on the served build).
  Every other route printed the same figure except `/my/notebook`, 177810 B before and 178069 B
  after; this change touches nothing that page imports, and why it moved was not investigated
  (unverified: build or fixture variance).
- `npm run viewport360` and the screenshots: `docs/ui-decisions.md`, "Quiz result: course rows show
  the price and buy link".

## Not included (proposed as cards)

- The package (bundle) price and a "Buy route" button on the result (0323 Decision 5 waits for it),
  now that bundles exist (PAY-011, 0355).

## Revisit if

- The course page's buy rule changes (a currency choice, a country-based currency, a hidden price
  for some state): the result copies it and must follow.
- The bundle price lands on the result: the row link may then compete with a route-level offer.
