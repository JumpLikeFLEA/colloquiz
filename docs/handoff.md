# Handoff — purpose, audience, scope

Read this before any design decision: why the product exists, who it is for, what is out of
scope, and the failure modes already hit. It states what is true now. Each rule's history is in
the decision it cites; this file's text before 2026-12-08 is in `docs/handoff-history.md` (not
loaded: search it when a rule's origin or an owner quote matters). Update this file in the same
commit as any work that contradicts it.

The product is the English mini-courses. Colloquiz, the quiz platform the repo started as, is
legacy and frozen (owner, 2026-12-03, docs/decisions/0280) and is removed under M6 once MIG-004
is decided; see `docs/colloquiz-legacy.md`.

Status (2026-12-03, from the GitHub milestones): M0 to M3 complete. Open: M4 progression &
polish, M5 technical debt, M6 new domain & quiz removal (0333).

## Product thesis

**The goal is to entertain learners with language, not to teach them the language as a whole.**
A positioning statement, not a scope cut: no spaced repetition, no placement test, no
comprehensive curriculum, no long-term retention model. A learner who finishes a course in a
week and never returns is a SUCCESS, not churn. **Completion is the product; retention is not.**
Revenue therefore tracks new courses shipped, not accumulated users: a content treadmill, to be
deliberate about. Anything proposed because "a real language-learning app would…" is out of
scope by definition.

**Two product lines (owner, 2026-10-07).** The thesis is that of the FREE mini-courses, which
are also the funnel. Beside them, a PAID line: cohort courses. A cohort course has a common
start date, runs four weeks with lessons released by week, and repeats as new runs. Each week
has a voice task the partner answers in writing; the same prompt is recorded at the start and at
the end, and a final screen compares the two. Tiers: basic, and extended, which adds a weekly
call or speaking club outside the app (the app shows when, and links to it). The value is
structure, speaking practice and a person who gives feedback, which the partner's audience
survey reported missing (21 respondents, October 2026; her caveat: a small, warm sample). Out of
scope for both lines: spaced repetition, placement tests, a comprehensive curriculum, LLM
grading.

**AI voice analysis (owner, 2026-10-17, docs/decisions/0156).** Every voice take on any course,
free, paid or cohort, gets an automatic AI analysis, shown at once: speech-to-text that keeps the
fillers, then Claude marks the expressions used, one main error, a goal, and how the final
recording compares with the first. Feedback, never a grade, never scored. On a cohort course it
sits beside the partner's written feedback. Built and live.

**The notebook (owner, 2026-11-24, docs/decisions/0235).** `/my/notebook` keeps a signed-in
learner's fixes, AI summaries and words. Its text outlives the 6-month audio purge;
the audio and the analysis do not. A record, not a retention mechanic: no streaks, goals,
reminders, resurfacing or scheduling. Built (PROG-012..025); saving a phrase while signed out
was dropped (0246). **Two parts (owner, 2026-12-18, docs/decisions/0331; built by VOC-005,
VOC-006, 0338, 0340):** Fixes and Vocabulary (highlighted words with a translation; the voice is
VOC-004). Said phrases are retired (0339) and own notes move into Vocabulary. **Built** (0341 to
0344, 0357): a Quiz under My learning drills the learner's own words (Study, Test, Match, Dino
Doors). Vocabulary and the Quiz are practice the learner chooses; no streaks, XP, reminders or
leaderboards.

**Teachers on manual seats (owner, 2026-10-15, docs/decisions/0141).** A teacher pays outside
the app for a seat with an expiry, then builds courses in Studio, links students, groups them,
assigns homework (a list of lessons with an optional due date, not a curriculum), answers their
questions and sees their answers. Their courses are unlisted until an admin promotes one. Seats
are managed at `/studio/authors` (0154); a lapsed seat freezes every Studio write, and nobody
loses access they have (0155). A teacher opens a self-paced paid course for a linked student who
paid them outside the app through a `course_entitlements` grant (0164).
**Data roles (owner, 2026-10-18, docs/decisions/0170):** the platform is the sole controller; a
teacher is an authorised user. A teacher may use what they see to teach that student, but not
export, copy, share or market with it, or keep using it after the link ends. Read 0170 before
building anything that shows a teacher student data (complaints, revisit triggers, the teacher
terms in `docs/release/teacher-terms-draft.md`).

