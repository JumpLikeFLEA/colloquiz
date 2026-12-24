# CLAUDE.md

@AGENTS.md
@docs/handoff.md

English mini-courses for a Russian-speaking A2–B1–B2 audience (the "Floyd" surface), with
the author's workspace (Studio) and the learner's area (`/my`): Next.js 16 / React 19 /
TypeScript / Tailwind v4 / Supabase, deployed to Vercel on colloquiz.app. This is the product.

The repo still carries Colloquiz, the quiz platform it started as, under `/app`. It is **legacy
and frozen** (docs/decisions/0280): breakage and security fixes only, and nothing new may depend
on it. It is removed under M6 (docs/decisions/0226) once MIG-004 is decided. Its rules are in
`docs/colloquiz-legacy.md`; read that only when a task touches quiz code.

`docs/handoff.md` (imported above) holds the product's purpose, the audience, the monetisation
constraints and the failure modes this project has already hit; it governs design decisions.

**UI decisions.** `docs/ui-decisions.md` is the running record of deliberate UI decisions. It is
~340 KB: never load it whole. Before changing how a surface looks or behaves, or "fixing"
anything that looks wrong, search its generated one-line index for the component, the route and
the feature you're touching (`rg -n -i "<word>" docs/ui-decisions-index.md`, one search per
word), then read each matching entry in full in the log (`rg -n "<words from the index line>"
docs/ui-decisions.md`, then read from that line). The index is not loaded into sessions
(docs/decisions/0301).

## Working agreement

- Surface concerns before implementing. After posting a plan, STOP and wait for my answer,
  unless the task was invoked with `--no-approval` (see "Working on a board issue").
- One atomic, verifiable step at a time; one module per file.
- Explain the reasoning behind methodological choices, not just the code.
- Never auto-accept a guess. If a number or a behaviour surprises, re-derive it from the source
  instead of constructing an explanation.
- Counts in docs, commit messages and handoffs are copied from printed output, never typed.
- A causal claim cites the measurement that established it. "X happens because Y" — in a
  comment, decision doc, issue body or commit message — carries a pointer to the file, migration
  or run that established it. A claim with no such pointer is an assumption and gets written as
  one. Paraphrasing someone else's finding is how an assumption acquires a citation it never
  earned: point at the source instead of restating it.
- A check that passes on an empty result is a failure until proven otherwise. A green test over
  zero rows, a passing RLS check against an empty table, a filter that matched nothing — none of
  these are evidence.
- Scale verification to the stakes: bookkeeping gets a sanity check, not the full protocol.
  Anything touching entitlement, RLS, payments or account deletion gets the full protocol.
- A hypothesis is labelled as one and is never used as input to the next step until it's
  verified.
- UI work is measured at 360px in every state it adds (`npm run viewport360`, see the verify
  skill) before it is called verified; the printed `scrollWidth/innerWidth` goes in the card's
  evidence. "Not measured" is written down, never implied.
- `npm run check` must exit 0 before any commit. `npm test` must pass when anything under `lib/`
  changed. Both together are the pre-commit gate.

### Stop and ask before anything irreversible

- **Never push.** I review and push. The one exception is a `/factory` run, which pushes its own
  branch through its script (see "Feature factory").
- **Hosted migrations and verify scripts: apply only through the gate below.** Migrations are
  written to `supabase/migrations/NNN_*.sql`. A session may apply one to the hosted database, and
  run its verify script there, without asking me, only when EVERY item of "The hosted-apply
  gate" holds. If any item fails or is unclear, hand it to me with the SQL to run. The database
  is hosted and shared; the gate is what makes that safe.
- Deleting data, rewriting history, rotating keys, and anything at all against the live Supabase
  project or the Vercel production deployment — except the gated migration and verify-script
  runs above.

#### The hosted-apply gate (owner, 2026-10-16)

All of these, in this order, each with its printed output as evidence:

