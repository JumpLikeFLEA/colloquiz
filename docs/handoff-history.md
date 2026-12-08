# Handoff — history (not loaded)

The full text of `docs/handoff.md` as it stood at commit 52d95e2 (2026-12-08),
before it was rewritten to state only what is true now (docs/decisions/0301).
No session loads this file. Search it when a rule's origin or an owner quote
matters; where it disagrees with `docs/handoff.md`, `docs/handoff.md` wins.

---

## Handoff — purpose, audience, scope

Read this before any design decision. It holds why the product exists, who
it is for, what is deliberately out of scope, and the failure modes this
project has already identified.

The product is the English mini-courses. Colloquiz, the quiz platform this
repo started as, is legacy and frozen (owner, 2026-12-03, docs/decisions/0280)
and is removed under M6 once MIG-004 is decided; see "The product and the
legacy quiz platform" and `docs/colloquiz-legacy.md`.

Status (re-derived 2026-12-03 from the GitHub milestones): M0 to M3 are
complete (M2's exit was the launch rehearsal, OPS-010; M3 was redefined on
2026-10-07 as the first paid cohort course). Open: M4 progression & polish,
M5 technical debt, M6 separation from Colloquiz. Update this file in the same
commit as any work that contradicts it.

## Product thesis

**The goal is to entertain learners with language, not to teach them the
language as a whole.** This is a positioning statement, not a scope cut, and
it settles a class of arguments before they start: no spaced repetition, no
placement test, no comprehensive curriculum, no long-term retention model.
A learner who finishes a course in a week and never returns is a SUCCESS, not
churn. Completion is the product; retention is not.

The consequence is a content treadmill: revenue tracks new courses shipped
rather than accumulated users. Be deliberate about that rather than surprised
by it.

Anything proposed on the grounds that "a real language-learning app would…"
is out of scope by definition. This is not one.