**Exception: the onboarding quiz (owner, 2026-11-28, docs/decisions/0257).** The landing's
"Start for free" opens two to four questions (a goal, the level asked through everyday
situations, one follow-up) and suggests one or two routes of three or four courses, and the
course to start with. A recommendation, not a placement test: it scores, stores and gates
nothing. Every result leads to a free lesson; the catalogue stays one tap from the landing.
Spec: docs/onboarding-quiz.md.

**What's next? (owner, 2026-12-23, docs/decisions/0354).** After a course the spec lists, the
course-complete card and the course hero offer "What's next?": `/courses/<slug>/next`, in the saved
language, with the learner's before/after recordings, the next course of its package, and the rest
of the package at a top-up price (0355). An offer at the finishing moment, one tap, never shown
unasked; no reminders. The packages are the quiz's (`lib/onboarding/routes.ts`), one list for both.
Built: the course and package screens (PROG-028) and the practice picker at `/practice/a2|b1`
(PROG-029).

## The product and the legacy quiz platform

**English mini-courses**: the product. Short English courses for a Russian-speaking A2–B1–B2
audience, built with a partner who authors the content and promotes it on her social media. Its
own landing, free content readable without registration, paid content opened by a grant (see
"Payments"). Around it: Studio for authors and teachers, and `/my` for learners. Its name is
**Floyd**, tagline "born to speak" in both languages (owner, 2026-12-22, 0351, superseding
0161 and 0156 Decision 11), with a violet primary on that surface only (0163); "Alina Cher"
and "Alliengll", its earlier names, survive in code paths (`surface-alina`, `lib/alliengll`),
the redesign's name and the Telegram channel. Colloquiz keeps its own name, and the auth
screens still say "Colloquiz" outside the English panel (0135).

**Colloquiz**: the quiz platform under `/app`. Legacy and frozen (0280): breakage and security
fixes only; nothing new may depend on its code or tables; its rules are in
`docs/colloquiz-legacy.md`. Nothing on the English surface links to it (the footer went,
2026-12-02); it is reached by its URL.

**One domain: colloquiz.app.** No second hostname, no rewrite. One Next.js app, one Supabase
project, one account per person. `/` is the English landing; Colloquiz lives under `/app`
(SHELL-001, 0005). The landing is for visitors: someone signed in who opens `/`, or signs in with
`next` absent or `/`, lands on `/my`, or on `/studio` if they edit at least one course; an explicit
deeper `next` wins, and `/?view=landing` still shows them the landing (0117, 0308). A learner with
no course yet stays on the landing, where "Start for free" and the course stage come first (0353).
**Planned (owner, 2026-12-18, docs/decisions/0333, changing 0226):** the English product moves
to its own domain on this same repo, Supabase project and Vercel project (Vercel Pro),
with colloquiz.app redirecting; there is no move to a new organisation or project. The quiz
product is removed in place, as cleanup, behind MIG-004; the domain switch does not wait for it.
The name is settled (Floyd, 0351); the domain is not.

**Studio (owner, 2026-10-10, docs/decisions/0109)** is the author's workspace at `/studio`:
course editing, Reviews (Recordings | Written answers | AI feedback, 0225), the learners roster,
an inbox of what needs attention, and for admins a Costs page (0207). Author-only
(`can_edit_course`), its own root layout, English chrome, no JS budget of its own; nothing from
it may reach an English route. A tool, not a third product surface. The Colloquiz admin tools
stay at `/app/admin` until M6.

Authors build courses in Studio (0125): a chapter is a level-1 heading, so a lesson is still one
flat block list. **Course import (0203):** an author with an import grant uploads a PDF, DOCX,
Markdown or text file and Claude drafts an unlisted draft course that the author reviews and
publishes; the maintainer's PDF → JSON → import path stays. Whether `COURSE_IMPORT_MODE` is `on`
in production is not recorded here: check, don't assume.