1. **Local first, thoroughly.** The migration is applied to the local stack (`docker exec -i
   supabase_db_colloquiz psql -U postgres -d postgres -v ON_ERROR_STOP=1 <
   supabase/migrations/NNN_*.sql`, or `db reset`), and re-applied once to show it is safe to
   re-apply. Its verify script (`supabase/verify/NNN_*.sql`, the card's full protocol, positive
   control beside every denial) prints its PASS line. Every earlier verify script for a function
   the migration re-emits or a table it touches is re-run and prints PASS. `npm run check && npm
   test` exit 0. "All passes are green" means all of these, not most.
2. **Print rule re-checked** (the M3 section header in `scripts/board/backlog.mjs`): latest
   migration and latest `delete_my_account` body, right before applying.
3. **Hosted probed read-only first**, with `npx supabase@2.120.0 db query --linked "<select>" -o
   json`: every object the migration REQUIRES exists, and the objects it creates do not exist yet
   (or the card says why they do). The latest applied number is re-derived this way, never
   carried forward.
4. **Not destructive.** No `DROP TABLE`/`DROP COLUMN`, `TRUNCATE`, or `DELETE`/`UPDATE` of
   existing rows, no change that makes existing rows invalid, no key or role rotation. Any of
   those still needs my word, per file.
5. **One file at a time, in number order, by `db query --linked -f
   supabase/migrations/NNN_*.sql`**, then record it with `npx supabase@2.120.0 migration repair
   --status applied NNN --linked` so the hosted history stays in step. Do NOT use `supabase db
   push`: it applies every pending file in one go and records them, and this repo applies one
   gated file at a time. Never `repair` a version that was not applied, and never `--status
   reverted`, without asking.
6. **After applying, probe again** (the objects now exist, the re-emitted function bodies are the
   new ones) and run the verify script on hosted with the same command (`db query --linked -f
   supabase/verify/NNN_*.sql`). It seeds inside a transaction and ends in `ROLLBACK`; confirm
   afterwards with a read-only count that no seeded row remains. Post the hosted before/after
   probes and the PASS line in the card's evidence comment (the #150 precedent).
7. **Stop on any surprise.** A migration or verify script that errors, prints FAIL, or leaves a
   row behind on hosted is not retried and not patched on the spot: report it with the exact
   output and stop. The fix is a new migration, written and gated like any other.

The Supabase CLI is run as `npx supabase@2.120.0` (nothing to install); it is linked to the
hosted project and authenticated by `SUPABASE_ACCESS_TOKEN` in `.env.local`. The local stack's
keys are the public demo keys; the hosted keys are never printed, committed or pasted into a
comment.

### Standing rules this repo has paid for

Each was learned the hard way. Breaking one is a regression, not a refactor.

- **Column GRANTs.** Migration 006 revoked blanket UPDATE on `profiles` in favour of a column
  ALLOW-LIST. Every new `profiles` column the app writes from a user session needs its own GRANT,
  or the write fails with "permission denied for table profiles" — a grant error, checked BEFORE
  RLS, not a policy failure. Columns written only by a SECURITY DEFINER RPC get no GRANT (036,
  037). A user session can neither INSERT nor DELETE a `profiles` row (119, OPS-052): with both
  granted, a user deleted their own row and inserted it back as `role = 'admin'`. Rows are made
  by `handle_new_user()` and anonymised by `delete_my_account()`, both SECURITY DEFINER; never
  grant INSERT or DELETE on `profiles` back to `anon` or `authenticated`.
  `supabase/verify/119_profiles_no_reinsert.sql` is the regression check.
- **Start a server or a test run only through its npm script, one at a time.** `npm run dev`,
  `npm test`, `budget`, `budget:local` and `e2e` run under `scripts/memGuard.mjs`; `npx next dev`
  and `npx vitest run` do not. On the owner's laptop a cold route compile needs up to 2.3 GB of
  commit and a full test run 1.6 GB; when commit runs out every new node process dies at startup
  and the machine stops responding, and a dead dev server's PostCSS workers outlive it, which the
  guard sweeps (docs/decisions/0285). A guard refusal (exit 3) or stop (exit 4) is reported to
  the owner, not bypassed with `MEMGUARD_OFF=1` or a lowered limit unless the owner says so.
- **The quiz platform is frozen** (0280). Nothing on the English surface, in Studio or in shared
  code may import quiz code or read or write quiz tables or quiz-only columns, so M6 can delete
  them without touching the product.