**Two product lines (owner, 2026-10-07).** The thesis above is the thesis of
the FREE mini-courses, which are also the funnel. Next to them sits a PAID
line of more serious content: cohort courses. A cohort course has a common
start date and runs four weeks, with lessons released by week; the same
course repeats as new runs (partner, 2026-10-07: "if the first one works
out"). Each week has a voice task that the partner answers in writing. The
same prompt is recorded at the start and at the end, and a final screen
compares the two. There are two tiers: basic, and extended, which adds a
weekly call or speaking club held outside the app; the app shows when each
call is and links to it (partner, 2026-10-07). The value is structure,
speaking practice and a person who gives feedback — what the partner's
audience survey (21 respondents, October 2026; her caveat: a small, warm
sample) reported missing. Still out of scope for both lines: spaced
repetition, placement tests, a comprehensive curriculum, LLM grading.
**Exception (owner, 2026-10-17, docs/decisions/0156):** a voice take on
any course, free, paid or cohort, gets an automatic AI analysis, shown to
the learner at once. Speech-to-text keeps the fillers, then Claude marks
the expressions the learner used, one main error, a goal, and how the
final recording compares with the first. It is feedback, not a grade; it
is never scored. On a cohort course it sits alongside the partner's
written feedback. Built (M4, VOICE-009..016) and live after the legal
revision (OPS-026, OPS-027, both closed).

**The notebook (owner, 2026-11-24, docs/decisions/0235).** A signed-in learner's
notebook keeps the phrases they said, their fixes, the AI summaries and
their own notes. Its text outlives the 6-month audio purge; the audio and
the analysis itself do not. It is a record, not a retention mechanic: no
streaks, goals or reminders come with it. Its Fixes are a record too, not
practice: no drills, resurfacing or scheduling ("Deliberately out of scope
for v1" stands). The storage, the copy and
the read and delete rules are built (PROG-012, docs/decisions/0238, migration 112,
applied to hosted 2026-11-25), and so is the pure model behind the page (PROG-013, docs/decisions/0239);
the page itself, `/my/notebook`, is built (PROG-014, docs/decisions/0240), so are its ways in from `/my`, the lesson's AI feedback and the course-complete card (PROG-015, docs/decisions/0242, which also removed `/my`'s AI feedback list) own notes with add, edit and delete (PROG-016, docs/decisions/0241), and downloads of a recording and of the notebook as a text file (PROG-019, docs/decisions/0243), and a linked teacher's read-only view at `/studio/learners/[userId]` (PROG-020, docs/decisions/0244), and "Add a phrase" from inside any lesson, for a signed-in learner, from a button in the lesson strip (PROG-022, docs/decisions/0246, 0248). Selecting text in a lesson and saving it from a chip under the selection is built too (PROG-023, docs/decisions/0253, 0254; the chip replaced the bar under the strip in PROG-024, 0255, 0256). Saving a phrase while signed out was dropped (PROG-018, 0246).

**A third line: teachers on manual seats (owner, 2026-10-15,
docs/decisions/0141).** An English teacher pays, outside the app, for a seat
with an expiry. With it they build their own courses in Studio, link their
own students, group them, assign lessons or courses as homework, answer
their questions in the app and see their answers. A teacher's courses are
unlisted until an admin promotes one into the public catalogue. A lapsed
seat freezes the teacher's Studio; nobody loses access they have. It is
built **house first**: M3 gives all of it to the partner as the house
teacher, M4 opens it to other teachers. Seats are built (TCH-007,
docs/decisions/0154, migration 082, owner-applied 2026-10-16): an admin adds,
extends and freezes them at `/studio/authors`, and creating a course needs an
active seat or admin; a lapsed seat freezes the rest of Studio (TCH-008,
docs/decisions/0155, migration 083, owner-applied 2026-10-17). A teacher opens a self-paced paid
course for a linked student who paid them outside the app, through a `course_entitlements`
grant (TCH-009, docs/decisions/0164, migration 087, applied to hosted 2026-10-17). The out-of-scope list above still holds; homework is a list of lessons with an optional due date, not a
curriculum.
**Data roles for teachers (owner, 2026-10-18, docs/decisions/0170):** the
platform is the sole controller; a teacher is an authorised user inside the
service. A teacher's own relationship with a student outside the app
(lessons, payment, contact the student gives them) is the teacher's own
responsibility. A teacher may use what they see to teach that student, in or
out of the app, but not export or copy it, share it, market with it or keep
using it after the link ends. Complaints go to privacy@colloquiz.app; a
credible one freezes the seat and is assessed as a possible breach (Art.
33-34). Revisit if a teacher or school creates student accounts or uploads
student lists, asks for a DPA, or gets an export. The first external teacher
accepts `docs/release/teacher-terms-draft.md` once the owner finalises it.

**Exception: the onboarding quiz (owner, 2026-11-28, docs/decisions/0257).**
The landing's "Start for free" opens a quiz of two to four questions: a goal,
the learner's level asked through everyday situations, and one follow-up. It
suggests one or two routes, each a set of three or four courses, and the
course to start with. It is a recommendation, not a placement test: it scores
nothing, stores nothing and gates nothing. Every result leads to a free
lesson, and the catalogue stays one tap from the landing. Spec:
docs/onboarding-quiz.md.

## The product and the legacy quiz platform

**English mini-courses** — the product. A catalogue of short English courses
for a Russian-speaking audience at A2–B1–B2, built with a partner who authors
the content and promotes it through her social media. Its own landing page,
free content readable without registration, paid content opened by a grant
(see "Payments"). Around it: Studio for authors and teachers, and `/my` for
learners.

**Colloquiz** — the general quiz platform the repo started as (subjects, Quick
Play / Deep Dive / My Quizzes / Groups / Duels / Leaderboard / Achievements,
XP, an AI question generator behind an admin review queue). **Legacy and
frozen (owner, 2026-12-03, docs/decisions/0280):** breakage and security fixes
only; nothing new may depend on its code or tables. Its rules are in
`docs/colloquiz-legacy.md`. Nothing on the English surface links to it
(2026-12-02, the footer went); it is reached by its URL.

**One domain: colloquiz.app, already owned.** There is no second hostname and
no hostname rewrite — an earlier plan assumed one and is superseded. The
English platform is the only surface a visitor is sent to on that domain.

One Next.js app, one Supabase project, one account per person.

**Planned (owner, 2026-11-12, docs/decisions/0226):** the quiz product is
removed completely, then the English product moves to its own domain and
organisation (M6). Every step waits on MIG-004, the owner's go. Until then the
rest of this file stands as written.

`/` is the English landing. Colloquiz lives under `/app` (SHELL-001, decision
0005), so the English surface owns the clean URLs.

**Studio (owner, 2026-10-10, docs/decisions/0109)** is the author's workspace
at `/studio`. It holds:

- course editing, moved from `/app/admin/courses`;
- "Reviews", with tabs Recordings | Written answers | AI feedback
  (docs/decisions/0225, built: WRITE-003);
- the learners roster;
- an inbox of what needs attention;
- for admins, a Costs page (`/studio/costs`, docs/decisions/0207): usage from a durable ledger, bills and limits typed in by hand.

It is author-only: anyone with `can_edit_course`. It has its own root
layout, its chrome is English, and it has no JS budget of its own. Nothing
from it may reach an English route. It is a tool, not a third product
surface. The Colloquiz admin tools stay at `/app/admin` until M6 removes
them (0226 Decision 1).

The PDF -> JSON -> import path stays, run by the maintainer.
**Changed (owner, 2026-10-24, docs/decisions/0203, AUTH-021, CNT-018,
CNT-019, OPS-030):** an author with an admin-given import grant on their
seat can also upload a PDF, DOCX, Markdown or text file in Studio. Claude
(`claude-opus-5-5`) drafts it into a new, unlisted draft course that
the author reviews and publishes. Built through CNT-019 (Studio's
`/studio/imports`, docs/decisions/0204); its production go-live was OPS-030,
closed (the legal revision, then the switch). Whether `COURSE_IMPORT_MODE` is
`on` in production right now is not recorded here: check, don't assume.
**Built (owner, 2026-10-11, docs/decisions/0125, AUTH-015 to
AUTH-018):** an author who already edits a course can also build one in
Studio: create a course, add exercises from the lesson editor, group a
lesson's blocks into chapters (a chapter is a level-1 heading, so a lesson
is still one flat block list), and delete a draft course nobody has
played. Creating a course is built (AUTH-015, docs/decisions/0126,
migration 067), and so are adding exercises from the lesson editor
(AUTH-016, docs/decisions/0127) and the chapter outline (AUTH-017,
docs/decisions/0128). Deleting a draft course is built (AUTH-018,
docs/decisions/0129; migration 068, applied).
The learner home
(PROG-002, docs/decisions/0120) lives on the English surface at `/my`,
under that surface's budget, reusing Studio's components but not its
shell: the learner's courses with the two progress numbers, the next call
for an extended enrolee, and the feedback they received. A signed-in
learner reaches it in one tap from the "My learning" / «Кабинет» pill in
every English top bar (SHELL-040, docs/decisions/0252, which replaced the
account menu), and it needs a sign-in. Beside it, `/my/settings`
(owner, 2026-10-19, docs/decisions/0181) carries the theme, sign-in methods,
data export and account deletion for an English learner, so the privacy
policy's "Settings › Data and privacy" exists on this surface too. Name,
city and picture stay on Colloquiz's `/app/settings`. The theme is one
choice shared with Colloquiz and Studio.