**The learner home `/my` (0120, redesigned by 0362)** is on the English surface, under its
budget, reusing Studio's components but not its shell. It opens with a greeting and one main
block (start for free, continue the course opened last, start a bought course, or choose the next
one), then the Keep Talking block (open with a purchase and linking to the speaking game at
`/my/keep-talking`, where nothing leaves the device, 0366; locked without), Notebook and
Quiz blocks with a preview and the four modes, and My courses; the next call, homework, messages,
teachers, reminders and written-answer feedback follow. Course progress stays two numbers: the
lesson count on `/my`, the average on the course page. One tap from the "My learning" /
«Моё обучение» pill in every English top bar (0252; avatar-only on phones, a `<details>` menu with
Studio for an editor, 0362); needs a sign-in. Every My learning page shares one header with the
EN/RU switch and a gear to `/my/settings` (0362), which carries the theme, sign-in methods, data
export and account deletion. Name, city and
picture stay on Colloquiz's `/app/settings`. The theme is one choice shared with Colloquiz and
Studio.

## Course and lesson shape

These are the rules for the free mini-courses. A cohort course runs four weeks, and each lesson
carries its week as an attribute, so the structure is still course → lesson.

- A course is **3–8 lessons**: 5–8 is the norm; 3–4 exists so a learner isn't faced with a
  month of work.
- A lesson is **10–15 minutes**. Not 5: too short to teach anything.
- A whole course is **roughly an hour of work, finished within a week**.
- Inside a lesson: **short theory block, then a couple of exercises, repeated**, not all theory
  then all practice.
- Subject matter **varies by course** (grammar, vocabulary, phrases, listening, in any mix).
  Nothing may assume a fixed lesson composition.
- **Video is decorative**: a YouTube block inside theory, never required to score an item; a
  lesson is completable without watching it. **Audio** (0217) is a clip in a theory block,
  the browser's own controls, never required to answer and nothing locks; but every clip is
  required for the lesson to be complete (0310).
- Course → lesson. **Two levels, nothing between them.**

**Launch bar: one finished course.** The catalogue need not look full before the first learners
arrive. The first one or two courses are entirely free (owner, 2026-09-24: every lesson
`in_free_sample = true`).

**Catalogue shape.** `/courses` (0277) is course cards (cover, level, price, title, short
description, topics); a card opens the course page with the details and the lesson list. Level,
topic and price filters (0271) narrow it and never gate: with nothing picked every course shows.
Price is worked out from the lessons (Free when no published lesson needs a purchase). The
landing keeps a courses block where the hero comic's dinosaur says each course's 4–5 signature
phrases (written by the course import, 0279) and links to the course.

## Entitlement and access

**Entitlement is course-level.** Buying a course opens all its lessons at once. No per-lesson
purchase, no drip release.

- **No locks and no forced order.** A learner may start at the last lesson, jump around and
  skip. The reel that brought them may have been about lesson 4; sending them to lesson 1 loses
  them.
- **Exception: cohort courses (owner, 2026-10-07).** Lessons open by week, decided in the same
  single SQL function as entitlement, never by the UI alone. Week N of a run opens at its start
  + 7 × (N−1) days; after the run's stored end every lesson is open. Inside an open week there is
  no forced order, and nothing ever locks on a score. While a run is in progress a published
  lesson's week cannot move later, and a begun run's start cannot change, so no edit re-locks a
  lesson a learner could already open (0093). Self-paced courses are unchanged.
- The per-lesson `access_level` has ONE job, **who may open this lesson**: `anyone` (the free
  sample), `signed_in` (any account, which is free), or `entitled`. Not a schedule and not a
  general-purpose lock. `anyone` and `signed_in` lessons ignore the cohort schedule (0094).
- **Preview, precisely:** title, description and item count are visible for every lesson, paid
  ones included. Free-sample lessons are fully playable. A "sign in to open" lesson also shows
  its leading theory, up to the first exercise or self-check, to a visitor who is not signed in.
  Everything else opens on purchase. Partial play of a paid lesson is deliberately NOT built: it
  costs more and weakens the sample.
- **Author intent is frozen into data, not recomputed.** The free sample is an explicit flag set
  at publish time, never derived from lesson ordinals.
- **Entitlement is decided in one place**: a single SQL function that both RLS and the UI call
  (`CLAUDE.md`, standing rules).

## Scoring and progress

- **Nothing demotivates the learner.** 8 of 10 correct is 80%, counted as progress, not a failed
  item. Every mistake shows the right answer, and its explanation when the author wrote one
  (explanations are optional, 0230).
- **One attempt is sufficient.** Retakes are optional, never required; nothing blocks progress on
  a wrong answer.