- **The root layout carries nothing surface-specific.** `AppSidebar`, `NotificationBell`,
  `DuelRealtime` and its realtime subscription belong to the Colloquiz route group's layout,
  never above it. Recharts and KaTeX must not appear in an English route's bundle. A hard
  requirement with a First Load JS budget attached (`docs/handoff.md`, "Performance boundary").
- **Entitlement is decided in one place.** Whether a lesson is free or paid is resolved by a
  single SQL function that both RLS and the UI call. If the UI decides independently, the two
  will disagree, in the direction of "paid content served for free". Never gate paid content on
  a client-side check alone.
- **The running app is the visual source of truth**; there is no external reference
  (`/figma-export` was deleted 2026-09-20). The constraint is internal consistency:
  - New UI composes from components already in `app/components/` and classes already used
    elsewhere (on the English surface, the paper look: `surfaceClasses.ts`, `PAPER_*` classes;
    in Studio, `studioClasses.ts`). This is the design system.
  - Colours come from tokens (`--brand`, `--brand-subtle`, `--primary`, `--card`, the
    destructive-* set), never new hex literals. A new colour is a token decision, not a class.
    The existing literals are frozen, not migrated: `scripts/check-hex-literals.mjs` (in `npm
    run check`) fails if a file's count grows past `scripts/hex-literal-baseline.json` or a new
    file gains one. Count: `rg -o --no-filename "#[0-9a-fA-F]{3,8}\b" app lib -g
    '!app/globals.css' -g '!app/components/ui/**' -g '!app/components/figma/**' -g
    '!app/components/react-bits/**' | wc -l` (84 occurrences, 37 distinct values, 2026-12-03).
  - `app/globals.css` is the single source of truth for tokens; every new token is defined in
    `:root` AND in `.dark`.
  - A deliberate visual change to an existing surface is recorded in `docs/ui-decisions.md` in
    the same commit, with the index regenerated (`node scripts/ui-decisions-index.mjs`; `npm run
    check` fails while it is stale). An unrecorded one will be "fixed" by a future session.
    Redesigning a surface is fine; doing it by accident is what the log prevents.
- **`app/components/figma/**` is NOT the deleted reference folder.** It is vendored runtime code
  imported by app components (unlinted like `ui/**`). The code is live: never delete it as part
  of a Figma cleanup.
- **The Studio Guide stays true.** A change to a Studio flow (a button's label, a step, a page it
  lives on) updates its article in `lib/studioGuide/articles.ts` in the same commit
  (docs/decisions/0206 Decision 11); `lib/studioGuide/articles.test.ts` checks the paths and
  steps.
- **`.design-sync/tw-input.css` is generated** by `build-pkg.mjs` from `app/globals.css`; treat
  it as read-only.

## Repo map

- `app/(english)/` — the product. `/` (landing), `/courses`, course and lesson pages, `/my/**`
  (learner home, notebook, messages, settings), `/start` (onboarding quiz), `/dino`, `/invite`,
  `/join`, `/pass`, `/runs`, `/completed`, and the editor-only lesson preview
  `/preview/lessons/[lessonId]?version=` (0276). Its layout carries nothing from the Colloquiz
  shell.
- `app/(studio)/` — the author's workspace at `/studio` (0109): its own root layout, author-only
  (`can_edit_course`), English chrome; nothing from it reaches an English route. A lapsed seat
  freezes every Studio write: `_studio_can_write` is the one predicate, and a new write RPC must
  call it (0155).
- `app/(colloquiz)/` — `(auth)/`: sign-in (AuthScreen, paper look 0222) and reset-password, for
  both surfaces. `(legal)/`: /terms, /privacy, /subprocessors, rendered at build time from
  `docs/release/legal/*.md` by `lib/legalDoc.tsx`, a deliberately small Markdown-SUBSET renderer
  that must not become a general engine. `(main)/app/**`: the frozen quiz platform.
- `app/api/` — route handlers; the quiz platform's are listed in `docs/colloquiz-legacy.md`.
- `app/components/` — shared components. `ui/**` (shadcn/Radix), `figma/**` (runtime helpers,
  incl. `ImageWithFallback`) and `react-bits/**` are vendored and unlinted.