## Course and lesson shape

The rules below describe the free mini-courses. A cohort course runs four
weeks. Each lesson carries the week it belongs to; that is an attribute of the
lesson, so the structure is still two levels, course → lesson. The exact shape
is decided on M3's cohort data-model card.

- A course is **3–8 lessons**. 5–8 is the norm; 3–4 exists so a learner is not
  faced with a month of work.
- A lesson is **10–15 minutes**. Not 5 — that is too short to teach anything.
- A whole course is **roughly an hour of work, finished within a week**.
- Structure inside a lesson is **short theory block, then a couple of
  exercises, repeated** — not all theory then all practice.
- Subject matter **varies by course**: some mix grammar, vocabulary, phrases
  and listening; some are vocabulary + listening only; some are pure grammar.
  Nothing may assume a fixed lesson composition.
- **Video is decorative in v1** — a YouTube block inside theory, never
  required to score an item. A lesson must be completable without watching it.
  **Audio (owner, 2026-11-05, docs/decisions/0217)** is the same: a clip in a
  theory block, played by the browser's own controls, never required to
  answer an item. A listening question can be answered without playing it;
  nothing locks.
- Course → lesson. **Two levels, nothing between them.**

**Launch bar: one finished course.** One exists today, two more are coming.
The catalogue does not need to look full before the first learners arrive.
**The first one or two courses are entirely free** (owner, 2026-09-24): all
their lessons have `in_free_sample = true`. Consequence for M2: the "paid,
not entitled" state is unreachable in the UI at launch, so its preview screen
moves to M3; the RLS denial path is still tested in M2, on seeded data.

**Catalogue shape (owner, 2026-09-24):** the catalogue is course cards — a
cover image, the title and a short description. Tapping the cover opens a
course page with the detailed information and the lesson list.
**Moved (owner, 2026-12-01, docs/decisions/0277):** the catalogue is its own
page, `/courses`, with the filters below. The landing keeps a courses block
in its place: the little dinosaur from the hero comic says each course's
"signature phrases" (short English lines, 4–5 per course, migration 117, written by the course
import since 0279, migration 118)
and links to the course that teaches it, with "All N courses" to `/courses`.

**Catalogue filters (owner, 2026-11-30, docs/decisions/0271).** Above the
cards, three groups of chips filter the catalogue: level, topic and price.
Several picks are allowed in a group; a course matches when it matches any
pick in each group that has one. With nothing picked, every course shows:
filtering is never a gate. Topics are data, managed on Studio's Topics page
by admins and by seats an admin grants. Price is worked out from the lessons
(Free when no published lesson needs a purchase) and gates nothing. Each card
shows its level and price above the title and every topic it has at the
bottom.

## Entitlement and access

**Entitlement is course-level.** Buying a course opens all of its lessons
immediately. There is no per-lesson purchase and no drip release.

- **No locks and no forced order.** A learner may start at the last lesson,
  jump around, and skip. The reel that brought them may have been about lesson
  4; sending them to lesson 1 loses them.
- **Exception: cohort courses (owner, 2026-10-07).** Lessons open by week,
  counted from the cohort's start date. The schedule is decided in the same
  single SQL function as entitlement, never by the UI alone. Inside an open
  week there is still no forced order, and nothing ever locks on a score.
  A run has a start and a stored end. Week N of a run opens at its start plus
  7 × (N−1) days; after the end every lesson is open. While a run of the
  course is in progress, a published lesson's week cannot be moved later, and
  a run's start cannot be changed once it has begun, so no edit can re-lock a
  lesson a learner could already open (docs/decisions/0093).
  Self-paced courses are unchanged.
- The per-lesson `access_level` has exactly ONE job: **who may open this
  lesson**: `anyone` (the free sample), `signed_in` (any account, which is
  free), or `entitled`. It is not a schedule (a cohort lesson's week is its
  own attribute) and not a general-purpose lock. `anyone` and `signed_in`
  lessons ignore the cohort schedule; it governs `entitled` lessons only
  (docs/decisions/0094).
- **Preview, precisely:** title, description and item count are visible for
  every lesson, including paid ones. Free-sample lessons are fully playable.
  A lesson marked "sign in to open" also shows its leading theory, up to the
  first exercise or self-check, to a visitor who is not signed in.
  Everything else opens on purchase. Partial play of a paid lesson is
  deliberately NOT built — it costs more and weakens the sample.