- **Display the best score, always.** Every attempt is stored; the best is shown; a retake can
  never lower a visible number. A returning learner sees their latest answers, checked, and
  "Retake lesson" starts the lesson again without deleting anything (0298).
- **Course progress is TWO numbers, never blended into one:** lessons completed out of total,
  and the average score across COMPLETED lessons only. A lesson is complete when every exercise
  is answered and every audio clip listened (80% of it actually played), or when it is opened if
  it has neither (0143, 0310). A blended percentage punishes a
  learner for lessons they haven't reached yet.
  - Candidate presentation, recorded, not decided: a ring for completion with the average
    inside.
- **Completion** = every lesson complete (0143), not merely attempted. There is no passing score.

## Performance boundary

**A visitor arriving on the English surface must not download Colloquiz.** A hard requirement:
the audience arrives on a phone, from a social video, on whatever connection they have, and the
first lesson has to start before they lose interest.

- The root layout stays minimal. The Colloquiz shell (`AppSidebar`, `NotificationBell`,
  `DuelRealtime` and its realtime subscription, the duel action-needed badge) lives in the
  Colloquiz route group's layout, never above it.
- Recharts, KaTeX and any Framer Motion the English surface doesn't itself use must not appear in
  an English route's bundle.
- The landing and the free lesson render WITHOUT an authenticated Supabase session: no auth round
  trip and no `@supabase/ssr` client JS on the critical path.
- **Enforced with a number.** A card that adds an English route states a cold-load JS byte
  budget for it and shows the `npm run budget` figure proving it. (Next 16 removed `next build`'s
  First Load JS column; `npm run budget`, OPS-006, sums compressed script bytes from a cold,
  cache-disabled `next start` load in headless Chromium.) Run `npm run budget:local` (OPS-042,
  0245): it builds and serves against the seeded local stack, the only place every guarded route
  prints a figure; plain `npm run budget` serves against hosted, where the signed-in routes fail
  by design. Record the Supabase URL each run prints beside the figures. A budget with no printed
  figure is not evidence.
- One Tailwind build serves both surfaces; the shared stylesheet is accepted. Don't split the
  build to chase it.

## Audience and language

- Learners at A2–B1–B2 who want to study English with minimal effort. Russian-speaking, **mostly
  resident outside Russia**; some are inside.
- **Language, by screen.** One language per screen and no i18n layer: no library, no locale
  switching beyond the toggle below. Studio and Colloquiz chrome are English. (History: 0018
  Decision 5, 0080, `docs/handoff-history.md`.)
  - The English surface's learner chrome is **Russian** (owner, 2026-09-24), from one strings
    module, `lib/alliengll/copy.ts`. Russian is also the language of course content
    (explanations, instructions, theory).
  - **The EN/RU toggle goes on every Floyd page (owner, 2026-12-25, docs/decisions/0361):** one
    switch, in the same place and look, one saved choice in a cookie read server-side, so a
    reload or the next page is already in that language; it changes the interface only, never
    course content, and switching keeps the learner's place and progress. Built so far: `/`
    (`app/(english)/landingCopy.ts`), the course page (`courseCopy.ts`), `/courses`
    (`app/(english)/courses/catalogueCopy.ts`) (0080, 0277), every My learning page (`/my`,
    the Notebook, the Quiz and its modes, Settings, Messages; 0362), and `/start`, `/dino`,
    `/practice/a2|b1`, the course and package checkout and return pages, What's next,
    `/completed`, `/join`, `/pass` and `/invite`, which now has Russian copy (0363), and every
    lesson page, the author's lesson preview and its Visitor view, and `/runs` (0364), and
    sign-in, sign-up and reset on the Floyd entry (`/login` and `/signup` with a `next` outside
    `/app`, and `/reset-password`; 0365). The Colloquiz entry to sign-in stays English with no
    switch (0135). Saving the choice in the account is a later run (a `profiles` column).
  - **Lesson chrome follows the saved choice** (docs/decisions/0364, reversing 0080 Decision 5 as
    0361 recorded), with the switch in the lesson band: player buttons and hints, the band, the
    progress strip, the completion card, the signup offer, the paid, sign-in and scheduled
    screens, the voice and writing blocks and their AI feedback panels. Authored lesson content,
    course and lesson titles, the AI's own text, the tab title and share cards never change; the
    preview's and Visitor view's Studio bars stay English. English stays the client default:
    Russian reaches the browser in the server render (`LessonCopyProvider`), never as a second
    copy in a lesson's JS. The A2 writing result box stays Russian under either choice (0313
    D17); at B1/B2 it follows the choice.
  - The 404 and the error boundary stay Russian. The error boundary's strings live in
    `lib/alliengll/errorCopy.ts`, not `copy.ts`: `error.tsx` is a Client Component that ships
    with every page, and importing copy.ts there shipped the whole strings object (~2.2 KB gzip)
    to `/` (0079 "Budget"). Keep copy.ts out of any client component that renders on `/` or the
    course page.
