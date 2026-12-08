# Colloquiz: the legacy quiz platform

Read this only when a task touches the quiz platform. It is not loaded into every
session.

## Status

The English courses are the product. Colloquiz, the quiz platform under `/app`, is
legacy and frozen (docs/decisions/0280). It will be removed under M6
(docs/decisions/0226, Stage 1: MIG-006..MIG-012) once MIG-004, the owner's go, is
decided.

**The freeze rule.** Until removal, quiz code and quiz tables get fixes only for
breakage or security: no features, no polish, no refactors. Nothing new on the
English surface, in Studio or in shared code may depend on quiz code, quiz tables or
quiz-only columns. A fix that needs a schema change or a new dependency is the
owner's call.

## What it is (orientation, not a classification)

MIG-004 classifies, on the day of the go, which code is quiz-only and which is
shared. The list below is where things live today. It is not that classification.

- Pages: `app/(colloquiz)/(main)/app/**` (dashboard, quiz, results, progress,
  my-quizzes, groups, duels, leaderboard, achievements, students, settings, admin).
  `/app/admin/courses` is a 308 to `/studio` and is English; it survives (0109
  Decision 3, 0226 Decision 1).
- Shared, not quiz-only: `app/(colloquiz)/(auth)/` (sign-in for both surfaces) and
  `app/(colloquiz)/(legal)/` (the legal pages). MIG-006 moves them out of the
  Colloquiz route group.
- Shell: `app/components/AppSidebar.tsx`, `Topbar.tsx`, `NotificationBell.tsx`,
  `DuelRealtime.tsx`, `SubjectGrid.tsx`.
- Route handlers under `app/api/`, including `quiz/`, `quiz-shares/`, `results/`,
  `duels/`, `groups/`, `assignments/`, `students/`, `author/`, `reports/`, and
  `admin/` except `admin/courses/`.
- `lib/`: `scoring.ts`, `shuffleOptions.ts`, `history.ts`, `historyFilters.ts`,
  `subjectStats.ts`, `difficultyFilter.ts`, `notificationPrefs.ts`, `generator/`
  (the AI question generator). `profileFields.ts` and `avatar.ts` serve
  `/app/settings` (name, city, picture).
- Content and tooling: the `questions` bank, `data/subjects.json`,
  `data/seed-exemplars.json`, `scripts/seed-questions*.ts`,
  `scripts/import-authored-questions.ts`, the `import-question-batch` skill.

## Rules that hold while the code exists

These moved here from CLAUDE.md's standing rules (0280 Decision 3).

- **The rating is never rendered.** `player_ratings` has RLS on with no policies and
  no grants; only the tier reaches the client.
- **Leaderboards use `display_name`, never `full_name`.** `full_name` is usually a
  real name; `display_name` is the public handle.
- **Two `react-hooks/refs` suppressions** (`QuizSession.tsx`, `DuelRealtime.tsx`)
  each carry a comment explaining why the ref is assigned during render. They are
  known debt, not oversights. Read the comment before "fixing" one.
- **The Colloquiz shell stays in the Colloquiz route group's layout** (`AppSidebar`,
  `NotificationBell`, `DuelRealtime` and its realtime subscription, the duel badge).
  Recharts and KaTeX stay out of English routes. CLAUDE.md keeps this rule too,
  because it protects the English surface's budget.
- **The Colloquiz admin tools stay at `/app/admin`** until Stage 1 removes them
  (0109 Decision 3, superseded by 0226 Decision 1 once Stage 1 runs).
- **Colloquiz chrome is English.** Its body font is Geist (Montserrat is the English
  surface's and Studio's, 0219).
- **Account deletion and the six FKs** (docs/adr/0002) are unchanged. Groups owned
  with other members still block deletion until MIG-011 drops groups.

## Its UI decisions

These entries are quiz-only. They were moved verbatim from docs/ui-decisions.md to
`docs/ui-decisions-colloquiz.md` (docs/decisions/0299), except the body-font entry,
which stays in the log. Read them before touching the matching surface:

- SubjectGrid (three entries: difficulty control, unavailable subjects, the card as
  the start action)
- NotificationBell
- Groups
- Leaderboard; Public name; Duels; Duel live UX
- AppSidebar ("Groups" added; "Course editing" section)
- Settings > Account; Settings > Notifications
- Progress > History tab; Subject Mastery split in two; Identity moved out of
  Progress
- Body font: Geist (now Colloquiz only)