- **Author intent is frozen into data, not recomputed.** Which lessons are in
  the free sample is an explicit flag set at publish time, never derived live
  from lesson ordinals.
- **Entitlement is decided in one place** — a single SQL function that both
  RLS and the UI call. See `CLAUDE.md`, standing rules.

## Scoring and progress

- **Nothing demotivates the learner.** 8 of 10 correct is 80%, counted as
  progress — not a failed item. Every mistake shows the right answer, and
  its explanation when the author wrote one (owner, 2026-11-20,
  docs/decisions/0230: explanations are optional, no longer required to
  save or publish).
- **One attempt is sufficient.** Retakes are optional, never required. A
  learner may get an item wrong, see why, and move on. Nothing blocks progress
  on a wrong answer.
- **Display the best score, always.** Every attempt is stored; the best is
  what is shown. A retake can never lower a visible number. A learner who
  comes back sees their latest answers, checked, and "Retake lesson" starts
  the lesson again without deleting anything (owner, 2026-12-08,
  docs/decisions/0298).
- **Course progress is TWO numbers, never blended into one:** lessons
  completed out of total, and the average score across COMPLETED lessons only
  (a lesson is complete per docs/decisions/0143: every exercise answered, or
  opened when it has none).
  A single blended percentage punishes a learner for lessons they have not
  reached yet, which contradicts the principle above.
  - Candidate presentation, postponed to the catalogue-card work: a ring for
    completion with the average inside it. Recorded, not decided.
- **Completion** = every lesson complete (0143), not merely attempted. Not
  "every lesson passed" — there is no passing score.

## Performance boundary

**A visitor arriving on the English surface must not download Colloquiz.**
This is a hard requirement, not an optimisation to revisit — the audience
arrives from a phone, from a social video, on whatever connection they have,
and the first lesson has to start before they lose interest.

What it means concretely:

- The root layout stays minimal. Anything belonging to the signed-in Colloquiz
  shell — `AppSidebar`, `NotificationBell`, `DuelRealtime` and its realtime
  subscription, the duel action-needed badge — lives in the Colloquiz route
  group's layout, never above it. `DuelRealtime` is already scoped this way;
  do not lift it.
- Heavy Colloquiz dependencies must not appear in an English route's bundle:
  Recharts (Progress charts), KaTeX (quiz-question maths), and any Framer
  Motion the English surface doesn't itself use. KaTeX in particular is for
  Colloquiz quiz questions, not for English.
- The landing and the free lesson render WITHOUT an authenticated Supabase
  session, so an anonymous visitor pays for no auth round trip and no
  `@supabase/ssr` client JS on the critical path.
- **This is enforced as an acceptance criterion, with a number.** Every M2
  card that adds an English route states a cold-load JS byte budget for that
  route and shows the `npm run budget` output proving it — `next build`'s
  `First Load JS`/`size` columns were removed in Next 16 ("we found these to
  be inaccurate in server-driven architectures using React Server
  Components... both our Turbopack and Webpack implementations had issues" —
  Next 16 upgrade guide,
  `node_modules/next/dist/docs/01-app/02-guides/upgrading/version-16.md`).
  `npm run budget` measures the replacement directly (OPS-006): a cold,
  cache-disabled `next start` load through headless Chromium, summing
  compressed script bytes actually downloaded. A budget with no printed
  figure behind it is not evidence. Run it as `npm run budget:local`
  (OPS-042, docs/decisions/0245): it builds and serves against the seeded
  local stack, the only place the signed-in routes' fixtures exist, and it
  is the one way every route in the guard prints a figure. Plain
  `npm run budget` serves against `.env.local`'s hosted project, where those
  routes FAIL at once by design. Each run prints the Supabase URL it served;
  record it beside the figures.
- One Tailwind build serves both surfaces, so the stylesheet is shared and
  that is accepted — CSS is small next to JS. Do not split the build to chase
  it.

## Audience and language