- They arrive from an Instagram reel, through a single static bio link to `/`, or from a link in
  an Alliengll Telegram channel post to a course or a lesson; both open in an in-app browser.
  **The path from that tap to a playable lesson has no extra clicks.** The entry points (the
  landing and course CTAs, a self-paced course's first lesson) are always playable anonymously:
  every published self-paced course has at least one lesson open to anyone. A later lesson the
  partner marked "sign in to open" shows its title, description and the start of the lesson,
  asks for sign-in, and returns the learner to that lesson (0094). No interstitial and no "choose
  your level" gate anywhere, except the landing's "Start for free", which opens the onboarding
  quiz (0257); "All courses", the course cards and every course or lesson link stay one tap. A
  cohort course may have no open lesson: a visitor who isn't enrolled gets the preview and
  `how_to_join_url` (0093).
- **Anonymous play is a launch requirement.** The first lesson plays with no account; progress
  lives in localStorage until registration, then migrates. Registration is offered AFTER a
  completed lesson; only a "sign in to open" lesson asks sooner, never an entry point. So free
  content needs a genuinely public read path, not enrolment-gated RLS.

## Authoring

- **The partner is not technical. PDF is her source format.** She can't be expected to write
  JSON or Markdown in a defined shape, so a comfortable editing UI is not optional: without it
  "the partner can publish a lesson without Gleb" fails and Gleb becomes the bottleneck.
- **The database is canonical, never the PDF.** PDFs are an IMPORT format; the importer creates
  DRAFTS; a human publishes. Nothing reads content from a file at runtime.
- **Preview is must-have.** An author who can't see the learner's view will publish broken
  lessons; that is why the player landed in M1.
- **Content carries an author id.** Other teachers author on seats (0141); the partner is the
  house author, and every teacher feature is built for her first.

## Content ownership

- **The content is the partner's.** Items stored in a shape only this player can render are not
  exportable in any useful sense. Export means a readable document PLUS the raw data (the storage
  shape was chosen in M1; delivery is M4).
- **Anyone who has paid keeps access to what they bought, indefinitely**, whatever happens to the
  partnership. A promise to customers, not an internal arrangement; it must survive any
  separation.
- Content derived from her material (LLM-drafted items she then edited) is hers on the same
  terms.

## Item types

Five primitives, one registry (`lib/items/`), one scoring contract:

| type | shape | notes |
|---|---|---|
| `selection` | one response | MCQ single, MCQ multi, True/False |
| `selection_grid` | N statements, one choice each | inline True/False |
| `ordering` | permutation of N elements | sequencing; drag is the affordance |
| `matching` | set of pairs | image matching is the same type, image renderer |
| `slots` | N gaps, each with accepted answers | cloze, word insertion; `input: 'typed' \| 'drag'` |

Drag-and-drop is an INPUT AFFORDANCE, not a type: dragging a chip into a gap and typing into it
score identically.

Every item returns `{ earned, possible, subResults[] }`. Lesson score is `Σearned / Σpossible`;
the denominator is constant because English lessons are fixed authored sequences, the same items
in the same order for every learner.

Video, images and audio are THEORY BLOCKS (the `TheoryBlock` union), not item types.

`free_text` is deferred. It can't be auto-scored; it enters as a sixth type implementing the same
interface once LLM grading is built. If that requires changing the interface, the abstraction was
wrong.

**Voice and writing tasks are not item types.** Never scored, they don't touch `lib/items` or the
`{ earned, possible }` contract, and they sit outside the lesson score and completion: a third
block kind beside theory and practice.

- **Voice tasks (owner, 2026-10-07; changed by 0156):** every take a signed-in learner sends gets
  the AI analysis at once, on every course; on a cohort course the partner's written feedback
  continues beside it.
- **Voice exercises (owner, 2026-11-29, docs/decisions/0261):** "Exercise — one AI check". The
  learner records takes on the device and checks one; only that take is uploaded and analysed,
  and SQL allows one check per exercise (migration 114). AI only: never in the review queue.
  With the analysis off it is practice only. The analysis reads the course's level, so an A2
  course is held to fewer errors than a B2 one.
- **Writing tasks (owner, 2026-11-10, docs/decisions/0225):** a prompt and a free-text answer.
  The author ticks whether answers go to a teacher. If ticked, a cohort enrolee's answer goes to
  the course's authors, and a student linked to a teacher who edits the course or assigned the
  lesson sends it to that teacher, who writes feedback; the answer locks once it is published.
  Everyone else practises, and the draft stays in the browser until they ask for the AI check.
  A writing task is not `free_text`.
- **AI check on writing (owner, 2026-12-12, docs/decisions/0313):** a signed-in learner gets one
  AI check per writing task, practice or ticked, behind `WRITING_ANALYSIS_MODE`: errors, a main
  error, what worked, the lesson's expressions used, an improved version, upgrades (B1 and B2) and
  a goal. Spelling and punctuation are not listed as errors, though the improved version corrects
  them; at A2 the feedback and its box are in Russian. Feedback, never scored. While it is on, the
  player does not show the `self_check` example that follows a writing task.

Per-type scoring and normalisation are settled in `docs/decisions/0008`–`0015`. Read those before
changing any scoring behaviour.

## Visual work — when it happens

Three different things with three different right times:

1. **Token hygiene: stop the debt growing, don't pay it off.** `scripts/check-hex-literals.mjs`
   (in `npm run check`) fails on a new hex literal under `app/` or `lib/` (SHELL-003). **Do NOT
   migrate the existing hex literals** as a batch: a big-bang commit with no user-visible payoff.
   The "three known `.dark` bugs" claim never had a citation and is struck; `:root` and `.dark`
   differ only in `--font-size` and `--radius`, which don't vary by theme (SHELL-004,
   docs/decisions/0035).
