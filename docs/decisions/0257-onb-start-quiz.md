# 0257 — ONB: "Start for free" opens an onboarding quiz

Status: decided (owner, 2026-11-28, in chat). Cards: ONB-001 (the route table and resolver), ONB-002
(the pages at /start), PAY-002 (pricing, a decision card). Spec: `docs/onboarding-quiz.md`. No code
in this commit.

## Context

- **The partner's draft.** «Кнопка «Start for free»: опросник, который подбирает маршрут» (claude.ai
  artifact 9NrjWsJLwSZwMxMSTYoZav, read 2026-11-28). The landing's "Start for free" asks a goal, a
  level framed as everyday situations and one follow-up, then suggests one or two routes (packages of
  three or four courses) and the course to start with. Her draft also sells the routes; that part is
  left to PAY-002.

- **Why both "Start for free" buttons now go where "All courses" goes.** `app/(english)/page.tsx:38-43`
  takes `getPublishedCourses()[0]`, asks `firstOpenLesson` over its lessons, and falls back to
  `"#catalogue"` when there is none (line 43). `getPublishedCourses()` orders published, listed courses
  by `created_at` ascending (`lib/publicCatalogue.ts:45-53`). So whenever the oldest listed course has
  no lesson open to the visitor, both buttons scroll to the catalogue, exactly like "All courses". That
  the oldest listed course is now Tricky Pairs, published with no lessons, is the owner's report in
  chat on 2026-11-28; it was **not probed** for this decision (no hosted read in a bookkeeping
  commit), so it is recorded as an assumption. The code path above is what makes the fallback possible
  at all, whatever course happens to be oldest: 0070 Decision 2's "first published course" rule held
  only while the first course was a finished one.

## The owner's picks (chat, 2026-11-28)

1. Both buttons (hero and closing card) open the quiz. No interim fix first.
2. Courses a route names that are not live show as Coming soon. The free start falls back as
   `docs/onboarding-quiz.md` ("The result") says.
3. No prices in v1. PAY-002 decides pricing.
4. EN and RU, following the landing's saved choice, with no toggle on the quiz.

## Defaults taken in chat, open at ONB-002's plan checkpoint

- The routes live in code (`lib/onboarding/`), not in Studio.
- The answers live in the URL. Nothing is stored.
- No analytics event yet.
- GET forms with zero client JS.
- Single-choice answers advance on tap (her prototype selects, then Next).
- "First goal" means Q1's list order, not tap order.
- The work + A2 next step shows even when the package came from another goal.
- The fun + A2 songs note shows only while no A2 song course is live.

## The cost, stated plainly

0070 Decision 2 made the landing one tap from a free lesson (bio link → `/` → lesson). With the quiz
it is six taps for one goal with a Q3 (Start for free, the goal, Next, Q2, Q3, Start for free), five
for one goal without a Q3, and eight for two goals with two Q3s. The catalogue path ("All courses" →
a course card → its lesson) is unchanged, and so is every direct link to a course or a lesson. The
owner accepted this on 2026-11-28.

## Handoff exceptions recorded in the same commit

Each is scoped to the landing's "Start for free":

- "Product thesis": "no placement test" gains the onboarding-quiz exception (a recommendation, it
  scores, stores and gates nothing).
- "Audience and language": "No interstitial and no 'choose your level' gate anywhere" gains the one
  exception; "All courses", the course cards and every link to a course or lesson stay one tap.
- "Audience and language": the quiz at /start follows the saved EN/RU choice with no toggle of its
  own, like `/my` (0120).
- "Open questions", "Pricing model": the draft's route bundles, decided on PAY-002.

## Considered and not chosen

- **An interim fix** (the hero going to the first catalogue course with an open lesson). It would
  restore one tap today, but the owner chose to go straight to the quiz.
- **Hiding courses that aren't live.** A route would shrink to one or two courses and stop reading
  as a route; Coming soon keeps the shape the partner designed.
- **Keeping the old target until every package has content.** Most packages have no live course yet
  (`docs/onboarding-quiz.md`, "Packages"), so this would postpone the quiz indefinitely.
- **Prices with an external pay link.** Needs a price somewhere and a grant path per sale; that is
  PAY-002's question.
- **In-app checkout.** Parked with the merchant-of-record route (handoff, "Payments").
- **Russian only.** The landing that sends visitors to the quiz is bilingual (0080); a Russian quiz
  behind an English landing would switch language mid-path.
- **English only.** The audience is Russian-speaking, and the partner's copy is Russian.

## What would make us revisit

- Learners leave inside the quiz (measurable once the proposed funnel-event card lands).
- Learners or the partner ask for a skip link.
- The partner changes the routes often enough that a commit per change hurts. Then the table moves
  to Studio.
- PAY-002 adds prices.