- `lib/` — pure modules, one per file, tests beside them, testable without a database; one
  folder per feature (`lessonPlayer/`, `voice/`, `writing/`, `notebook/`, `courseImport/`,
  `coursePhrases/`, `studio*`, `alliengll/` = English-surface copy, …).
  `lib/supabase/admin.ts` is the service-role client: server-only, bypasses RLS, never reaches
  the browser.
  - `lib/items/` — the item-type registry: one module per type, each exporting `parse`, `score`
    and its renderer contract.
  - Entitlement has no TypeScript mirror. The decision is SQL (`_lesson_access_at`, latest in
    migration 125; `course_lesson_states`, 058); `lib/publicLesson.ts` and `lib/coursePage.ts`
    read the state and never recompute it.
  - `lib/courseImport/` — the Studio course import (0203): `pipeline.ts` is the step machine
    over injected deps, `server.ts` wires the real ones; the `course_imports` row is the state;
    prompts in `prompts/course-import/`; `COURSE_IMPORT_MODE` is `off` unless set to `on`.
  - `lib/payments/` — in-app payments through lava (0316): `lava/handleDelivery.ts` is the
    webhook's rules over injected deps, `lava/supabaseDeps.ts` wires them; `PAYMENTS_MODE` is
    `off` unless set to `on`. A course opens only after the invoice is read back from lava.
    `reconcile.ts` is the daily cron's rules (0319); `salesServer.ts` calls 134's admin SQL
    functions under the caller's session and never the service role (0329).
  - `lib/coursePhrases/` — a course's 4–5 signature phrases (0277, 0279), written only by the
    course import (`replace_course_phrases`, service role).