2. **Item interaction design: with the player.** How a matching item lays out, how a drag target
   behaves on a phone, what a wrong slot looks like. This is whether the item WORKS: an unusably
   cramped matching grid is broken, not ugly.
3. **Brand and aesthetic polish: late.** Typography, illustration, the look; nothing about it
   gets cheaper by happening early. The landing is the one page where visual quality IS the
   function; it was built once, late in M2, and a placeholder landing is never shipped.

## Payments

- **Stripe does not support businesses in Serbia.** Settled; not worth re-researching.
- **The rail is lava.top (owner, 2026-12-07, PAY-003, docs/decisions/0293).** Buyers pay on lava;
  the app opens a course only from a payment it has confirmed with lava; proceeds are withdrawn
  in USDT. Paddle, Polar and Patreon are out of scope, not parked. Whether a Serbian resident can
  register, pass KYC and withdraw is OPS-056 Q1; a "no" reopens this.
- **lava is a payment agent, not a merchant of record** (assumption until OPS-056). The seller
  carries EU VAT and consumer-law duties (the 14-day withdrawal right, checkout consent), decided
  with an adviser before the first real sale (OPS-057).
- **EUR and USD only, no roubles for now.** lava can take RUB (Russian cards, SBP); that stays a
  later owner decision. Until then a learner who can pay only with a Russian-issued card cannot
  buy. Do not add another rail to close it.
- Buyer-side crypto is out of scope (UNCONFIRMED until OPS-056 Q9).
- Ship free before paid.

**Until in-app checkout ships, sales are by hand through lava (0293).** A course's "How to join
(link)" points at its lava product page. Claiming an invite link the partner sends writes one
`run_enrolments` row (run, learner, tier); a refund or chargeback sets that row's `revoked_at`.
`course_entitlements` (`source = 'grant'`) is for comps, test accounts and teacher grants;
in-app checkout (PAY-004..007) will write it with `source = 'purchase'`. A grant on a cohort
course opens every lesson regardless of the schedule.

**Free-access passes (owner, 2026-12-10, docs/decisions/0307).** For testing and marketing, an
admin lets one person open every course in the catalogue, by their account's email or by a link
that works once (`/studio/access`, `/pass/[token]`). It is one `access_passes` row, read by
`_lesson_access_at`, not a row per course: later catalogue courses are covered, unlisted ones are
not, and a cohort course opens regardless of its schedule. A pass is not a purchase: revoking it,
or taking a course out of the catalogue, closes the course for the holder.

