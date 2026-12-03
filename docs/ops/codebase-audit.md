# Codebase audit: three jobs

A Claude Code prompt. Run ONE job per fresh session, by pasting:

```
Run job <A|B|C> from docs/ops/codebase-audit.md.
```

| Job | Finds | Model | Writes |
|---|---|---|---|
| A | Outdated instructions | Sonnet | cards only |
| B | Waste | Sonnet | knip setup (one commit), cards |
| C | Bugs | Opus, high effort | cards only (+ failing tests on a scratch branch, discarded) |

The owner's standing go-ahead for this prompt (2026-12-03): each job may add
cards to `scripts/board/backlog.mjs`, commit them, and run
`node scripts/board/bootstrap-board.mjs` ONCE to create their issues, under
"Filing cards" below. Nothing else is lifted: never push, nothing against the
hosted database except read-only `select`s, no code fixes.

---

## Shared rules (every job)

1. **Search with `scout`.** Every "where is X / who calls Y / is Z referenced"
   question goes to the `scout` subagent first. Scout locates; it never
   decides. A finding is confirmed only after YOU read the cited lines.
2. **A finding needs evidence you can paste**: `path:line` plus the command
   and its printed output (a `rg` with 0 hits, a `ls` that fails, a test that
   fails). "Seems unused" is a hypothesis; write it as one and file nothing.
3. **Empty results are suspect.** Before trusting "0 hits", run the same search
   for something you know exists and show it hits (positive control). A tool
   that reports nothing wrong is checked against one planted or known case.
4. **Counts are copied from output**, never typed.
5. **Dedup** against open issues before filing:
   `gh issue list --label board --state open --limit 300 --search "<words>"`
   and against `docs/decisions/` (a deliberate choice is not a finding; read
   the decision and any `docs/ui-decisions.md` entry before calling code wrong).
6. **Group**: one card per fix someone would do in one sitting, not one per
   line. At most 8 cards per job; everything else goes in the report.
7. **Report** to `docs/audits/<YYYY-MM-DD>-<job letter>.md`: findings filed
   (with card key), findings not filed and why (hypothesis, below threshold,
   deliberate per decision NNNN), and the commands run.
8. Context: the session-handoff rules in CLAUDE.md apply. A job that cannot
   finish files what it has confirmed and lists the rest as "not reached".

## Filing cards (every job)

1. Read two existing M5 cards in `backlog.mjs` (search `milestone: 'M5'`) and
   copy their shape: `key, title, milestone: 'M5', epic, type: 'task', rank,
   dependsOn, goal, acceptance[], notes`.
2. Keys: next free number per epic, re-derived by
   `rg -o "key: '<EPIC>-\d+'" scripts/board/backlog.mjs | sort -V | tail -1`.
   Docs and tooling cards use `OPS`; a bug uses the epic of the code it is in.
3. Ranks: after the highest M5 rank, spaced by 10.
4. `goal` states the problem with its evidence pointer; each `acceptance` line
   is checkable and names its evidence (a command whose output proves it).
   `notes: 'From the <date> audit, job <X>.'`. A bug card's title starts
   `Bug:`.
5. `npm run check && npm test` exit 0, then commit `backlog.mjs` (and the
   report) alone: `Audit <X>: N cards`.
6. `node scripts/board/bootstrap-board.mjs --dry-run`. It must list ONLY
   creates for the new keys. Any update to an existing issue, or any create
   you did not add: STOP, print the dry-run, and return to chat.
7. Run it for real once, then print the created issue URLs. Add the `bug`
   label to bug cards with `gh issue edit <n> --add-label bug`.

---

## Job A: outdated instructions

**Scope**, in this order: `CLAUDE.md`, `AGENTS.md`, `docs/handoff.md`,
`.claude/agents/*.md`, `.claude/skills/*/SKILL.md`, `README.md`,
`docs/setup.md`, `docs/architecture.md`, `docs/authoring-guide.md`,
`docs/instruction_external_LLM.txt`, `prompts/*.md`, `docs/adr/*.md`. For
`docs/decisions/` and `docs/ui-decisions.md`: only claims that name a path,
command, migration number or "do not" rule.

**Checks**

1. **Dangling references.** Every path, npm script, CLI command, function,
   component, table or RPC an instruction names exists (scout + `ls`/`rg`).
   Script names against `package.json`.
2. **Status markers.** Every "Planned", "not yet present", "not yet applied",
   "until X lands", "Latest applied: NNN": is it still true? Migrations:
   local stack and, read-only,
   `npx supabase@2.120.0 db query --linked "<select>" -o json`.
3. **Contradictions.** A rule in one file contradicted by a later decision or
   ui-decisions entry, and the earlier text not marked superseded. Name both
   with dates.
