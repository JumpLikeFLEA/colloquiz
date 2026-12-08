# CLAUDE.md

@AGENTS.md
@docs/handoff.md
@docs/ui-decisions-index.md

English mini-courses for a Russian-speaking A2–B1–B2 audience (the "Alina
Cher" surface), with the author's workspace (Studio) and the learner's area
(`/my`): Next.js 16 / React 19 / TypeScript / Tailwind v4 / Supabase, deployed
to Vercel on colloquiz.app. This is the product.

The repo still carries Colloquiz, the quiz platform it started as, under
`/app`. It is **legacy and frozen** (docs/decisions/0280): breakage and
security fixes only, and nothing new may depend on it. It is removed under M6
(docs/decisions/0226) once MIG-004 is decided. Its rules are in
`docs/colloquiz-legacy.md`; read that only when a task touches quiz code.

Read `docs/handoff.md` before any design decision: it holds the product's
purpose, the audience, the monetisation constraints and the failure modes this
project has already hit. `docs/ui-decisions.md` is the running record of
deliberate UI decisions. It is too large to load every session (~357 KB), so
only its one-line index, `docs/ui-decisions-index.md`, is imported. Before
changing how a surface looks or behaves, or "fixing" anything that looks
wrong, find the entries for the component, route or file you're touching in
the index and read each one in full in the log
(`rg -n "<words from the index line>" docs/ui-decisions.md`, then read from
that line).

## Working agreement

- Surface concerns before implementing. After posting a plan, STOP and wait
  for my answer, unless the task was invoked with `--no-approval` (see
  "Working on a board issue").
- One atomic, verifiable step at a time; one module per file.
- Explain the reasoning behind methodological choices, not just the code.
- Never auto-accept a guess. If a number or a behaviour surprises, re-derive
  it from the source instead of constructing an explanation.
- Counts in docs, commit messages and handoffs are copied from printed
  output, never typed.
- A causal claim cites the measurement that established it. "X happens
  because Y" — in a comment, decision doc, issue body or commit message —
  carries a pointer to the file, migration or run that established it. A
  claim with no such pointer is an assumption and gets written as one.
  Paraphrasing someone else's finding is how an assumption acquires a
  citation it never earned: point at the source instead of restating it.
- A check that passes on an empty result is a failure until proven otherwise.
  A green test over zero rows, a passing RLS check against an empty table, a
  filter that matched nothing — none of these are evidence.
- Scale verification to the stakes: bookkeeping gets a sanity check, not the
  full protocol. Anything touching entitlement, RLS, payments or account
  deletion gets the full protocol.
- A hypothesis is labelled as one and is never used as input to the next step
  until it's verified.
- UI work is measured at 360px in every state it adds (`npm run viewport360`,
  see the verify skill) before it is called verified; the printed
  `scrollWidth/innerWidth` goes in the card's evidence. "Not measured" is
  written down, never implied.
- `npm run check` must exit 0 before any commit. `npm test` must pass when
  anything under `lib/` changed. Both together are the pre-commit gate.

### Stop and ask before anything irreversible

- **Never push.** I review and push.
- **Hosted migrations and verify scripts: apply only through the gate below.**
  Migrations are written to `supabase/migrations/NNN_*.sql`. A session may apply
  one to the hosted database, and run its verify script there, without asking
  me, only when EVERY item of "The hosted-apply gate" holds. If any item fails
  or is unclear, hand it to me with the SQL to run, as before. The database is
  hosted and shared; the gate is what makes that safe.
- Deleting data, rewriting history, rotating keys, and anything at all
  against the live Supabase project or the Vercel production deployment —
  except the gated migration and verify-script runs above.

#### The hosted-apply gate (owner, 2026-10-16)

All of these, in this order, each with its printed output as evidence:

1. **Local first, thoroughly.** The migration is applied to the local stack
   (`docker exec -i supabase_db_colloquiz psql -U postgres -d postgres
   -v ON_ERROR_STOP=1 < supabase/migrations/NNN_*.sql`, or `db reset`), and
   re-applied once to show it is safe to re-apply. Its verify script
   (`supabase/verify/NNN_*.sql`, the card's full protocol, positive control
   beside every denial) prints its PASS line. Every earlier verify script for a
   function the migration re-emits or a table it touches is re-run and prints
   PASS. `npm run check && npm test` exit 0. "All passes are green" means all
   of these, not most.
2. **Print rule re-checked** (the M3 section header in `scripts/board/
   backlog.mjs`): latest migration and latest `delete_my_account` body, right
   before applying.
3. **Hosted probed read-only first**, with `npx supabase@2.120.0 db query
   --linked "<select>" -o json`: every object the migration REQUIRES exists,
   and the objects it creates do not exist yet (or the card says why they do).
   The number on the "Latest applied" line is re-derived this way, never
   carried forward.
4. **Not destructive.** No `DROP TABLE`/`DROP COLUMN`, `TRUNCATE`, or `DELETE`/
   `UPDATE` of existing rows, no change that makes existing rows invalid, no
   key or role rotation. Any of those still needs my word, per file.
5. **One file at a time, in number order, by `db query --linked -f
   supabase/migrations/NNN_*.sql`**, then record it with `npx
   supabase@2.120.0 migration repair --status applied NNN --linked` so the
   hosted history stays in step. The history was brought level on 2026-10-16
   (owner's instruction: 039 through 080 marked applied; `migration list
   --linked` then matched 80 of 80). Do NOT use `supabase db push`: it applies
   every pending file in one go and records them, and this repo applies one
   gated file at a time. Never `repair` a version that was not applied, and
   never `--status reverted`, without asking.
6. **After applying, probe again** (the objects now exist, the re-emitted
   function bodies are the new ones) and run the verify script on hosted with
   the same command (`db query --linked -f supabase/verify/NNN_*.sql`). It
   seeds inside a transaction and ends in `ROLLBACK`; confirm afterwards with a
   read-only count that no seeded row remains. Post the hosted before/after
   probes and the PASS line in the card's evidence comment (the #150
   precedent).
7. **Stop on any surprise.** A migration or verify script that errors, prints
   FAIL, or leaves a row behind on hosted is not retried and not patched on
   the spot: report it with the exact output and stop. The fix is a new
   migration, written and gated like any other.

The Supabase CLI is run as `npx supabase@2.120.0` (nothing to install); it is
linked to the hosted project and authenticated by `SUPABASE_ACCESS_TOKEN` in
`.env.local`. The local stack's keys are the public demo keys; the hosted keys
are never printed, committed or pasted into a comment.

### Standing rules this repo has paid for

Each of these was learned the hard way. Breaking one is a regression, not a
refactor.

- **Column GRANTs.** Migration 006 revoked blanket UPDATE on `profiles` in
  favour of a column ALLOW-LIST. Every new `profiles` column the app writes
  from a user session needs its own GRANT, or the write fails with
  "permission denied for table profiles" — a grant error, checked BEFORE RLS,
  not a policy failure. Columns written only by a SECURITY DEFINER RPC get no
  GRANT (see 036, 037). A user session can neither INSERT nor DELETE a
  `profiles` row (119, OPS-052): with both granted, a user deleted their own
  row and inserted it back as `role = 'admin'`. Rows are made by
  `handle_new_user()` and anonymised by `delete_my_account()`, both SECURITY
  DEFINER; never grant INSERT or DELETE on `profiles` back to `anon` or
  `authenticated`. `supabase/verify/119_profiles_no_reinsert.sql` is the
  regression check.
- **Start a server or a test run only through its npm script, one at a time.**
  `npm run dev`, `npm test`, `budget`, `budget:local` and `e2e` run under
  `scripts/memGuard.mjs`; `npx next dev` and `npx vitest run` do not. On the owner's
  laptop a cold route compile needs up to 2.3 GB of commit and a full test run 1.6 GB
  (4 workers), with 2-3.5 GB free while Docker ran on a 1.4 GB page file (25.6 GB
  free after the owner set it to 16-32 GB on 2026-12-04); at 0 every new node process dies
  at startup and the machine stops responding, and a dead dev server's PostCSS workers
  outlive it (49 held 2.2 GB once), which the guard now sweeps (docs/decisions/0285). A guard refusal
  (exit 3) or stop (exit 4) is reported to the owner, not bypassed with
  `MEMGUARD_OFF=1` or a lowered limit unless the owner says so.
- **The quiz platform is frozen** (docs/decisions/0280). Quiz code and quiz
  tables get breakage and security fixes only. Nothing new on the English
  surface, in Studio or in shared code may import quiz code or read or write
  quiz tables or quiz-only columns, so M6 can delete them without touching the
  product. Its own rules (the rating, leaderboard names, its lint
  suppressions, its admin tools) are in `docs/colloquiz-legacy.md`.
- **The root layout carries nothing surface-specific.** A visitor landing on
  the English surface must not download the Colloquiz shell: `AppSidebar`,
  `NotificationBell`, `DuelRealtime` and its realtime subscription all belong
  to the Colloquiz route group's layout, never above it. Recharts and KaTeX
  must not appear in an English route's bundle. This is a hard requirement
  with a First Load JS budget attached — see `docs/handoff.md`.
- **Entitlement is decided in one place.** Whether a lesson is free or paid is
  resolved by a single SQL function that both RLS and the UI call. If the UI
  decides independently, the two will disagree, and the direction they
  disagree in is "paid content served for free". Never gate paid content on a
  client-side check alone.
- **The running app is the visual source of truth.** `/figma-export` was it
  until 2026-09-20 and has been deleted; the port is finished and the app has
  moved past it. There is no external reference to diff against, so the
  constraint is now internal consistency:
  - New UI composes from components already in `app/components/` and from
    classes already used elsewhere in the app (on the English surface, the
    paper look: `surfaceClasses.ts`, `PAPER_*` classes; in Studio,
    `studioClasses.ts`). The English surface never had a design source; this
    rule is its design system.
  - Colours come from tokens (`--brand`, `--brand-subtle`, `--primary`,
    `--card`, the destructive-* set), never new hex literals. A new colour
    is a token decision, not a class. The existing backlog (re-derived
    2026-12-03; 78 across 34 on 2026-09-23, SHELL-003) is 84 hex-literal
    occurrences across 37 distinct values in `app/` and `lib/`, outside
    `app/globals.css` (the token definitions) and the vendored, unlinted
    `app/components/ui/**`, `figma/**` and `react-bits/**` —
    `rg -o --no-filename "#[0-9a-fA-F]{3,8}\b" app lib -g '!app/globals.css' -g '!app/components/ui/**' -g '!app/components/figma/**' -g '!app/components/react-bits/**' | wc -l`
    (unique values: pipe through `| tr 'A-F' 'a-f' | sort -u | wc -l`). It is
    not being migrated (see `docs/handoff.md`, "Visual work" §1); it is
    frozen by `scripts/check-hex-literals.mjs`, run as part of `npm run
    check`, which fails if any file's count grows past its recorded baseline
    in `scripts/hex-literal-baseline.json` or a new file gains one. The
    earlier "644 hardcoded Tailwind palette classes with no `dark:` variants"
    figure could not be reproduced (a same-scope `rg` for literal palette
    utility classes — `bg-red-500` and siblings — finds 3, and nothing in the
    codebase distinguishes "has a `dark:` pairing" from "doesn't") and is
    dropped for lack of a citation rather than replaced with a guess.
  - `app/globals.css` is the single source of truth for tokens, and every new
    token is defined in `:root` AND in `.dark`.
  - A deliberate visual change to an existing surface is still recorded in
    `docs/ui-decisions.md` in the same commit, with the index regenerated
    (`node scripts/ui-decisions-index.mjs`; `npm run check` fails while it is
    stale). An unrecorded one will be "fixed" by a future session.
    Redesigning a surface is fine; doing it by accident is what the log
    prevents.
- **`app/components/figma/**` is NOT the deleted reference folder.** It is
  vendored runtime code imported by app components, kept unlinted for the same
  reason `ui/**` is. The name is a leftover; the code is live. Do not delete
  it as part of any Figma cleanup.
- **The Studio Guide stays true.** A change to a Studio flow (a button's label, a step, a
  page it lives on) updates its article in `lib/studioGuide/articles.ts` in the same commit
  (docs/decisions/0206 Decision 11). `lib/studioGuide/articles.test.ts` fails if an article's
  "Go there" path stops matching a real `app/(studio)` route or a checklist step loses its article.
- **`.design-sync/tw-input.css` is generated** by `build-pkg.mjs` from
  `app/globals.css`. globals.css is the single source of truth; treat
  tw-input.css as read-only.

## Repo map

- `app/` — Next.js app router.
  - `app/(english)/` — the product: the English mini-courses surface. It owns
    `/`: the landing, `/courses` (catalogue), course and lesson pages, `/my/**`
    (learner home, notebook, messages, settings), `/start` (onboarding quiz),
    `/dino`, `/invite`, `/join`, `/runs`, `/completed`. Its layout carries
    nothing from the Colloquiz shell — see the performance boundary in
    `docs/handoff.md`, which is enforced with a First Load JS budget per route.
    The author's lesson preview lives here too, editor-only, at
    `/preview/lessons/[lessonId]?version=` (docs/decisions/0276): the learner's
    page drawn for one stored version, nothing saved.
  - `app/(studio)/` — the author's workspace at `/studio` (docs/decisions/
    0109): course editing (moved from `/app/admin/courses`), the review
    queue, learners, the inbox. Its own root layout, author-only
    (`can_edit_course`), English chrome; nothing from it reaches an English
    route. The shell, course editing (SHELL-020, docs/decisions/0113), the
    review queue at `/studio/reviews` (VOICE-006, 0114), the learners
    page at `/studio/learners` (AUTH-011, 0116), the learner page at
    `/studio/learners/[userId]` (AUTH-013, 0119), the inbox at `/studio`
    (AUTH-012, 0118) and "New course" for any editor (AUTH-015, 0126;
    `create_course`, 067, owner-applied 2026-10-11) are built, and so are
    author seats at `/studio/authors` (TCH-007, 0154; `create_course` now needs
    an active seat or admin, migration 082, owner-applied 2026-10-16). A lapsed
    seat freezes every Studio write (TCH-008, docs/decisions/0155, migration 083:
    `_studio_can_write` is the one predicate; a new write RPC must call it; owner-applied
    2026-10-17).
  - `app/(colloquiz)/` — the route group holding two shared pieces and the
    legacy quiz platform:
    - `(auth)/` — sign-in for the English surface and the quiz platform: AuthScreen (with its English
      paper look, 0222), reset-password.
    - `(legal)/` — /terms, /privacy, /subprocessors. Rendered at build time
      from `docs/release/legal/*.md` through `lib/legalDoc.tsx`, a deliberately
      small Markdown-SUBSET renderer that must not become a general engine.
    - `(main)/app/**` — the quiz platform under `/app`. Legacy and frozen; see
      `docs/colloquiz-legacy.md`.
  - `app/api/` — route handlers: English ones (`account/`, `voice/`,
    `writing/`, `notebook/`, `messages/`, `telegram/`, `studio/`, `cron/`,
    `admin/courses/` and others) beside the quiz platform's
    (`docs/colloquiz-legacy.md` lists them).
  - `app/components/` — shared components. `ui/**` (vendored shadcn/Radix) and
    `figma/**` (vendored runtime helpers, incl. `ImageWithFallback`) are
    UNLINTED on purpose; they are upstream code, re-vendored on each add.
    `figma/**` is live code despite the name — see the standing rules.
- `lib/` — pure modules, one per file, unit-testable without a database, tests
  beside them. Shared: `accountExport.ts`, `accountDelete.ts`, `site.ts`,
  `legalDoc.tsx`, `supabase/` (incl. `admin.ts`, the service-role client —
  server-only, bypasses RLS, never reaches the browser). The quiz platform's
  modules are listed in `docs/colloquiz-legacy.md`.
  - `lib/items/` — the item-type registry: one module per type (`selection`,
    `selectionGrid`, `ordering`, `matching`, `slots`), each exporting `parse`,
    `score` and its renderer contract. Scores `{ earned, possible,
    subResults[] }`, not a boolean.
  - `lib/lessonPlayer/`, `lib/lessons/`, `lib/voice/`, `lib/writing/`,
    `lib/notebook/`, `lib/homework/`, `lib/messages/`, `lib/onboarding/`,
    `lib/alliengll/` (English-surface copy), `lib/studio*` — one folder per
    feature.
  - Entitlement has no TypeScript mirror. The decision is SQL:
    `_lesson_access_at` and `course_lesson_states` (latest definitions in
    migration 058). TypeScript reads the state those return
    (`lib/publicLesson.ts`, `lib/coursePage.ts`) and never recomputes it.
  - `lib/courseImport/` — the course import pipeline (CNT-018, docs/decisions/
    0203): a granted author's PDF, DOCX, Markdown or text file becomes a draft
    course. `pipeline.ts` is the step machine over injected deps (store, files,
    model), tested without a network; `server.ts` wires the real ones;
    `claude.ts` is the streaming Anthropic client (Files API, refusal fallback).
    The row in `course_imports` (migration 103) is the state, and
    `app/api/cron/course-import-sweep` fails rows stuck over 24 h and removes
    leftover objects and Anthropic files. Prompts: `prompts/course-import/`.
    Mode `COURSE_IMPORT_MODE` is `off` unless set to `on`. Studio pages:
    `/studio/imports`, `/new`, `/[id]` (CNT-019, docs/decisions/0204); `access.ts` asks
    `can_import_course()`, `qaView.ts` reads the stored report.
  - `lib/coursePhrases/` — a course's 4–5 signature phrases for the landing's talking dino
    and `/dino` (docs/decisions/0277, 0279): the course-file schema (`phrases.ts`), the
    daily rotation (`pool.ts`), and the course-as-text walker (`sourceText.ts`). Written by
    the course import only (`replace_course_phrases`, 118, service role); Studio shows them
    read-only.
- `supabase/migrations/NNN_*.sql` — schema. Numbered, applied in order, by me
  or by a session that passed "The hosted-apply gate". Latest applied: 124
  (`npx supabase@2.120.0 migration list --linked`, 2026-12-08, before 123
  went in through the gate: local and remote matched for every version from
  001 to 122, and 123 and 124 were pending; each was applied in order and
  recorded with `migration repair --status applied`, and the list then showed
  122, 123, 124 on both sides; PROG-025, docs/decisions/0300. 124 is an UPDATE
  of existing rows, applied on the owner's word). This line had read 055
  while 056 through 118 went in. Re-derive by probing
  (`migration list --linked`, or `db query --linked`, the gate's item 3) or
  ask, never carry this number forward by assumption.
- `scripts/`
  - `scripts/board/` — `backlog.mjs` (board data, incl. `rankOf()`),
    `bootstrap-board.mjs` (backlog → GitHub issues/board), `board-move.mjs`,
    `board-status.mjs`, `next-card.mjs` (an In-progress card in the active
    milestone, else the highest-ranked unblocked Ready card; prints the
    picked card's latest `SESSION HANDOFF` comment if it has one; see
    "Working on a board issue" and "Session handoff"). Node ESM over the `gh`
    CLI — deliberately not Python, so the repo keeps one toolchain.
  - `scripts/session/context-guard.mjs` — `PreToolUse` hook registered in
    `.claude/settings.json`; injects the `CONTEXT SOFT LIMIT` message and
    denies non-essential tool calls past `CONTEXT HARD LIMIT` (see "Session
    handoff").
  - `scripts/import-lesson.ts` — imports an authored `authored/courses/
    <slug>.json` course file into draft `lesson_versions` rows (CNT-004);
    never publishes. Supersedes the retired `scripts/import-course.ts`
    (removed, 0018 Decision 1) — the Colloquiz course schema it imported into
    no longer exists.
  - `scripts/course-text.ts` — read-only: a course's lessons as plain text (published
    version, else latest), or `--list` of courses with their phrase counts. The session reads
    it to write a course's signature phrases (docs/decisions/0279).
  - `.claude/skills/import-course/` — the course import procedure as a project skill:
    source → course file (with `phrases`) → validate → local import → hosted only on my
    word → report, plus the phrases-only backfill (`import-lesson.ts --phrases-only`).
  - `scripts/validate-course-file.ts` — offline shape check (CourseFileSchema
    + `parseLessonDocument` per lesson, no network, no env var) for a course
    file before it reaches `import-lesson.ts`. CNT-005's scripted LLM
    drafting step was dropped (docs/decisions/0028) in favour of drafting in
    a chat session from `prompts/draft-lesson.md`; this script is what
    replaced its validation half.
- `docs/`
  - `handoff.md` — purpose, audience, scope, principles, failure modes.
  - `ui-decisions.md` — the running log of deliberate UI decisions (until
    2026-09-20, of deviations from the deleted `/figma-export`). Reference
    material, not agreement; that is why it lives here and not in this file.
  - `ui-decisions-index.md` — generated, one line per entry of the log; the
    part CLAUDE.md imports. Never edited by hand.
  - `ui-decisions-colloquiz.md` — the quiz platform's UI decisions, moved out
    of the log (docs/decisions/0299). Not loaded; read per
    `docs/colloquiz-legacy.md`.
  - `colloquiz-legacy.md` — the frozen quiz platform: what it is, the freeze
    rule, the rules that hold until M6 removes it (docs/decisions/0280).
  - `adr/NNNN-<slug>.md` — architecture decisions (0002 is account erasure).
  - `decisions/NNNN-<slug>.md` — every decision made while working an issue,
    not only `type:decision` issues (see "Working on a board issue" step 5).
  - `release/legal/*.md` — reviewed legal copy; the single source of truth
    for the legal pages.
- Root: `proxy.ts` (route gating, `publicRoutes` — the English landing and
  free lessons join this list),
  `next.config.ts` (headers, report-only CSP, remote image host),
  `eslint.config.mjs` (flat config).

Exact commands:

```
npm run check                      # tsc --noEmit && eslint . && the hex-literal and terms-version guards
                                    # — the static gate
npm run lint / npm run lint:fix
npm test                           # vitest, scoped to pure lib/ modules (4 workers, memory-guarded)
npm run dev                        # next dev --webpack, memory-guarded, like test, budget, budget:local and e2e (0285)
npm run dev:turbopack              # the Turbopack dev server: starts ~80 PostCSS workers on this laptop (0285)
npm run viewport360 -- --base=<origin> [--as=email:password] --expect="<text>" /path   # 360px overflow check
npm run budget                     # cold-load JS byte budget per route (OPS-006), --url=<origin> to
                                    # point at an already-running server; kept out of `check` (slow)
npm run budget:local               # the same, built and served against the seeded local stack: the one way
                                    # every route (incl. the signed-in ones) prints a figure (OPS-042, 0245)
npm run e2e [-- --url=<origin>] [playwright args]   # phone engines: WebKit (iPhone 13) and Chromium (Pixel 7)
                                    # at 360px with touch, built and served against the seeded local stack
                                    # (OPS-045, 0247; browsers: `npx playwright install webkit chromium`)
npm run seed:local                 # seed the local stack's fixtures; refuses on .env.local's hosted URL,
                                    # so pass the local URL and key (see the verify skill)

node scripts/board/next-card.mjs
node scripts/board/board-move.mjs <KEY> "In progress"
node scripts/board/board-status.mjs
node scripts/board/bootstrap-board.mjs   # writes issues; ASK FIRST

gh issue view <n> --comments
```

`next lint` DOES NOT EXIST — Next.js 16 removed it along with the `eslint` key
in `next.config`. Do not add a `"lint": "next lint"` script.

## Working on a board issue

Issue bodies are specs. `docs/decisions/` holds settled decisions. Board
scripts live in `scripts/board/`.

Columns: Ready → In progress → Verify → Done is the workflow. **Hold** is
the owner's parking column, outside that flow: a card is moved there by
hand (or `board-move.mjs <KEY> Hold`), and a session never moves one in or
out on its own. `next-card.mjs` never picks a Hold card, a Hold card never
keeps its milestone active, and Hold cards don't count toward the "5 or
more cards in Verify" stop (docs/decisions/0090).

Milestones: **M0** item engine · **M1** content & authoring · **M2** public
surface · **M3** first paid cohort · **M4** progression & polish · **M5**
technical debt & test runs · **M6** separation from Colloquiz.
Issue keys are epic-prefixed: `ITEM-`, `CNT-`, `AUTH-`, `PLAY-`, `SHELL-`,
`ANON-`, `PAY-`, `PROG-`, `OPS-`, `INFRA-`, `VIS-`, `COH-`, `VOICE-`, `TCH-`,
`WRITE-`, `MIG-`, `ONB-`.

Three invocations:

- `work on <KEY>` — checkpointed. Post the plan, then stop and wait.
- `work on <KEY> --no-approval` — autonomous. Post the plan and keep going
  without waiting. Only the plan checkpoint is lifted; every stop listed
  below still holds.
- `work on next [--no-approval]` — run `node scripts/board/next-card.mjs` and
  work its pick the same way. If next-card reports the pick as
  `type:decision`, or reports the active milestone complete, or finds no
  unblocked Ready card, say so and return to chat instead of picking
  something else yourself.

Steps:

1. `gh issue view <n>`: read goal, acceptance and depends-on, plus every
   decision file it references. If a dependency is still open, run a
   satisfaction audit instead of assuming it blocks: for each of the
   dependency's acceptance lines, find the evidence (issue comments, commits,
   `docs/decisions/`) and mark it satisfied / partial / open, then say which
   of those lines this card actually consumes. Stop with a recommendation —
   close the dependency as satisfied, relax it and split the remainder into
   its own card, or it genuinely blocks — and return to chat rather than
   deciding it yourself, even under `--no-approval`.
2. `node scripts/board/board-move.mjs <KEY> "In progress"`.
3. Post a plan: steps, files touched, concerns, and anything the issue leaves
   undecided. Default: STOP and wait. Under `--no-approval`: proceed, and
   resolve the plan's open items yourself, recording each per step 5.
4. Implement one step at a time and show how each step was verified. A step
   touching `lib/` is verified by a test, not by inspection.
5. Any decision made during the work goes into
   `docs/decisions/NNNN-<slug>.md` (context, options, decision, what would
   make us revisit it), never only into the conversation. For
   `type:decision` issues, lay out the options with evidence; I make the call.
6. When every acceptance item has evidence: tick the boxes in the issue body,
   run `npm run check && npm test`, commit on master (linear history) with
   `Closes #<n>` in the final commit message, and move the card to Verify.
   Comment the evidence using this fixed template, in this order, every field
   present even when empty (write "None"):

   ```
   Evidence per acceptance line:
   - <acceptance line> -- <evidence>
   Decided unattended:
   - <decision> (or "None")
   Stops nearly hit:
   - <which working-agreement/--no-approval stop, and why it didn't fire> (or "None")
   Surprises:
   - <anything that didn't match the plan> (or "None")
   Proposed new cards:
   - <title + one-line acceptance> (or "None")
   ```

   **Never push.** I review and push; the push closes the issue and the board
   moves it to Done.

   Never edit acceptance-line text in an issue body — tick the box, put
   evidence in the comment. The body must stay reconcilable with
   backlog.mjs.
7. If new work turns up, propose a new issue (title + acceptance) instead of
   doing it inside this one.

`--no-approval` does not lift these:

- Never push.
- Apply a migration or run a verify script on hosted only through "The
  hosted-apply gate"; the flag does not relax any item of it.
- Anything else irreversible: other writes to the hosted database, deleting
  data, rewriting history.
- `type:decision` issues — present options and stop; the flag is a no-op here.
- A choice that changes the shape of the deliverable: a schema change, a new
  npm dependency, a new item type, a change to the entitlement rule, or
  anything contradicting `docs/handoff.md`. Stop and ask.
- A visual change to an existing surface that has no recorded decision, or any
  new colour that isn't an existing token.
- Scope growth. Propose the new issue, don't absorb it.

Under `--no-approval`, finish with a summary of what you decided unattended
and which of the above you nearly hit, so the review has something to check.

## Return to chat when

- The card is `type:decision`.
- The active milestone is complete (every card in Verify, Done or Hold).
- The active milestone has no pickable cards left.
- Any `--no-approval` stop listed above fires.
- A dependency satisfaction audit (step 1) recommends anything other than
  "genuinely blocks".
- 5 or more cards in Verify. Cards in Hold don't count.
- A migration is ready to apply and "The hosted-apply gate" cannot be passed
  (an item fails, the migration is destructive, or hosted shows a state the
  card did not expect): stop with the evidence, don't apply.

## Interrupting the active session

'''Stop the loop. Run the session handoff now:
- If the current step is complete and verified, commit it.
- If not, revert it (git restore / stash) and record that in the handoff,
  don't finish it.
- If a command was interrupted mid-run, say which one and check what it left
  behind (partial files, a half-written migration, an import run that wrote
  draft rows).
- Post the SESSION HANDOFF comment (or print it if no card is In progress),
  print `git status` (must be clean) and `git log -5 --oneline`, then stop.'''

## Session handoff

Triggered by the `CONTEXT SOFT LIMIT` message injected by
`scripts/session/context-guard.mjs` (a `PreToolUse` hook; see that module and
`.claude/settings.json`), or by me directly.

Not a stop-mid-step mechanism: never abandon the current atomic step because
of a handoff trigger. Finish it, run its verification, and commit — the
working tree must be clean when the handoff posts its comment. If the step
genuinely can't be finished (verification fails, a decision is needed), revert
it and record that it was reverted, rather than committing a half-done step or
leaving it uncommitted.

At the **hard** limit specifically, this is not a choice: `context-guard.mjs`
denies `Edit`/`Write` there (see its allowlist), so finishing the step is no
longer possible regardless of intent. Revert it — `git restore` for tracked
edits, `git stash` if it's worth keeping for the next session to reapply —
never leave it half-done. `git status`/`diff`/`log`/`add`/`commit`/`restore`/
`stash` and `gh issue view`/`comment` stay available specifically so this
revert-and-record path and the handoff comment itself can still run.

Then post one comment on the In-progress issue, this exact template:

```
SESSION HANDOFF <UTC timestamp>
- Card / plan step done / next step
- Commits this session
- Open hypotheses (labelled, unverified)
- Migrations written but not applied (and any applied to hosted, with the gate's evidence)
- Stops nearly hit
- Context at handoff: <pct>% / <tokens>
- Resume command: work on next [--no-approval]
```

Then print `SESSION HANDOFF: <issue url>` and stop.

If no card is In progress (an ad-hoc session, not `work on <KEY>` / `work on
next`) there is no issue to comment on. Print the full template above to the
terminal instead of posting it, then stop.

A handoff is not a "Return to chat when" trigger — nothing is added there for
it. It isn't a request for review; I just start a new session, which picks it
up via `work on next` (`next-card.mjs` prints an In-progress card's latest
`SESSION HANDOFF` comment alongside the pick — see "Repo map").

## Planning brief

When asked for a planning brief ("planning brief since <date>"), produce one
markdown message for a chat planning session. No preamble.

1. Board: output of `node scripts/board/board-status.mjs`, verbatim.
2. Closed since <date> (from `git log --since`): per issue, the key, a
   one-line outcome, and anything that surprised us.
3. Autonomy log: per issue closed since <date>, the "Decided unattended" and
   "Stops nearly hit" lines from its step-6 template comment
   (`gh issue view <n> --comments`) — read verbatim from the comment, never
   reconstructed from the diff or git log. Skip an issue whose closing
   comment predates the template and say so once, rather than guessing.
4. Decisions: per new file in `docs/decisions/`, the title, the decision in
   one or two lines, and what would make us revisit it.
5. Migrations: written, applied, and pending — with the number and what each
   one changes.
6. Deviations: where the work contradicted `docs/handoff.md` or the backlog
   assumptions, and whether the doc was updated. Separately, every new entry
   in `docs/ui-decisions.md`.
7. Content: lessons drafted, published, and awaiting review — counts from
   printed output, never estimated.
8. Open questions, and proposed issues not yet created.
9. In flight: anything in In progress or Verify, and its current state.

Counts come from command output. Stay under ~80 lines; details on request.
Example: "Planning brief since 2026-09-12"

## Linting

- `npm run check` (`tsc --noEmit && eslint .`, then
  `scripts/check-hex-literals.mjs` and `scripts/check-terms-version.mjs`) is
  the static gate; it exits 0 on a clean tree.
- Tier is `eslint-config-next/core-web-vitals` + `/typescript`. Type-aware
  rules (`projectService`) are deliberately NOT enabled — they would roughly
  triple run time for rules we have not needed yet.
- **Prettier is deliberately declined.** It was originally declined to keep
  the Figma-port diff auditable; that reason expired with the port, but a
  formatter would still reflow JSX across the whole codebase in one commit and
  bury every subsequent `git blame`. Adding it is a decision, not a chore — if
  it is ever added, it goes in on its own commit, alone.
- ESLint 9 does NOT read `.gitignore`, so `authored/`, `ds-bundle/` etc. are
  listed explicitly in `globalIgnores`. Supplying `globalIgnores` overrides
  eslint-config-next's own defaults, so `.next/**`, `out/**`, `build/**` and
  `next-env.d.ts` are re-listed by hand.
- `app/components/ui/**` (vendored shadcn/Radix) and `app/components/figma/**`
  (vendored runtime helpers) are unlinted on purpose — upstream code,
  re-vendored on each add. `ImageWithFallback`'s manual `<img>` handling is the
  point of the component, not a `no-img-element` violation to fix.
- `app/components/react-bits/**` (React Bits components, copied verbatim from a
  pinned upstream commit, VIS-004, docs/decisions/0174) is unlinted and exempt
  from the hex-literal guard on the same terms. Never edit those files in place;
  re-vendor from a new commit and record it. Colours are always passed in from a
  token, never taken from a component's default.
- Deliberately-unused bindings use the `_name` convention, honoured via
  `argsIgnorePattern` / `varsIgnorePattern` in the config.
- The two `react-hooks/refs` suppressions are in quiz-platform files; see
  `docs/colloquiz-legacy.md` before touching them.