## Milestones

- **M0 — foundations & item engine.** Complete.
- **M1 — content & authoring.** Complete. Bar: the partner can publish a lesson without Gleb; it
  included the lesson player, because preview is must-have.
- **M2 — public surface.** Complete. Anonymous play was required for launch.
- **M3 — first paid cohort** (redefined 2026-10-07). Complete: the four-week cohort, voice tasks
  with the partner's written feedback, the before/after screen, the house-teacher features
  (0141).
- **M4 — progression & polish.** Content export; other teachers (seats, freeze on lapse,
  teacher grants, catalogue promotion, "By <name>", the teacher terms); AI voice feedback on
  every course (0156); the Alina Cher redesign; in-app checkout through lava (PAY-003..007,
  OPS-056..058, 0293); Vocabulary and the Quiz (VOC, 0331); the Telegram reminders
  (COH-010..013) at the bottom.
- **M5 — technical debt & test runs.**
- **M6 — new domain & quiz removal** (0226, reshaped by 0333): the domain switch, and the quiz
  removal waiting on MIG-004.

## Deliberately out of scope for v1

- **Spaced repetition and mistake-based review.** Not a capacity deferral: it doesn't fit. A
  course is ~1 hour of work finished in a week; SRS earns its keep only in long-term
  comprehensive learning. See "Product thesis".
- LLM grading of free writing. (The AI voice analysis, 0156, and the AI check on writing, 0313,
  are feedback and never scored; a teacher's feedback on a writing task, 0225, is not grading
  either.)
- XP, leaderboards or achievements for English courses.
- Full interface translation.
- Partial play of paid lessons.
- Rouble payments: a later owner decision, not a second rail (0293).
- Account deletion redesign (the six-FK problem, `docs/adr/0002`).

## Failure modes identified

- **Ordinal-derived free samples.** If "free" means "first N by position", reordering or
  inserting a lesson silently flips a lesson out of the sample and revokes access someone was
  mid-way through. Explicit flags don't have this problem.
- **UI and RLS deciding entitlement separately.** They will disagree, and the direction they
  disagree in is paid content served for free.
- **Per-sub-response explanations are an authoring burden, not a code one.** A 10-row inline
  True/False needs 10 explanations; the partner must know before designing around the type.
- **PDF treated as the source of truth.** Anything that reads content from a file at runtime
  instead of the database re-introduces it.
- **Content stored in a shape only this player can render.** It makes the ownership agreement
  unhonourable at export time, and the cost lands in schema choices, not at export.
- **A check that passes on an empty result.** Particularly the anonymous read path and the
  entitlement function: a policy test against an empty table proves nothing.
- **No forcing function.** No hard commitments; the partner's audience is the nearest thing to a
  deadline, the board the nearest thing to a plan.

## Open questions

- **The partner's role** beyond content and promotion: revenue split, capital, whether this stays
  one codebase under one owner. Named as valid, not answered. Content ownership and purchaser
  access ARE settled.
- **Pricing model: settled (owner, 2026-12-15, PAY-002, docs/decisions/0323).** Single courses
  are sold now. Bundles (packages of courses) are built (PAY-011, migration 145, docs/decisions/
  0355) with upgrade credit: the price depends on how many of the package's courses the buyer
  already owns (a purchase or a grant), and buying it opens only the rest. Admins set them up at
  `/studio/sales?tab=packages`; none is on sale until one is created and priced. Prices are a
  free parameter set in Studio (0319); reminders are their own epic. How a learner pays is settled (0293).
- **Supabase plan** before the first paid cohort: the Free plan may pause a project after 7 days
  of low activity (0076).
- **Partner answers (2026-10-07)** were inputs to the M3 cards and are settled there (runs, the
  extended tier's calendar, formatted feedback text, sign-in lessons in 0094, Telegram reminders
  in 0140 and 0141; the answers themselves are in `docs/handoff-history.md`). Guidance still
  standing, not an enforced rule: until Telegram sign-in (ANON-012) works in the in-app
  browsers, the partner should not mark lessons "sign in to open"; every wall there costs an
  email round trip through another browser.