- `supabase/migrations/NNN_*.sql` — schema, numbered, applied in order through the gate. Last
  recorded applied: 146 (2026-12-24, VOC-015 #440). Re-derive it (`npx
  supabase@2.120.0 migration list --linked`, or gate item 3) before relying on it.
  `supabase/verify/NNN_*.sql` are the verify scripts.
- `scripts/board/` — `backlog.mjs` (board data, `rankOf()`), `bootstrap-board.mjs`,
  `board-move.mjs`, `board-status.mjs`, `next-card.mjs` (an In-progress card in the active
  milestone, else the highest-ranked unblocked Ready card, with its latest `SESSION HANDOFF`
  comment). Node ESM over the `gh` CLI, deliberately not Python.
- `scripts/session/context-guard.mjs` — the `PreToolUse` hook (`.claude/settings.json`) behind
  "Session handoff".
- Course files: `scripts/import-lesson.ts` (an `authored/courses/<slug>.json` course file → draft
  `lesson_versions`, never publishes; `--phrases-only`), `scripts/validate-course-file.ts`
  (offline shape check), `scripts/course-text.ts` (read-only course text, `--list`). The
  procedure is the `import-course` skill.
- `docs/` — `handoff.md`; `ui-decisions.md` and its generated `ui-decisions-index.md` (never
  edited by hand); `ui-decisions-colloquiz.md` and `colloquiz-legacy.md` (quiz platform);
  `adr/` (0002 is account erasure); `decisions/NNNN-<slug>.md` (every decision made while
  working); `release/legal/*.md` (the single source of the legal pages); `session-prompts.md`
  (the owner's paste-in prompts).
- Root: `proxy.ts` (route gating, `publicRoutes`), `next.config.ts` (headers, report-only CSP,
  remote image host), `eslint.config.mjs`.

Exact commands:

```
npm run check                      # tsc --noEmit && eslint . && the hex-literal, terms-version
                                    # and ui-decisions-index guards — the static gate
npm run lint / npm run lint:fix
npm test                           # vitest over lib/ (4 workers, memory-guarded)
npm run dev                        # next dev --webpack, memory-guarded (0285)
npm run dev:turbopack              # starts ~80 PostCSS workers on this laptop (0285)
npm run viewport360 -- --base=<origin> [--as=email:password] --expect="<text>" /path
npm run budget                     # cold-load JS bytes per route (OPS-006); --url=<origin>; slow
npm run budget:local               # the same against the seeded local stack: every route prints
                                    # a figure (OPS-042, 0245)
npm run e2e [-- --url=<origin>] [playwright args]   # WebKit + Chromium phones at 360px, local
                                    # stack (OPS-045, 0247)
npm run seed:local                 # refuses .env.local's hosted URL; see the verify skill

node scripts/board/next-card.mjs
node scripts/board/board-move.mjs <KEY> "In progress"
node scripts/board/board-status.mjs
node scripts/board/bootstrap-board.mjs   # writes issues; ASK FIRST

gh issue view <n> --comments
```

`next lint` DOES NOT EXIST in Next.js 16. Do not add a `"lint": "next lint"` script.

## Working on a board issue

Issue bodies are specs. `docs/decisions/` holds settled decisions.

Columns: Ready → In progress → Verify → Done. **Hold** is the owner's parking column, outside
that flow: a session never moves a card in or out of it; `next-card.mjs` never picks a Hold
card, a Hold card never keeps its milestone active, and Hold cards don't count toward the "5 or
more in Verify" stop (0090).

Milestones: **M0** item engine · **M1** content & authoring · **M2** public surface · **M3**
first paid cohort · **M4** progression & polish · **M5** technical debt & test runs · **M6**
separation from Colloquiz. Keys are epic-prefixed: `ITEM-`, `CNT-`, `AUTH-`, `PLAY-`, `SHELL-`,
`ANON-`, `PAY-`, `PROG-`, `OPS-`, `INFRA-`, `VIS-`, `COH-`, `VOICE-`, `TCH-`, `WRITE-`, `MIG-`,
`ONB-`, `VOC-`.

Invocations:

- `work on <KEY>` — checkpointed. Post the plan, then stop and wait.
- `work on <KEY> --no-approval` — autonomous. Post the plan and keep going. Only the plan
  checkpoint is lifted; every stop below still holds.
- `work on next [--no-approval]` — run `node scripts/board/next-card.mjs` and work its pick the
  same way. If it reports the pick as `type:decision`, the active milestone complete, or no
  unblocked Ready card, say so and return to chat instead of picking something yourself.

Steps:

1. `gh issue view <n>`: read goal, acceptance and depends-on, plus every decision file it
   references. If a dependency is still open, run a satisfaction audit instead of assuming it
   blocks: mark each of the dependency's acceptance lines satisfied / partial / open with its
   evidence (issue comments, commits, `docs/decisions/`), and say which lines this card
   consumes. Stop with a recommendation — close the dependency as satisfied, relax it and split
   the remainder into its own card, or it genuinely blocks — and return to chat, even under
   `--no-approval`.
2. `node scripts/board/board-move.mjs <KEY> "In progress"`.
3. Post a plan: steps, files touched, concerns, and anything the issue leaves undecided.
   Default: STOP and wait. Under `--no-approval`: proceed, and resolve the open items yourself,
   recording each per step 5.
4. Implement one step at a time and show how each was verified. A step touching `lib/` is
   verified by a test, not by inspection.
5. Any decision made during the work goes into `docs/decisions/NNNN-<slug>.md` (context, options,
   decision, what would make us revisit it), never only into the conversation. For
   `type:decision` issues, lay out the options with evidence; I make the call.
6. When every acceptance item has evidence: tick the boxes in the issue body, run `npm run check
   && npm test`, commit on master (linear history) with `Closes #<n>` in the final commit
   message, and move the card to Verify. Comment the evidence with this fixed template, every
   field present even when empty (write "None"):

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

   **Never push**; the push closes the issue and the board moves it to Done. Never edit
   acceptance-line text in an issue body — tick the box, put evidence in the comment; the body
   must stay reconcilable with backlog.mjs.
7. If new work turns up, propose a new issue (title + acceptance) instead of doing it here.

`--no-approval` does not lift these:

- Never push.
- Hosted migrations and verify scripts only through "The hosted-apply gate", every item.
- Anything else irreversible: other writes to the hosted database, deleting data, rewriting
  history.
- `type:decision` issues — present options and stop.
- A choice that changes the shape of the deliverable: a schema change, a new npm dependency, a
  new item type, a change to the entitlement rule, or anything contradicting `docs/handoff.md`.
  Stop and ask.
- A visual change to an existing surface that has no recorded decision, or any new colour that
  isn't an existing token.
- Scope growth. Propose the new issue, don't absorb it.

Under `--no-approval`, finish with a summary of what you decided unattended and which of the
above you nearly hit.

## Feature factory

`/factory <idea or card key>` builds a feature without me (docs/decisions/0356): spec, build,
gate, security, code, UX and UI review in a loop, then an approver. It is
`.claude/workflows/factory.js` with the `factory-*` agents. Inside a run:

- Work happens and is committed on `factory/<slug>`, never on main. No plan checkpoint; the spec
  is the plan. Cards are not moved.
- Only `scripts/factory/publish.mjs` pushes, and only that branch. Nothing in a session merges:
  `.github/workflows/factory-merge.yml` does, when the approver approved that exact commit, CI
  passed, and the repository variable `FACTORY_AUTO_MERGE` is `on`.
- `scripts/factory/policy.mjs` lists what only I merge. No agent's verdict overrides it.
- Hosted migrations are out of reach, gate or no gate: a run writes and tests them locally.
- The `--no-approval` stops on schema, dependencies, entitlement and visual changes become "the
  owner merges it". Contradicting `docs/handoff.md` still stops the run.

Outside a run every rule above is unchanged.

## Return to chat when

- The card is `type:decision`.
- The active milestone is complete (every card in Verify, Done or Hold), or has no pickable cards
  left.
- Any `--no-approval` stop above fires.
- A dependency satisfaction audit (step 1) recommends anything other than "genuinely blocks".
- 5 or more cards in Verify (Hold cards don't count).
- A migration is ready to apply and "The hosted-apply gate" cannot be passed (an item fails, the
  migration is destructive, or hosted shows a state the card did not expect): stop with the
  evidence, don't apply.

## Session handoff

Triggered by the `CONTEXT SOFT LIMIT` message from `scripts/session/context-guard.mjs`, or by me
(my paste-in prompt is in `docs/session-prompts.md`).

Never abandon the current atomic step because of a handoff trigger: finish it, verify it, commit
it; the working tree must be clean when the handoff posts. If the step genuinely can't be
finished (verification fails, a decision is needed), revert it and record that it was reverted.

At the **hard** limit the hook denies `Edit`/`Write`, so finishing is impossible: revert (`git
restore`, or `git stash` if worth reapplying) and record it. `git status`/`diff`/`log`/`add`/
`commit`/`restore`/`stash` and `gh issue view`/`comment` stay available for exactly this.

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

Then print `SESSION HANDOFF: <issue url>` and stop. With no card In progress (an ad-hoc session), print the template to the terminal
instead of posting it, then stop. A handoff is not a "Return to chat" trigger; I start a new
session, and `next-card.mjs` prints the latest handoff comment with its pick.

## Planning brief

When asked for a "planning brief since <date>", use the `planning-brief` skill.

## Linting

- Tier: `eslint-config-next/core-web-vitals` + `/typescript`. Type-aware rules (`projectService`)
  are deliberately off: they would roughly triple run time for rules not yet needed.
- **Prettier is deliberately declined**: a formatter would reflow JSX across the codebase in one
  commit and bury every later `git blame`. Adding it is a decision; if ever, on its own commit,
  alone.
- ESLint 9 does NOT read `.gitignore`, so `authored/`, `ds-bundle/` etc. are listed in
  `globalIgnores`; since that overrides eslint-config-next's defaults, `.next/**`, `out/**`,
  `build/**` and `next-env.d.ts` are re-listed by hand.
- `app/components/ui/**`, `figma/**` and `react-bits/**` are unlinted upstream code.
  `ImageWithFallback`'s manual `<img>` is the point of the component, not a violation.
  `react-bits/**` is copied verbatim from a pinned upstream commit (VIS-004, 0174) and is exempt
  from the hex guard: never edit it in place; re-vendor from a new commit and record it; pass
  colours in from a token, never a component default.
- Deliberately unused bindings use the `_name` convention (`argsIgnorePattern` /
  `varsIgnorePattern`).
- The two `react-hooks/refs` suppressions are in quiz files; see `docs/colloquiz-legacy.md`.