- Learners at A2–B1–B2 who want to study English with minimal effort.
- Russian-speaking, and **mostly resident outside Russia**. Some are inside.
- **Russian is for course CONTENT — explanations, instructions, theory.** The
  interface chrome is not translated wholesale; only what the learner reads
  as part of a lesson. Do not build a full i18n layer on this basis alone.
  **Superseded for the English surface specifically (owner, 2026-09-24):**
  its whole learner-facing chrome — landing, catalogue, course page, player
  buttons, completion screen, signup offer — is Russian. This is one surface
  written in one language, not an i18n layer: a single strings module, no
  locale switching, no library. Colloquiz and authoring chrome stay English
  (0018 Decision 5). **Narrow exception (owner, 2026-09-28, SHELL landing
  redesign):** the landing page at `/` alone gets a working EN/RU toggle in
  its header — a visitor arriving from an English-language source can read
  the pitch before committing to Russian-only chrome. This is scoped to the
  landing page's own hero/header/catalogue-label strings
  (`app/(english)/landingCopy.ts`), kept deliberately separate from
  `lib/alliengll/copy.ts`. **Extended to the course pages (owner,
  2026-10-07, docs/decisions/0080):** `/` and `/courses/[courseSlug]` share
  one toggle and one saved choice (a cookie read server-side, so a reload
  or the next page is already in the chosen language). The course page's
  strings live beside it in `courseCopy.ts` (the footer that followed the
  choice there was removed, owner, 2026-12-02). **The learner home `/my` follows the same saved choice
  with no toggle of its own (owner, 2026-10-11, docs/decisions/0120).**
  So does the onboarding quiz at /start (owner, 2026-11-28, 0257).
  **The catalogue at `/courses` carries the same toggle (owner, 2026-12-01,
  docs/decisions/0277)**, as the course page does; its strings are in
  `app/(english)/courses/catalogueCopy.ts`.
  Every other route has no toggle and keeps a single language. **Lesson chrome is English (owner, 2026-10-07, docs/decisions/
  0080 Decision 5), reversing the 2026-09-24 rule above for the lesson
  page:** player buttons, the lesson band, the progress strip, the
  completion card, the signup offer and the paid-lesson notice are fixed
  English, whatever the saved choice, with no toggle. Authored lesson
  content (theory, explanations) is unaffected. The 404 and the error
  boundary stay Russian. Do not extend the toggle further without asking
  again. **Bundle exception
  (owner, 2026-10-07, docs/decisions/0079 "Budget"):** the English error
  boundary's four strings live in `lib/alliengll/errorCopy.ts`, not
  `lib/alliengll/copy.ts`. `error.tsx` is a Client Component that ships
  with every page, and importing copy.ts there shipped the whole strings
  object (~2.2 KB gzip) to `/`. It is still Russian, still one language,
  still not an i18n layer. Keep copy.ts out of any client component that
  renders on `/` or the course page.