4. **Wrong-stack instructions** (e.g. a Python invocation rule in a
   TypeScript repo's agent).
5. **Instruction weight.** `CLAUDE.md` `@`-imports `docs/handoff.md` and
   `docs/ui-decisions.md` into every session. Measure each with `wc -c` and
   propose, as one card, what should be auto-loaded versus looked up on
   demand (e.g. an index of ui-decisions headings auto-loaded, the entries
   read when touching that surface). This is a proposal for the owner, not a
   change.

6. **Quiz-first framing.** The quiz platform is legacy and frozen
   (docs/decisions/0280). Flag guidance that still treats it as an active
   product, invites new work on it, or puts its rules among the product's.

Start from the last run: `docs/audits/<latest>-A.md`. On 2026-12-03, A1-A4 were
fixed in the commit that recorded 0280; A5 (instruction weight) and A6
(ui-decisions notes) were left open.

**Card shape:** one card per file family ("CLAUDE.md: correct N stale claims"),
each acceptance line one claim with its replacement text's source.

---

## Job B: waste

**Step 0, the tool (one commit, before any finding).** Add `knip` as a
devDependency (owner's decision, 2026-12-03). Record it in
`docs/decisions/NNNN-knip.md` (next free number; context, options: knip vs
ts-prune vs grep, decision, revisit-if). Add `knip.json`: Next plugin on,
entries for `scripts/**`, `e2e/**`, `supabase/**`-adjacent scripts, config
files; `ignore` for `app/components/{ui,figma,react-bits}/**`,
`authored/**`, `ds-bundle/**`, `exemplar-archive/**`. Add
`"knip": "knip"` to package.json scripts, NOT to `check`. Positive control:
add a throwaway unused export, show knip reports it, remove it. Commit:
`Add knip (decision NNNN)`.

**Categories** (each finding re-checked with scout + `rg` before filing):

1. Unused files, exports, types (knip).
2. Unused dependencies and devDependencies (knip), and deps reachable only
   from unused vendored `ui/**` components (list the components, then the
   `@radix-ui/*` packages only they import).
3. One-off scripts in `scripts/`: classify each `*-local-run.ts`, `seed-*`,
   `bench*`, `voice-bench-*` as "cited as evidence" (a decision or ui-decisions
   entry names it: keep) or "cited nowhere".
4. Superseded prompt versions in `prompts/**`: loaded by code, cited by a
   bench/decision, or neither.
5. Tracked clutter at the root (`git ls-files` on `Claude outputs`,
   `exemplar-archive`, `data`, `assets`, `codemap.config.json`,
   `skills-lock.json`, `tsconfig.tsbuildinfo`).
6. Copy keys never read (`lib/alliengll/*`, `app/(english)/**/*Copy.ts`):
   knip misses object keys; grep each key.
7. CSS: classes and custom properties in `app/globals.css` no file uses;
   `scripts/hex-literal-baseline.json` entries above the file's current count
   or for deleted files (a baseline that can be tightened).
8. Lint/TS leftovers: `npx eslint . --report-unused-disable-directives`;
   `.skip`/`.only` in tests; `@ts-nocheck` outside vendored dirs.
9. Database surface: tables, columns and RPCs referenced by no file in `app/`,
   `lib/`, `scripts/`, `supabase/verify/` or another migration's body.
   Report-and-card only: a drop is destructive and needs the owner's word per
   file (hosted-apply gate item 4).
10. Budget/e2e/fixture entries for routes or components that no longer exist.

**Out of scope:** the frozen quiz platform's code, tables and dependencies
(docs/colloquiz-legacy.md): M6 removes them (MIG-008, MIG-009, MIG-011), so a
waste card for them is work thrown away. One exception is in scope: English,
Studio or shared code that imports quiz code or reads quiz tables. That
breaks 0280's rule, so it gets a card. Redirect shims are out of scope too.

**Card shape:** one card per category, the files listed in acceptance with
"rg <name> prints 0 hits outside the file" as the check.

---

## Job C: bugs

Run on Opus at high effort. Scout may locate code; it never assesses it.

**Where to look**, ranked; stop when the context budget says so:

0. Scope: the English product, Studio and shared code. Look at the frozen quiz
   platform only for security problems (0280 allows those fixes), never for
   ordinary bugs.
1. Stakes (CLAUDE.md "full protocol"): entitlement (the lesson-access SQL
   functions and the TypeScript that reads their state); RLS on tables a learner writes;
   account deletion and export; grants (`course_entitlements`, run enrolments,
   invites); `lib/supabase/admin.ts` callers (service role reached from a
   request without its own authorisation check); `next`/redirect validation
   (open redirect); rate limits and caps (voice checks, imports, exports);
   cron sweeps that delete.
2. Churn: `git log --since=60.days --name-only --format= | sort | uniq -c |
   sort -rn | head -30`, filtered to `lib/` and `app/api/`.
3. Seams the docs warn about: UI deciding something SQL decides; a function
   re-emitted by a later migration that dropped an earlier fix (diff the two
   bodies); a client component importing `lib/alliengll/copy.ts`; a profiles
   column written from a session with no GRANT.

**Bar for a card:** a reproduction. Either a failing vitest (for `lib/`), a
failing verify SQL on the LOCAL stack (for RLS/RPC), or a scripted request on
the local stack showing the wrong outcome. Write it on a scratch branch,
paste the failing output into the card's goal, then delete the branch
(`git switch main && git branch -D audit-c-scratch`). Anything without a
reproduction is a labelled hypothesis in the report, not a card.

**Never:** fix the bug, apply a migration, run a verify script on hosted, or
read hosted rows beyond a count.

**Card shape:** `Bug: <symptom>`; goal = scenario, expected, actual, the
failing output; acceptance = the reproduction now passes, plus the
regression test kept.
