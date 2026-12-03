# Architecture

The product is the English mini-courses (the "Alina Cher" surface), with Studio for
authors and teachers and `/my` for learners. The first part of this file is a short
map of it; the why lives in `docs/handoff.md`, the decisions in `docs/decisions/`, the
folder map in `CLAUDE.md` ("Repo map") and the README's generated codemap.

The second part describes the legacy quiz platform, Colloquiz. It is frozen and will
be removed under M6 (docs/decisions/0280, 0226); see `docs/colloquiz-legacy.md`.

## Stack

| Layer      | Choice                                                                     |
|------------|----------------------------------------------------------------------------|
| Framework  | Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 5               |
| Styling    | Tailwind CSS v4 · shadcn/ui · lucide-react. Fonts: Montserrat (body, 0219), Unbounded and Caveat (display and accent, 0163) |
| Backend    | Supabase (Postgres + Auth + Row-Level Security + Storage) via `@supabase/ssr` |
| Lesson UI  | dnd-kit (drag inputs), Tiptap (Studio's rich-text fields, 0233)             |
| AI         | Anthropic SDK: course import (0203) and voice analysis (0156); AssemblyAI for speech-to-text (`lib/voice/analysis/assemblyai.ts`) |
| Validation | zod                                                                        |
| Hosting    | Vercel (`vercel.json` pins region `dub1`)                                   |

The quiz platform also uses framer-motion, Recharts and KaTeX. None of them may reach
an English route's bundle (CLAUDE.md standing rules).

The running app is the visual source of truth (the original `figma-export/` bundle was
retired 2026-09-20). New UI composes from components and classes already used, and
colours come from tokens in `app/globals.css`, never new hex literals.

## The English product

- **Routes.** `app/(english)/` owns `/`: the landing, `/courses`, course and lesson
  pages, `/my/**`, `/start`, `/dino`, `/invite`, `/join`, `/runs`, `/completed`, and
  the author's `/preview/lessons`. `app/(studio)/studio/` is Studio, author-only, with
  its own root layout. Sign-in and the legal pages sit in `app/(colloquiz)/(auth)` and
  `(legal)`, shared, until MIG-006 moves them.
- **Lessons.** A lesson is a stored JSON document (`lib/lessons/`) of theory blocks,
  practice items (`lib/items/`, five types, one scoring contract) and task blocks
  (voice, writing). Versions are never updated: `lessons.published_version_id` points
  at one, and an edit makes a new one (0018). Authors edit in Studio.
  The player is `app/components/lesson-player/`.
- **Access.** One SQL decision, `_lesson_access_at` and `course_lesson_states`
  (migration 058); TypeScript reads the state they return (`lib/publicLesson.ts`,
  `lib/coursePage.ts`) and never recomputes it. Anonymous play keeps progress in localStorage and uploads it
  after sign-in.
- **Voice and writing.** Recordings go to Storage; signed-in takes get an AI analysis
  (`lib/voice/analysis/`: AssemblyAI, then Claude), shown to the learner and kept in
  the notebook (`lib/notebook/`). Writing answers go to a teacher when routed
  (`lib/writing/`).
- **Studio.** Course and lesson editing, reviews, learners, homework, messages,
  calendar, seats, catalogue, topics, costs, course import (`lib/courseImport/`).
  A lapsed seat freezes Studio's writes: `_studio_can_write` is the one predicate, and
  a new write RPC must call it (0155).
- **Budgets.** Each English route has a cold-load JS budget (`scripts/budget.ts`,
  `npm run budget:local`).

---

# Legacy: the quiz platform (Colloquiz)

Frozen (docs/decisions/0280): breakage and security fixes only; removed under M6.
Moved out of the README on 2026-09-26 and not maintained since. Known drift:

- It lives under `/app` inside `app/(colloquiz)/(main)/` (decision 0005); the route
  paths below predate that.
- The migrations table stops at 013; `supabase/migrations/` goes to 118.
- `PLAN.md` no longer exists.

## Architecture overview

### Routing & auth
The `app/` directory uses two route groups:

- **`(auth)`** — `/login`, `/signup`, `/reset-password`. Public entry points.
- **`(main)`** — everything else (gated): home, advanced/custom quiz builders, quiz player,
  results, dashboard, achievements, my-quizzes, students, invite acceptance, and admin.

`proxy.ts` is this Next.js fork's middleware. It runs on every request, refreshes the
Supabase session, and redirects unauthenticated users to `/login` — preserving the intended
destination as `?next=` so invite links land correctly after sign-in. Authorization beyond
"is signed in" is **not** done here: admin- and author-only actions are enforced per route
handler and, ultimately, by Postgres Row-Level Security.

### Roles
Roles are two independent axes on `profiles`:

- **`role`** — `'user'` or `'admin'`. Only an admin (via the Supabase dashboard or the
  service-role key) can set it; a column-level `GRANT` prevents users from self-escalating.
  Admins moderate the shared question bank and reports.
- **`is_author`** — a self-serve boolean (the "become an author/tutor" card). Authors can
  create private questions and quizzes, invite students via a rotating link, assign quizzes,
  and review student results. Students are linked to a tutor by accepting an invite.

### Data layout
Two stores, each owning a different kind of state:

- **Static config (Git-tracked JSON):** `data/subjects.json` — the 19 subjects, their
  icons/colors, filterable tags, and display subtopics.
- **User and content data (Supabase):** `profiles`, `questions`, `quizzes`, `results`,
  `quiz_sessions`, `user_achievements`, `custom_quizzes`, `tutor_invites`, `tutor_students`,
  `assignments`, `question_reports`, `notifications`, `generation_batches`. RLS is enabled on
  every table.

`lib/questions.ts` is the data-access layer that bridges them: `getSubjects()` reads the JSON;
everything else hits Supabase (with `.range()` paging to survive PostgREST's 1000-row cap, and
a cached DB-side `get_subject_stats` RPC for the home grid).

### Quiz lifecycle
1. A learner picks a subject on the home page (**Quick Play**), tunes a filter in the
   **Deep Dive** wizard (`/advanced`), or composes a personal quiz (`/custom`).
2. `POST /api/quiz` resolves the filter, samples matching **approved + shared** questions,
   creates a quiz row, and returns its id.
3. The learner plays at `/quiz/[id]`. **Ordinary mode** reveals correctness + explanation
   after each answer; **Exam mode** stays silent until the end. Progress is persisted to a
   `quiz_sessions` row (one active session per user), so a quiz survives navigation and browser
   close and resumes at the exact spot — surfaced by `ActiveQuizBanner`.
4. Scores are computed by `lib/scoring.ts` and persisted via `POST /api/results`; the server
   re-derives correct answers rather than trusting the client.
5. The result awards XP, updates the streak, and unlocks achievements (idempotently). During or
   after a quiz, a learner can report a question (`POST /api/reports`).

### Question bank & review
Every question carries a `status` (`pending` / `approved` / `rejected`) and a `visibility`
(`shared` / `private`). Only **approved + shared** questions enter random-quiz sampling.

- **AI generation** (`lib/generator/`) — `generateBatch()` validates input, picks few-shot
  exemplars, calls the **generator** model (Sonnet) for a batch of questions, runs a **critic**
  model (Haiku) that attaches structured notes, and returns DB-ready rows with a content hash
  (exact-match dedup) at `status='pending'`. Driven today by the CLI at
  `scripts/seed-questions-ai.ts`; each run is logged in `generation_batches`.
- **Human review** — pending questions (AI-generated or externally authored) land in the admin
  review queue at `/admin/review`, where an admin approves or rejects them. The same page hosts
  the reported-questions moderation queue.

### Tutoring
An author generates a rotating invite link (`/api/invites`); a student accepts it at
`/invite/[token]`, creating a `tutor_students` link. The author assigns owned quizzes to linked
students (`assignments`), and can review each submission's answers at
`/students/review/[assignmentId]`. Key events (invite accepted, assignment created/completed,
question reviewed, achievement unlocked, report resolved) are written to `notifications` by
database triggers and surfaced by the `NotificationBell` center in the top bar.

## API routes

- **Quiz/results:** `POST /api/quiz`, `/api/quiz/session`, `/api/results`, `/api/reports`
- **Notifications:** `/api/notifications`
- **Author/tutor:** `/api/invites`, `/api/invites/accept`, `/api/assignments`(`/[id]`),
  `/api/students/[studentId]`, `/api/author/enroll`, `/api/author/quiz`(`/[id]`),
  `/api/author/questions/[id]/submit-to-pool`
- **Admin:** `/api/admin/quiz`, `/api/admin/questions/[id]`, `/api/admin/reports`

Every protected handler follows the same guard:

```ts
const supabase = await createClient();
const user = await authUserFrom(supabase); // lib/auth.ts
if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

// admin-only routes additionally:
const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
if (profile?.role !== "admin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
```

`authUserFrom()` verifies the JWT locally against the project's JWKS instead of
calling `supabase.auth.getUser()`, which would spend a network round trip on
every request. Use it anywhere on the server; in Server Components prefer the
`cache()`d `getUser()` in `lib/supabase/queries.ts`. Note the proxy deliberately
does **not** run in front of `/api` — handlers return their own 401.

## Data model

### Subjects (`data/subjects.json`)
Each entry conforms to the `Subject` interface in `types/index.ts`:

```ts
interface Subject {
  id: string;           // slug, e.g. "data_analysis"
  name: string;         // display + value written to questions.subject, e.g. "Data Analysis"
  icon: string;         // lucide-react icon name, e.g. "BarChart3"
  color: string;        // hex accent — the subject's identity hue, same in both themes
  tags: string[];       // canonical filterable tags for sampleQuestions()
  subtopics?: string[]; // Title-Case display labels for the Deep Dive wizard
}
```

There is deliberately no stored background. A `bg` field held a hand-picked
near-white tint per subject, written straight into an inline style, where it
could not respond to the theme. The chip surface is now derived from `color` at
render by `chipStyle()` in `lib/categoricalColor.ts`, which washes the hue into
the live `--card`. The same helper backs the duel tiers (`lib/glicko2.ts`) and
the achievement category/rarity ramps.

`tags` (lowercase, the filter axis, stored verbatim on each question's `tags[]`) and
`subtopics` (Title Case, the UI label set) are intentionally separate.

### Questions (Supabase)
Selected fields from the `Question` type; see `types/index.ts` and
`supabase/migrations/001` + `002` + `006` for the full shape and RLS.

| Field                 | Type                    | Notes                                              |
|-----------------------|-------------------------|----------------------------------------------------|
| `id`                  | text (PK)               | Slug or UUID                                       |
| `type`                | text                    | `multiple_choice` (others deferred)                |
| `subject`             | text                    | Matches a `Subject.id`                             |
| `tags`                | text[]                  | Lowercase topic tags                               |
| `difficulty`          | text                    | `easy` \| `medium` \| `hard`                       |
| `question` / `options`/ `correct_answer` / `explanation` | text / text[4] / text / text | 4 options; answer matches one verbatim |
| `source`              | text                    | `manual` \| `ai_generated`                         |
| `status`              | text                    | `pending` \| `approved` \| `rejected`              |
| `visibility`          | text                    | `shared` \| `private`                              |
| `content_hash`        | text (nullable)         | Exact-match dedup key                              |
| `critic_notes`        | jsonb (nullable)        | AI critic's structured feedback                    |
| `created_by` / `reviewed_by` | uuid (nullable)  | FK `profiles.id`                                   |

### Migrations
`supabase/migrations/` is the DDL truth. In order:

| #   | Adds                                                                          |
|-----|-------------------------------------------------------------------------------|
| 001 | Core schema: profiles, questions, quizzes, results, achievements, custom_quizzes + RLS + signup trigger |
| 002 | Question review pipeline: status/critic_notes/content_hash + `generation_batches` |
| 003 | `profiles.full_name` + `city`                                                 |
| 004 | Signup city capture                                                            |
| 005 | Subject rename (games → sports)                                                |
| 006 | Author role, tutor invites/links, assignments, question/quiz `visibility`, assigned-content RLS |
| 007 | Subject rename (sports history)                                                |
| 008 | `get_subject_stats` RPC (DB-side counts for the home grid)                     |
| 009 | `quiz_sessions` — resumable, one-active-per-user                               |
| 010 | `question_reports` + notifications stub + `resolve_question_reports` RPC       |
| 011 | `results.excluded_question_ids` (reported-and-skipped questions)               |
| 012 | Result → quiz cascade fix                                                      |
| 013 | Notification triggers (invite/assignment/achievement/review events)           |

## Conventions

### Design fidelity (`CLAUDE.md`)
> The running app is the visual source of truth. New UI composes from components and Tailwind
> classes already used elsewhere in the app; colours come from tokens (`app/globals.css`),
> never new hex literals. A deliberate visual change to an existing surface is recorded in
> `docs/ui-decisions.md` in the same commit. See `CLAUDE.md` for the full list of decisions.

### Next.js 16 caveats (`AGENTS.md`)
This is **not** the Next.js most people remember — APIs, conventions, and file structure differ
(the middleware file is `proxy.ts`, dynamic-route `params` are async, etc.). Consult
`node_modules/next/dist/docs/` before writing route handlers, server components, or middleware.

### Tagging
`Subject.tags` and `Question.tags` are lowercase; `Subject.subtopics` are Title Case. The Deep
Dive wizard shows `subtopics` and writes the selection into `QuizFilter.tags`. Automated tagging
(AI generator, authored import) derives the tag from the subtopic via `slugifyForTag`.

## Roadmap

### Built
19 subjects; Quick Play / Deep Dive / custom quiz builders; ordinary + exam modes; resumable
quiz sessions; results with grades, tag breakdowns, XP, streaks, and achievements; question
reporting; admin review + moderation queues; the AI generator (Sonnet + Haiku critic) with a
CLI and human-review pipeline; the author/tutor system (invites, assignments, student review);
and a trigger-driven notification center. Phase 1's original checklist is in `PLAN.md`.

### Not planned
The quiz platform is frozen (0280). The ideas once listed here (a generation job queue,
embedding dedup, critic auto-reject, dynamic exemplars) are dropped.