- They arrive from an Instagram reel, via a single static bio link that
  points to `/`, or by tapping a link in an Alliengll Telegram channel post,
  which can point to a course or a lesson (owner, 2026-09-24). Both open
  inside an in-app browser. The path from that tap to a playable lesson must
  have no extra clicks. The entry points (the landing and course CTAs, and a
  self-paced course's first lesson) are always playable anonymously: every
  published self-paced course has at least one lesson open to anyone. The
  partner may mark later lessons "sign in to open"; a link straight to one
  shows its title, description and the start of the lesson and asks for
  sign-in, and returns the learner to that lesson (docs/decisions/0094). No
  interstitial and no "choose your level" gate anywhere. The one exception
  is the landing's "Start for free", which opens the onboarding quiz
  (owner, 2026-11-28, 0257); "All courses", the course cards and every link
  to a course or lesson stay one tap. A cohort course may
  have no open lesson: a visitor who is not enrolled gets the preview and
  `how_to_join_url` (0093).
- **Anonymous play is a launch requirement, not a later addition.** The first
  lesson is playable with no account; progress lives in localStorage until
  registration, then migrates. Registration is offered AFTER a completed
  lesson. The only thing that asks sooner is a lesson the partner has marked
  "sign in to open", and never an entry point. Consequence: free content cannot live behind
  enrollment-gated RLS — it needs a genuinely public read path.

## Authoring

- **The partner is not technical. PDF is her source format.** She cannot be
  expected to write JSON or Markdown in a defined shape, so a comfortable
  editing UI is not optional — without it the milestone bar ("the partner can
  publish a lesson without Gleb") is not met and Gleb becomes the bottleneck.
- **The database is canonical, never the PDF.** PDFs are an IMPORT format.
  The importer creates DRAFTS; a human publishes. Nothing reads content from a
  file at runtime.
- **Preview is must-have.** An author who cannot see the learner's view will
  publish broken lessons. This is why a player lands in M1 rather than M2 —
  see "Milestones".
- **One author today, but content carries an author id from day one.** It is
  one column and it is free now; retrofitting ownership later is not.
  **Superseded as a plan (owner, 2026-10-15, docs/decisions/0141):** other
  teachers will author on seats (M4). Until then the partner is the house
  author and every teacher feature is built for her first.

## Content ownership

- **The content is the partner's.** This is agreed, and it constrains the
  schema now rather than at export time: items stored in a shape that only
  this player can render are not exportable in any useful sense. Export means
  a readable document PLUS the raw data — decided in M1 when the storage shape
  is chosen, delivered in M4.
- **Anyone who has paid keeps access to what they bought, indefinitely**,
  regardless of what happens to the partnership. This is a promise to
  customers, not an internal arrangement, and it must survive any separation.
- Content derived from her material — LLM-drafted items she then edited — is
  hers on the same terms.

## Item types

Five primitives, one registry (`lib/items/`), one scoring contract:

| type | shape | notes |
|---|---|---|
| `selection` | one response | MCQ single, MCQ multi, True/False |
| `selection_grid` | N statements, one choice each | inline True/False |
| `ordering` | permutation of N elements | sequencing; drag is the affordance |
| `matching` | set of pairs | image matching is the same type, image renderer |
| `slots` | N gaps, each with accepted answers | cloze, word insertion; `input: 'typed' \| 'drag'` |

Drag-and-drop is an INPUT AFFORDANCE, not a type. Dragging a chip into a gap
and typing into it score identically.

Every item returns `{ earned, possible, subResults[] }`. Lesson score is
`Σearned / Σpossible`. The denominator is constant because English lessons are
fixed authored sequences — the same items in the same order for every learner.
(The retired Colloquiz course feature drew stage checks from a pool instead,
fixing the denominator in config rather than in the authored sequence — see
docs/decisions/0018 Decision 1.)

Video, images and audio are THEORY BLOCKS, not item types; they extend the
existing `TheoryBlock` union (audio: docs/decisions/0217, an MP3 or M4A in the
lesson-images bucket).

`free_text` is deferred. It cannot be auto-scored; it enters as a sixth type
implementing the same interface once LLM grading is built. If accommodating it
requires changing the interface, the abstraction was wrong.

**Voice tasks are not an item type (owner, 2026-10-07).** They are reviewed
by a person and never scored, so they don't touch `lib/items` or the
`{ earned, possible }` contract. They are a third block kind beside theory
and practice, outside the lesson score and outside "completion = every lesson
attempted". The `free_text` rule above is unaffected; it is about auto-scored
items. **Changed (owner, 2026-10-17, docs/decisions/0156):** a person no
longer has to review a take before the learner hears back. Every take a
signed-in learner sends gets an AI analysis at once, on every course. On a
cohort course the partner's written feedback continues alongside it. The
analysis is still never scored and still outside the lesson score and
completion. Built, M4.

**Writing tasks (owner, 2026-11-10, docs/decisions/0225; built, M4,
WRITE-001..005)** are a second task type beside voice: a prompt and a free
text answer, never scored, outside the lesson score and completion like a
voice task. The author ticks whether answers go to a teacher. If ticked, a
cohort enrolee's answer goes to the course's authors, and a student linked
to a teacher who edits the course or assigned the lesson sends it to that
teacher. That teacher writes feedback, and the answer locks once the
feedback is published. Everyone else practises, and the draft stays in the
browser. This reverses 0109 Decision 6. A writing task is not `free_text`,
which stays deferred. A later AI check on writing, by the learner's
subscription, is planned but not designed. No plan or tier exists yet;
0225 Decision 13 records where it attaches.

**Voice exercises (owner, 2026-11-29, docs/decisions/0261).** An author can
add a voice task of the kind "Exercise — one AI check" to any lesson of any
course. The learner records as many takes as they like, keeping them on the
device, then checks one. That take alone is uploaded and analysed, and SQL
allows one check per exercise (migration 114, applied to hosted 2026-11-29).
The check comes back if the analysis fails, is hidden or is dropped while
paused. An exercise is AI only: it never enters the review queue, and the
author sees it in Studio under Reviews › AI feedback. With the analysis off
it is practice only. Still not scored and still outside completion. The
analysis is also to read the course's level, so an A2 course is held to
fewer errors than a B2 one: the v2 instructions read it, live from
2026-11-29 after a real-key bench and the owner's sign-off.

Per-type scoring and normalisation decisions are settled in
`docs/decisions/0008`–`0015`. Read those before changing any scoring
behaviour.

## Visual work — when it happens

"Visuals" is three different things with three different right-times. Lumping
them is what makes the question hard.

1. **Token hygiene — deprioritised, not dropped (decided with the M1 card set,
   2026-09-21).** The Phase 1 M1 audit re-derived the hex-literal count from
   `rg` and got a different number than the one previously recorded here
   (see SHELL-003, which replaces any figure in this file or CLAUDE.md with
   the exact command that produced it), and found no citation anywhere for
   the "three known `.dark` bugs" claim. Un-cited claims do not get ranked
   first in a milestone. SHELL-003 holds the line at normal M1 priority — CI
   fails on a new hex literal under `app/` or `lib/` outside an explicit
   allow-list, so the debt stops growing without a big-bang migration of the
   existing literals. **Do NOT migrate the existing hex literals** as a
   batch — that is a big-bang commit with no user-visible payoff; the goal is
   to stop the debt growing, not to pay it off. SHELL-004 (spike, resolved
   2026-09-23, see `docs/decisions/0035-shell004-dark-token-spike.md`) traced
   the "three known `.dark` bugs" claim to commit `d15f774` ("Update
   handoff.md", 2026-09-21), where it was asserted for the first time with no
   supporting evidence — no earlier source exists in git history, issues, or
   docs. **The claim is struck; it never had a citation.** The same spike
   diffed every custom property in `:root` against `.dark` in
   `app/globals.css`: the only gap is `--font-size` and `--radius`, both
   non-colour layout tokens that do not vary by theme, so this is not a real
   `.dark` gap. No genuine token gap or bug was found.
2. **Item interaction design — inside M1, with the player.** How a matching
   item lays out, how a drag target behaves on a phone, what a wrong slot
   looks like. This is whether the item WORKS, not how it looks; an unusably
   cramped matching grid is broken, not ugly. Deferring it means building the
   player twice. The M1 player gets real interaction design and deliberately
   mediocre aesthetics.
3. **Brand and aesthetic polish — end of M2.** Typography, illustration, the
   look of the thing. Nothing about it gets cheaper by happening early.

**The landing page is the exception inside (3) and is built once, late in M2.**
It is the one page where visual quality IS the function — it exists solely to
convert a stranger arriving from a reel. A plain placeholder shipped early
would meet the first cohort of reel traffic, which is the traffic that matters
most. Do not build a placeholder landing page.

## Payments

- **Stripe does not support businesses in Serbia.** This is settled, not worth
  re-researching.
- **The rail is lava.top (owner, 2026-12-07, PAY-003, docs/decisions/0293).**
  Buyers pay on lava; the app opens a course only from a payment it has
  confirmed with lava; proceeds are withdrawn in USDT. Paddle, Polar and
  Patreon are out of scope, not parked: the earlier merchant-of-record route
  is withdrawn. Whether a Serbian resident can register, pass KYC and withdraw
  is OPS-056 Q1; a "no" reopens this.
- **lava is a payment agent, not a merchant of record** (assumption until
  OPS-056). The seller carries EU VAT and consumer-law duties (the 14-day
  withdrawal right, checkout consent), decided with an adviser before the
  first real sale (OPS-057).
- **EUR and USD only, no roubles for now.** lava can take RUB (Russian cards,
  SBP); that stays a future option for a later owner decision. Until then a
  learner who can pay only with a Russian-issued card cannot buy, which is the
  same Russia-resident gap as before, now closable rather than unsolvable. Do
  not add another rail to close it.
- Buyer-side crypto is out of scope (no lava page offers it; UNCONFIRMED until
  OPS-056 Q9).
- Ship free before paid. M2 precedes M3 so a launch does not depend on a
  payment provider approving a Serbian entity.

**Until in-app checkout ships: sales by hand through lava (owner, 2026-10-07,
provider changed 2026-12-07 in 0293).** A course's "How to join (link)" points
at its lava product page. Access is recorded by hand: a claim of an invite link
the partner sends writes one `run_enrolments` row (run, learner, tier); a
refund or chargeback sets that row's `revoked_at`. `course_entitlements`
(`source = 'grant'`) is kept for comps, test accounts and teacher grants, and
in-app checkout (PAY-004..007) will write it with `source = 'purchase'`; a grant
on a cohort course opens every lesson regardless of the schedule.

## Milestones

- **M0 — foundations & item engine.** Complete.
- **M1 — content & authoring.** Bar: the partner can publish a lesson without
  Gleb. **Includes a lesson player**, because preview is must-have and an
  author cannot publish what she cannot see. M2 therefore WRAPS a player
  rather than building one.
- **M2 — public surface.** Anonymous play, the reel-to-lesson path, the
  landing page, the performance budgets, minimal funnel analytics, and
  minimal course progress (the two numbers as text; the ring stays
  deferred). **Anonymous play is required for launch** — an earlier proposal
  to split M2 and ship first to known students without it was considered and
  rejected. Also first-touch acquisition per registered learner (ANON-009,
  pulled in 2026-10-07).
- **M3 — first paid cohort** (redefined 2026-10-07). Bar: the partner runs a
  four-week cohort with manually enrolled students, weekly voice tasks with
  her written feedback, and the before/after screen. It also carries the
  free-funnel changes from the same spec: Telegram sign-in, lessons that need
  a sign-in (the partner marks which lessons stay open; see "Open
  questions"), and learner stats. It also carries authors building courses
  in Studio (added 2026-10-11, docs/decisions/0125). In-app checkout moved
  out of M3; it is now lava.top, in M4 (PAY-003..007, OPS-056..058,
  docs/decisions/0293). **Grown
  (owner, 2026-10-15, docs/decisions/0141):** before the cohort dry run
  (OPS-020), the partner as the house teacher also gets choosing between
  voice takes, stored answers, the student link, groups, messages with
  "Ask the teacher" from a card, homework, and a calendar with an `.ics`
  feed. PROG-004 moves into M3 for homework's "done".
- **M4 — progression & polish**, including content export. **Grown (owner,
  2026-10-15, docs/decisions/0141):** other teachers: seats managed at
  `/studio/authors`, freeze on lapse, teacher-granted access, catalogue
  promotion, "By <name>", and the teacher terms decision that gates the
  first external teacher. The Telegram reminders (COH-010..013) move to
  the bottom of M4. **Grown again (owner, 2026-10-17,
  docs/decisions/0156):** AI voice feedback on every course
  (VOICE-009..016, AUTH-020, with the legal revision OPS-026 and the
  go-live OPS-027), and the "Alina Cher" redesign of the whole English
  learner surface (VIS-003, SHELL-025..030, PROG-007), ranked above the
  Telegram reminders.

## Deliberately out of scope for v1

- **Spaced repetition and mistake-based review.** Not a deferral for capacity
  reasons — it does not fit. A course is ~1 hour of work finished in a week;
  SRS only earns its keep in long-term comprehensive learning. Adding it would
  turn this into a language-learning app, which it is not. See "Product
  thesis".
- LLM grading of free writing. (Not to be confused with the automatic AI
  analysis of voice takes, which is planned: 0156. That analysis is
  feedback and is never scored. A teacher's written feedback on a
  writing task (0225) is not grading either; an AI check on writing is
  a later owner decision, 0225 Decision 13.)
- XP, leaderboards or achievements for English courses — English gets its own
  progression, separate from Colloquiz XP.
- Full interface translation.
- Partial play of paid lessons.
- Rouble payments. lava.top can take them (Russian cards, SBP); accepting
  them is a later owner decision, not a second rail (docs/decisions/0293).
- Account deletion redesign (the six-FK problem — see `docs/adr/0002`).

## Failure modes identified

- **Ordinal-derived free samples.** If "free" means "first N by position",
  reordering or inserting a lesson silently flips a lesson out of the sample
  and revokes access someone was mid-way through. Explicit flags do not have
  this problem; ordinals do.
- **UI and RLS deciding entitlement separately.** They will disagree, and the
  direction they disagree in is paid content served for free.
- **Per-sub-response explanations are an authoring burden, not a code one.** A
  10-row inline True/False needs 10 explanations. The partner must know this
  before she designs around the item type.
- **PDF treated as the source of truth.** Anything that reads content from a
  file at runtime instead of from the database re-introduces this.
- **Content stored in a shape only this player can render.** It makes the
  ownership agreement unhonourable at export time, and the cost lands in M1's
  schema choices, not in M4.
- **A check that passes on an empty result.** Particularly the anonymous read
  path and the entitlement function: a policy test against an empty table
  proves nothing.
- **No forcing function.** This project starts without hard commitments. The
  partner's audience is the nearest thing to a deadline; the board is the
  nearest thing to a plan.

## Open questions

- ~~Branding: for now the English platform is simply Colloquiz.~~
  **Answered (owner, 2026-10-14, docs/decisions/0137):** the English
  surface's name is **Alliengll**: its tab titles (`%s · Alliengll`),
  og:site_name and share cards. Colloquiz (`/app`) keeps its own name,
  same domain. The auth screens still read "Colloquiz" outside the English
  panel (0135); renaming them is a separate call. **Changed (owner,
  2026-10-17, docs/decisions/0156 Decision 11):** the English surface
  becomes **Alina Cher** ("английский с умом"), with a violet primary
  colour on that surface only (Decision 12). The name is live (SHELL-025,
  docs/decisions/0161); the violet is live (SHELL-026, docs/decisions/0163).
- ~~How Colloquiz is reached from the English surface — a toggle, a footer
  link, a nav entry — and whether a signed-in Colloquiz user lands on `/` or
  on their Colloquiz home.~~ **Answered (owner, 2026-09-24):** a footer link
  only. Main content and navigation belong entirely to the English surface,
  both to avoid distracting newcomers and to keep it lightweight. Signed-in
  users land on `/` after login, not on `/app`. **Except an author
  (2026-10-11, SHELL-021, docs/decisions/0109 Decision 4 + 0117):** a user
  who can edit at least one course and signs in with `next` absent or `/`
  lands on `/studio`. An explicit deeper `next` (a lesson, an invite) still
  wins, and a learner still lands on `/`. **Changed (owner, 2026-12-02,
  "slowly going away from Colloquiz legacy"):** the English footer is
  removed, so nothing on the English surface links to `/app` any more;
  Colloquiz is reached by its URL. The footer's Privacy link went with it:
  the privacy policy stays linked from the sign-up consent and `/my/settings`.
- The partner's role beyond content and promotion — revenue split, capital,
  whether this stays one codebase under one owner. Named as valid, not yet
  answered. Content ownership and purchaser access ARE settled; the commercial
  split is not.
- ~~Polar vs Paddle (M3 `type:decision`).~~ **Parked (owner, 2026-10-07):**
  the first paid course is paid outside the app; see Payments.
  **Closed (owner, 2026-12-07, docs/decisions/0293):** neither; the rail is
  lava.top.
- Pricing model: per-course purchase, bundle, or subscription. The
  partner's quiz draft (2026-11-28) proposes selling routes (course
  bundles); decided on PAY-002. How a learner pays is settled: lava.top,
  EUR and USD (0293).
- Supabase plan before the first paid cohort: the Free plan may pause a
  project after 7 days of low activity (docs/decisions/0076). Open.
- **Partner answers (2026-10-07).** Inputs for the M3 cards, not decisions
  yet:
  - **Runs:** the cohort course repeats as new runs (e.g. monthly) if the
    first one works out. The first run's start date is not set yet.
  - **Extended tier:** a calendar-like place in the app where the learner
    sees when the next call is, with a Google Meet link attached to it.
  - **Feedback on a voice task:** text she pastes in, shown under the
    recording; no file needed. She wants basic formatting, at least bold.
  - **Sign-in on free courses:** she marks which lessons are open without
    sign-in (default: the first). A link to any other lesson shows its title
    and the start of the lesson, then asks the learner to sign in, and after
    sign-in returns them to that same lesson, not to `/`. **Settled by the
    owner, 2026-10-08 (docs/decisions/0094):** no wall before a self-paced
    course's entry lesson; "the start of the lesson" is served by a SQL
    function under the access rule, for sign-in lessons only. Until Telegram
    sign-in (ANON-012) works in the in-app browsers, the partner should not
    mark lessons "sign in to open": every wall there costs an email round trip
    through another browser. Guidance, not an enforced rule.
  - **Reminders:** yes, through a Telegram bot ("week 2 is open", "your
    feedback is ready"); which events and the wording are still to be
    worked out. Whether this lands in M3 is open. **Settled (owner,
    2026-10-14 and 2026-10-15, docs/decisions/0140 and 0141):** the events
    are decided in 0140; the cards sit at the bottom of M4, not in M3.