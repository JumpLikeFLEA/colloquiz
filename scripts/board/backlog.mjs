/**
 * Board data. The single source of truth for cards; `bootstrap-board.mjs`
 * turns this into GitHub issues and project items, and `next-card.mjs` ranks
 * from it.
 *
 * Adding a card here does NOT create it on the board — re-run bootstrap.
 * Editing a card that already has an issue updates nothing automatically;
 * edit the issue, then reconcile this file.
 *
 * Lower `rank` wins. Ranks are spaced by 10 so a card can be slotted between
 * two others without renumbering.
 */

export const MILESTONES = [
  {
    key: 'M0',
    title: 'Foundations & item engine',
    goal:
      'The five item types score correctly under test, and the route namespace ' +
      'is settled before any English route exists. Nothing user-visible ships.',
  },
  { key: 'M1', title: 'Content & authoring', goal: 'The partner can publish a lesson without Gleb.' },
  { key: 'M2', title: 'Public surface', goal: 'A reel viewer can play a free lesson with no account.' },
  {
    key: 'M3',
    title: 'First paid cohort',
    goal:
      'The partner runs a four-week cohort with manually enrolled students, weekly voice tasks ' +
      'with her written feedback, and the before/after screen.',
  },
  { key: 'M4', title: 'Progression & polish', goal: 'English progression, explanations UI, analytics, SEO.' },
  {
    key: 'M5',
    title: 'Technical debt & test runs',
    goal: 'Code that is slow, duplicated or unsafe gets fixed without changing what learners or teachers see.',
  },
  {
    key: 'M6',
    title: 'New domain & quiz removal',
    goal:
      'The English product runs under its own name on its own domain, on the same repo, Supabase project and ' +
      'Vercel project, and the quiz product is removed, with every account, lesson, recording and entitlement ' +
      'intact (docs/decisions/0333).',
  },
];

export const EPICS = [
  { key: 'ITEM', title: 'Item engine', desc: 'The item-type registry, scoring contract and per-type modules.' },
  { key: 'CNT', title: 'Content model', desc: 'Course/lesson schema, importer, publish pipeline.' },
  { key: 'AUTH', title: 'Authoring', desc: 'The UI the partner uses to write and publish lessons.' },
  { key: 'PLAY', title: 'Lesson player', desc: 'The learner-facing player M2 wraps; built in M1 because preview needs it.' },
  { key: 'SHELL', title: 'Brand shell', desc: 'Routing, layouts, landing, the Colloquiz/English split.' },
  { key: 'ANON', title: 'Anonymous conversion', desc: 'Play-before-signup and the progress migration.' },
  { key: 'PAY', title: 'Entitlement & payments', desc: 'Free/paid resolution, MoR checkout, unlocking.' },
  { key: 'PROG', title: 'Progression', desc: 'English progression, separate from Colloquiz XP.' },
  { key: 'OPS', title: 'Ops', desc: 'Board tooling, session harness, test infrastructure.' },
  { key: 'INFRA', title: 'Infrastructure', desc: 'Storage, egress and hosting plan — outside the milestones.' },
  {
    key: 'VIS',
    title: 'Visual design',
    desc:
      'Visual and interaction design on the English surface and its authoring UI. ' +
      'Distinct from SHELL (routing/layouts) and from SHELL-011 (the end-of-M2 polish pass).',
  },
  { key: 'COH', title: 'Cohort courses', desc: 'Runs, weekly unlocks, enrolment by invite, tiers, calls, the final screen.' },
  { key: 'VOICE', title: 'Voice tasks', desc: 'The voice block, recording, submissions, the partner\'s feedback and review queue.' },
  { key: 'TCH', title: 'Teachers', desc: 'Seats, student links, groups, messages, homework (docs/decisions/0141).' },
  {
    key: 'WRITE',
    title: 'Writing tasks',
    desc: 'The writing block, sent answers, the teacher\'s feedback and review (docs/decisions/0225).',
  },
  { key: 'ONB', title: 'Onboarding quiz', desc: 'The landing quiz that suggests a route and a first course (docs/onboarding-quiz.md, docs/decisions/0257).' },
  {
    key: 'VOC',
    title: 'Vocabulary and Quiz',
    desc: 'The learner\'s Vocabulary (highlighted words with a translation and a voice) and the Quiz that drills it (docs/decisions/0331).',
  },
  {
    key: 'MIG',
    title: 'Domain switch & quiz removal',
    desc:
      'Moving the English product to its own domain and name on the existing stack, and removing the quiz ' +
      'product in place. The move to a new organisation, repo and Supabase project was dropped (0333).',
  },
];

export const CARDS = [
  // ---------------------------------------------------------------- OPS ---
  {
    key: 'OPS-001',
    title: 'Board scripts (bootstrap, move, status, next-card)',
    milestone: 'M0',
    epic: 'OPS',
    type: 'task',
    rank: 10,
    dependsOn: [],
    bootstrap: true,
    goal:
      'Build the Node ESM scripts that turn this backlog into a GitHub project ' +
      'board and drive the `work on next` loop. Worked by hand from a prompt, ' +
      'because it is what creates the board it would otherwise be tracked on.',
    acceptance: [
      '`scripts/board/bootstrap-board.mjs` creates one GitHub issue per card in CARDS, with the goal as the body, acceptance as a task list, milestone assigned, and epic + type as labels. Re-running it is idempotent: it updates existing issues by key rather than creating duplicates, and prints created/updated/skipped counts.',
      '`scripts/board/board-move.mjs <KEY> "<column>"` moves the card and prints the before/after column. An unknown key or column exits non-zero with the valid values listed.',
      '`scripts/board/board-status.mjs` prints a table of every card: key, title, milestone, column, blocked-by-open-dependency. Output is stable enough to paste verbatim into a planning brief.',
      '`scripts/board/next-card.mjs` returns an In-progress card in the active milestone if one exists; otherwise the lowest-rank Ready card whose dependsOn are all closed. It prints the pick, the reason it was picked, and the picked card\'s latest SESSION HANDOFF comment if it has one. With no pickable card it says which of the three "return to chat" conditions applies and exits 0.',
      '`rankOf(key)` is exported from backlog.mjs and used by next-card.mjs — ranking logic lives in one place.',
      'All four scripts run on `gh` with no Python and no new npm dependency beyond what `gh` provides. `node scripts/board/<name>.mjs --help` prints usage.',
      'Verified against the real board, not a dry run: bootstrap creates the M0 cards, board-status lists them, next-card picks OPS-002. Paste the printed output as evidence — a script that "ran without error" over zero cards is not evidence.',
    ],
    notes:
      'The board is a GitHub Projects v2 board; `gh project` commands need a ' +
      'project number and owner. Put them in one config constant, not scattered ' +
      'through four files.',
  },
  {
    key: 'OPS-002',
    title: 'Context guard hook + session handoff mechanics',
    milestone: 'M0',
    epic: 'OPS',
    type: 'task',
    rank: 20,
    dependsOn: ['OPS-001'],
    goal:
      'Make the session handoff described in CLAUDE.md actually fire, rather ' +
      'than depending on a session noticing its own context usage.',
    acceptance: [
      '`scripts/session/context-guard.mjs` is registered as a PreToolUse hook in `.claude/settings.json`.',
      'At CONTEXT SOFT LIMIT it injects the `CONTEXT SOFT LIMIT` message and allows the call through.',
      'At CONTEXT HARD LIMIT it denies `Edit` and `Write`, and allows exactly the allowlist CLAUDE.md names: `git status|diff|log|add|commit|restore|stash` and `gh issue view|comment`. A denied call returns a message saying to revert and post the handoff.',
      'Both limits are constants at the top of the file with a comment saying what they were tuned against.',
      'Unit tests cover the decision logic — soft passes, hard denies Edit, hard allows `git commit`, hard denies an unlisted Bash command. Tests run under `npm test` and do not require a live session.',
      'A dry-fire: force the hard limit in a scratch session and show the denial message plus a successful `git status` afterwards.',
    ],
  },
  {
    key: 'OPS-004',
    title: 'Context guard reads real token usage instead of estimating it',
    milestone: 'M0',
    epic: 'OPS',
    type: 'task',
    rank: 25,
    dependsOn: ['OPS-002'],
    goal:
      'Replace the context guard\'s chars/CHARS_PER_TOKEN estimate with the token ' +
      'counts the transcript already carries, so the trip point stops depending on ' +
      'a constant that measurement showed cannot have a correct value. Calibration ' +
      'across four real transcripts put the true ratio between 6.53 and 9.57 against ' +
      'the assumed 4: the guard over-counts by 1.63-2.39x and would fire its hard ' +
      'limit at as little as 31% of the real window. See ' +
      'docs/decisions/0003-context-guard.md.',
    acceptance: [
      '`estimateUsageFraction()` is replaced by a reader returning the last non-sidechain `message.usage` in the transcript as `(input_tokens + cache_creation_input_tokens + cache_read_input_tokens) / CONTEXT_WINDOW_TOKENS`. `CHARS_PER_TOKEN` and the `isCompactSummary` boundary scan are deleted, not kept as a fallback — 0003 already recorded that two independent estimates of the same thing is how they quietly disagree.',
      'A transcript with no usage entry (the first tool call of a session, or a format change) returns 0 and allows, consistent with the fail-open choice in main(). Show that case.',
      'The sidechain exclusion is verified against a real transcript that HAS sidechain entries, not asserted. The calibration sample was 0.0% sidechain in all four transcripts, so a test passing over zero sidechain rows is not evidence.',
      'Unit tests cover last-usage-wins, sidechain skipped, no-usage-found, and a malformed trailing line. The existing 14 decide() tests still pass unchanged.',
      'Dry-fire through the stdin contract against a REAL transcript path, not /dev/null: show the usage fraction the guard reports and the raw usage numbers it came from.',
      '`scripts/session/calibrate-context-guard.mjs` lands as the calibration tool 0003 asks for, rewritten to validate CONTEXT_WINDOW_TOKENS against compaction boundaries — the window is the only unvalidated constant once CHARS_PER_TOKEN is gone.',
      '0003 gains a second dated revision recording the measurement, the sample it rests on (four transcripts, one project, one density profile), and the successor calibration item.',
    ],
    notes:
      'Measurement behind this card, from the 2026-09-20 probe run: implied ' +
      'CHARS_PER_TOKEN of 6.53 / 6.82 / 7.77 / 9.57 across four transcripts of one ' +
      'project, drifting upward within every session as the fixed system-prompt and ' +
      'tool-schema overhead amortises. The between-session spread has no established ' +
      'cause and does not need one: the replacement removes the constant rather than ' +
      'tuning it. Confirming the guard against a live `/context` reading still wants ' +
      'doing once, but it is a check on the window constant now, not on the estimate.',
  },
  {
    key: 'OPS-003',
    title: 'Vitest scoped to lib/, wired into the pre-commit gate',
    milestone: 'M0',
    epic: 'OPS',
    type: 'task',
    rank: 30,
    dependsOn: [],
    goal:
      'Every ITEM card is verified by a test rather than by inspection, so the ' +
      'test runner has to exist and be trustworthy first.',
    acceptance: [
      'Vitest is a devDependency, configured to collect only pure modules under `lib/` — no jsdom, no React, no database.',
      '`npm test` runs it and exits 0. `npm run check && npm test` is documented in CLAUDE.md as the pre-commit gate (already written; confirm it is true).',
      'At least one test covers an EXISTING lib module (`shuffleOptions.ts` is the natural first — it is pure and has a documented determinism property), so the runner is proven against real code and not only against code written to suit it.',
      'A deliberately failing test exits non-zero and names the failing case. Show that output — a green run proves nothing about a runner that cannot go red.',
      'Report whether vitest was already present from the Colloquiz courses plan; if so this card is a verification pass and says so rather than reinstalling it.',
    ],
  },
  {
    key: 'OPS-005',
    title: 'checkedAcceptanceLines matches ticked lines tolerantly',
    milestone: 'M0',
    epic: 'OPS',
    type: 'task',
    rank: 999,
    dependsOn: ['OPS-001'],
    goal:
      'checkedAcceptanceLines (bootstrap-board.mjs) matches acceptance text by ' +
      'exact string equality, so a ticked box in the live issue un-ticks itself ' +
      'the moment GitHub or a hand-edit normalises a dash, a smart quote, or ' +
      'trailing whitespace on that line — silently discarding completed-work ' +
      'status on the next bootstrap run.',
    acceptance: [
      'Ticked state survives dash (`--` / `–` / `—`), smart-quote and trailing-whitespace differences between the live issue line and the backlog text for the same acceptance item.',
      'A test covers the ITEM-002 case.',
      'A genuinely changed acceptance line — not just a punctuation/whitespace normalisation — still renders unticked.',
    ],
  },

  // -------------------------------------------------------------- SHELL ---
  {
    key: 'SHELL-001',
    title: 'Move Colloquiz under a path prefix, freeing / for English',
    milestone: 'M0',
    epic: 'SHELL',
    type: 'task',
    rank: 40,
    dependsOn: ['OPS-003'],
    goal:
      'The English surface owns the clean URLs. Colloquiz moves wholesale under ' +
      'one path segment. Done in M0 deliberately: the move gets more expensive ' +
      'with every route added, and there is no meaningful bookmark base to ' +
      'protect yet.',
    acceptance: [
      'ONE OPEN CHOICE, confirmed at plan time before any file moves: the segment name. Recommendation on record is `/app` — `/quiz` collides with the existing `/quiz/[id]`, `/colloquiz` reads oddly on a Colloquiz-branded domain. Do not proceed on the recommendation alone.',
      'Every route currently under `app/(main)/**` is reachable under the new prefix and nowhere else.',
      'Every old path issues a 308 permanent redirect to its new location, including deep links (`/quiz/<id>`, `/groups/<id>`, `/duels/<id>`). Enumerate them from the route tree, not from memory.',
      'No internal link points at an old path: grep for `href="/` and `router.push("/` across `app/` and `lib/`, and show the grep returning only new-prefix and external paths.',
      'Notification deep-links stored in the database are checked: if any row embeds an absolute path, say so and propose a follow-up card rather than migrating data in this one.',
      '`proxy.ts` route gating and `publicRoutes` updated for the new paths; the legal routes and `/robots.txt` still resolve signed-in and signed-out.',
      'OAuth redirect URLs and Supabase auth redirect configuration reviewed for hardcoded paths — report findings even if nothing needs changing.',
      '`npm run check` exits 0. Manual smoke: sign in, land on the prefixed home, play a quiz, open a group, open settings.',
      'No visual change anywhere. This is a move, not a redesign.',
    ],
    notes:
      '`app/(main)/` is a route group contributing no path segment, so this is ' +
      'a real directory move plus a wide Link sweep. Expect it to touch many ' +
      'files and almost no logic. Land it in one commit so the rename is one ' +
      'reviewable point in history.',
  },
  {
    key: 'SHELL-002',
    title: 'Prove Cyrillic coverage of the served webfonts',
    milestone: 'M1',
    epic: 'SHELL',
    type: 'task',
    rank: 180,
    dependsOn: [],
    goal:
      'docs/decisions/0018-alliengll-content-model.md Decision 5: no fallback ' +
      'to a system font, anywhere Alliengll content renders.',
    acceptance: [
      '`next/font` is configured with the subsets needed for Russian text, for every face Alliengll content uses (Geist and Geist Mono if the player uses mono).',
      'The served font files (from `next build` output, not the package\'s claims) are checked for coverage with a one-off script, not committed as a dependency. Its printed output shows every code point in U+0410-U+044F, `Ёё` (U+0401, U+0451), `« » — – №`, and straight and curly quotes.',
      'Any gap stops the card and becomes a font-choice decision. It is not fixed with a fallback stack.',
      'A test page with that full character set shows only the webfont in the browser\'s rendered-fonts panel, with a screenshot attached as evidence.',
    ],
  },
  {
    key: 'SHELL-003',
    title: 'Re-derive design-token figures; guard against new hex literals',
    milestone: 'M1',
    epic: 'SHELL',
    type: 'task',
    rank: 330,
    dependsOn: [],
    goal:
      'The M1 audit (Phase 1, 2026-09-21) found the recorded hex-literal count ' +
      'did not match a fresh `rg`, and found no source for the "three known ' +
      '`.dark` bugs" claim. Replace stale figures with the command that ' +
      'produces them, and stop the literal count from growing further ' +
      '(docs/handoff.md, "Visual work" §1) without migrating the existing ones.',
    acceptance: [
      'Every token-debt figure in `CLAUDE.md` and `docs/handoff.md` is either replaced by the exact command that produces it plus that command\'s printed output today, or removed.',
      'The stale "`--brand` absent from `.dark`" premise is removed wherever it appears (the M1 audit found both tokens already present in `.dark`).',
      '`npm run check` fails on a new hex literal under `app/` or `lib/` outside an explicit allow-list (the Satori brand hexes in `lib/site.ts`, `global-error.tsx`), with no new npm dependency. It is shown failing on a planted literal and passing without it.',
    ],
  },
  {
    key: 'SHELL-004',
    title: 'Spike: `.dark` token gaps and the "three known `.dark` bugs"',
    milestone: 'M1',
    epic: 'SHELL',
    type: 'task',
    rank: 1000,
    dependsOn: [],
    goal:
      'Low-priority, blocks nothing (docs/handoff.md, "Visual work" §1). Find ' +
      'any genuine `.dark` token gap and either substantiate the "three known ' +
      'bugs" claim or strike it — it has no citation anywhere in git log, ' +
      'issues or docs as of the M1 audit.',
    acceptance: [
      'A printed diff lists every custom property defined in `:root` but not in `.dark` in `app/globals.css`. Each gap is fixed in this card if it is a missing token, or recorded as intentional.',
      'Search `git log`, issues and `docs/` for the "three known bugs" claim\'s origin. Record where it came from, or that no source exists.',
      'If sources exist, each bug is reproduced or shown fixed, and real ones become their own cards.',
      'If no source exists, the claim is struck from `docs/handoff.md` with a pointer to this card.',
    ],
    notes: 'priority:low. Ranked last deliberately — nothing else in M1 depends on it.',
  },

  // --------------------------------------------------------------- ITEM ---
  {
    key: 'ITEM-001',
    title: 'Item type contract and registry skeleton',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 50,
    dependsOn: ['OPS-003'],
    goal:
      'Define the discriminated union, the scoring result shape and the registry ' +
      'interface every item type implements. Everything else in M0 implements ' +
      'this; getting it wrong is expensive, so it ships alone.',
    acceptance: [
      '`lib/items/types.ts` defines the item union (`selection`, `selection_grid`, `ordering`, `matching`, `slots`) and the result shape `{ earned, possible, subResults[] }`, where a subResult carries its own correctness and an explanation reference.',
      'The registry interface is defined: each type module exports `parse` (unknown -> typed item, or a typed error), `score` (item + response -> result), and declares what its renderer needs. No rendering code in this card.',
      '`lib/items/index.ts` holds the registry map, typed so a missing or extra type is a compile error rather than a runtime surprise.',
      'Zod (or the existing validation approach — check what the codebase already uses before adding a dependency) parses authored JSON. Adding a new dependency is a stop-and-ask.',
      'THE ABSTRACTION TEST: a throwaway `free_text` module — parse + a score that always returns `{ earned: 0, possible: 1 }` pending LLM grading — compiles against the contract with ZERO changes to `types.ts` or the registry interface. Commit the sketch under `lib/items/__sketches__/` or delete it and show the diff in the evidence. If the contract needed changing to admit it, the contract is wrong and this card is not done.',
      '`docs/decisions/NNNN-item-type-contract.md` records the shape, why partial credit is per-subResult, and what would make us revisit it.',
      '`npm run check` exits 0. No behaviour to test yet beyond types compiling.',
    ],
    notes:
      'Partial credit is settled: 8/10 on a grid is 0.8 of that item, and the ' +
      'lesson denominator is constant because English lessons are fixed ' +
      'authored sequences. Do not reintroduce all-or-nothing scoring.',
  },
  {
    key: 'ITEM-002',
    title: 'Seeded shuffling for item presentation',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 60,
    dependsOn: ['ITEM-001'],
    goal:
      'Option order, pair order and the initial scramble are deterministic per ' +
      'learner-attempt, reusing the existing PRNG rather than inventing a second ' +
      'one.',
    acceptance: [
      'Shuffling reuses `lib/shuffleOptions.ts` (xmur3 + mulberry32). No new PRNG.',
      'The seed convention is documented and applied consistently: one seed per attempt+item, so re-rendering the same item mid-attempt does not reshuffle under the learner.',
      'For `ordering`: the presented scramble is NEVER the correct order. Test it against a 2-element item, where a naive shuffle hits the answer half the time.',
      'Tests: same seed gives the same permutation; different seeds give different permutations across a sample; the ordering guarantee holds for n=2 and n=3 over many seeds.',
      'No scoring depends on presentation order — scoring works against item identity, not position. State how this was verified.',
    ],
  },
  {
    key: 'ITEM-003',
    title: 'selection — MCQ single, MCQ multi, True/False',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 70,
    dependsOn: ['ITEM-001', 'ITEM-002'],
    goal: 'The simplest type, and the one that proves the contract is usable.',
    acceptance: [
      'Handles single-answer MCQ, multi-answer MCQ, and True/False as one type with a flag — not three types.',
      'Multi-answer scoring rule is DECIDED AND RECORDED, not assumed: all-or-nothing, or credit per correct option with a penalty for wrong ones. Whichever is chosen goes in a decision doc with the reasoning, because it changes what a learner sees.',
      'Tests cover: fully correct, fully wrong, partially correct (multi), no response, a response naming an option that does not exist, and a malformed response.',
      'A response referencing an unknown option id is rejected by `parse`/`score` rather than silently scoring zero — a client bug and a wrong answer must not look identical.',
      '`npm test` green, with the failing-case output shown for at least one deliberately broken input.',
    ],
  },
  {
    key: 'ITEM-004',
    title: 'selection_grid — N statements, one choice each',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 80,
    dependsOn: ['ITEM-003'],
    goal:
      'The inline True/False item: ten sentences, T or F against each. The first ' +
      'type where partial credit is the whole point.',
    acceptance: [
      '`possible` equals the number of rows; `earned` equals the number correct. 8 of 10 scores 0.8, not 0.',
      '`subResults` carries one entry per row, each with its row identity, correctness, and its explanation reference.',
      'A partially answered grid scores the answered rows and marks the rest incorrect — it does not throw and does not score the item as unattempted.',
      'Tests: all correct, none correct, 8/10, one row unanswered, a row referencing an unknown statement id, zero rows (must be rejected at parse, not scored as 0/0).',
      'The 0/0 case is explicitly tested. A grid with no rows dividing into the lesson total is the exact shape of bug that turns a score into NaN.',
    ],
  },
  {
    key: 'ITEM-005',
    title: 'ordering — permutation of N elements',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 90,
    dependsOn: ['ITEM-002', 'ITEM-003'],
    goal: 'Sequencing and word-order items. Drag is the affordance, not the type.',
    acceptance: [
      'Scoring rule DECIDED AND RECORDED: exact permutation, or credit per element in the correct position, or a distance metric. For A2–B1 word order, per-position credit is the likely fit — but record the choice and the reasoning, do not default silently.',
      '`subResults` identifies which positions were wrong, so the UI can mark them individually.',
      'Tests: exact match, fully reversed, one adjacent swap, a response with a duplicated element, a response missing an element, a response with an element not in the item.',
      'The duplicate and missing cases are rejected at parse — a permutation that is not a permutation is malformed input, not a wrong answer.',
    ],
  },
  {
    key: 'ITEM-011',
    title: 'Shared response-error contract for item types',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'decision',
    rank: 95,
    dependsOn: ['ITEM-003', 'ITEM-004', 'ITEM-005'],
    goal:
      'Three item types (selection, selection_grid, ordering) each throw their ' +
      'own typed response error with overlapping codes (malformed, unknown id, ' +
      'duplicate id) — the threshold docs/decisions/0008-selection-scoring.md ' +
      'named for revisiting the contract. Before matching and slots add a ' +
      'fourth and fifth ad hoc error class, decide one shared contract so a ' +
      'lesson-level caller (Σearned/Σpossible) can tell a client bug from a ' +
      'legitimate zero score with a single check.',
    acceptance: [
      'Options laid out with evidence from the three existing error classes (SelectionResponseError, SelectionGridResponseError, OrderingResponseError): (1) a shared base error class (e.g. ItemResponseError { code, itemId, itemType }) with score()\'s signature unchanged; (2) an error channel on ItemScoreResult (score() returns ok | error). Include call-site and module impact for each. Decision recorded in docs/decisions/.',
    ],
    notes:
      'type:decision — lay out the options with evidence, do not pick. This ' +
      'card changes the shared ItemTypeModule / ItemScoreResult contract every ' +
      'item-type module implements against.',
  },
  {
    key: 'ITEM-012',
    title: 'Migrate selection/selection_grid/ordering to shared ItemResponseError',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 97,
    dependsOn: ['ITEM-011'],
    goal:
      'ITEM-011 (docs/decisions/0012-item-response-errors.md) decided the ' +
      'shared error class; this card carries out the option-1 migration it ' +
      'committed to, before matching and slots (ITEM-006/007) depend on it.',
    acceptance: [
      'ItemResponseError { code, itemId, itemType } in lib/items/errors.ts; one code union: malformed, unknown_id, duplicate_id, plus too_many_selections (selection) and missing_element (ordering).',
      'selection.ts, selectionGrid.ts and ordering.ts throw it; the three module-specific classes deleted; old codes renamed, not aliased (unknown_option -> unknown_id, duplicate_selection -> duplicate_id, and any selection_grid equivalents), with their tests updated.',
      'A test proves one `instanceof ItemResponseError` check distinguishes every existing response error from a legitimate zero score.',
      '0008 and 0011 revisit notes point at 0012.',
    ],
    notes:
      'Executes the option decided in docs/decisions/0012-item-response-errors.md ' +
      '— do not relitigate the option here.',
  },
  {
    key: 'ITEM-006',
    title: 'matching — pairs, including image matching',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 100,
    dependsOn: ['ITEM-002', 'ITEM-003', 'ITEM-012'],
    goal:
      'Word-to-definition and word-to-image are one type with different ' +
      'renderers. The module knows nothing about images.',
    acceptance: [
      'Left and right sides are authored independently; an item may have unequal sides (distractors on the right with no left partner).',
      'Credit is per correct pair; `possible` equals the number of left items that have a correct partner.',
      '`subResults` identifies each left item and whether its pairing was correct.',
      'Image matching adds no field to the scoring module — the image lives in the element\'s content, and `score` never reads it. State how this was verified.',
      'Tests: all pairs correct, none, half, a left item left unpaired, two left items mapped to the same right item, a pair referencing an unknown id.',
      'The many-to-one case is decided and recorded: is mapping two words to the same definition legal input or malformed?',
    ],
  },
  {
    key: 'ITEM-007',
    title: 'slots — cloze, word insertion, drag-into-gap',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 110,
    dependsOn: ['ITEM-003', 'ITEM-012'],
    goal:
      'Three of the twelve requested functions collapse into this one type. The ' +
      'hardest of the five, because typed input means answer normalisation.',
    acceptance: [
      'One type with `input: "typed" | "drag"`. The two affordances score identically; assert this with a test that scores the same response both ways.',
      'Each gap holds a LIST of accepted answers, not one string.',
      'NORMALISATION IS DECIDED AND RECORDED — this is the substance of the card. At minimum: case sensitivity, leading/trailing whitespace, internal whitespace, curly vs straight apostrophes (a Russian keyboard and an English one do not produce the same character), and whether trailing punctuation is stripped. Each rule gets a test. Getting this wrong marks correct answers wrong, which is the single worst outcome for a beginner learner.',
      'Explicitly out of scope unless argued for: fuzzy matching, typo tolerance, stemming. A near-miss is wrong in v1, and the explanation is what softens it.',
      'Credit is per gap; `possible` equals the number of gaps.',
      'Tests: all gaps right, none, some, an empty gap, whitespace-padded input, wrong case, curly apostrophe against a straight-apostrophe answer, an answer matching the second entry in the accepted list.',
    ],
    notes:
      'Colloquiz\'s existing `lib/scoring.ts` uses exact string equality, and an ' +
      'existing Psychology question contains "$500" in `correct_answer`. Do not ' +
      'change `scoring.ts` behaviour in this card — the item registry is a ' +
      'parallel path for course items. Any change to the old scorer is its own ' +
      'card.',
  },
  {
    key: 'ITEM-008',
    title: 'Lesson scoring aggregate',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 120,
    dependsOn: ['ITEM-004', 'ITEM-005', 'ITEM-006', 'ITEM-007'],
    goal: 'Roll item results into a lesson result the progression layer can store.',
    acceptance: [
      'Lesson score is `Σearned / Σpossible` across items, with the per-item breakdown preserved.',
      'A lesson with zero items, or where every item has `possible: 0`, returns an explicit unscored result rather than dividing by zero. Test it.',
      'Rounding is decided and recorded once, here, not per surface — including what 79.5% displays as.',
      'The result shape carries everything the explanations UI needs without a second pass over the items.',
      'Tests: a mixed lesson hand-computed against an expected percentage; an all-correct lesson; an all-wrong lesson; a lesson with one unattempted item.',
      'The hand-computed case is computed BY HAND in the test as a literal, not by calling the same function the test is checking.',
    ],
  },
  {
    key: 'ITEM-009',
    title: 'Explanation resolution',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 130,
    dependsOn: ['ITEM-008'],
    goal:
      'Every mistake gets an explanation, and explanations attach at the level ' +
      'the mistake happened — per sub-response, not per item.',
    acceptance: [
      'The authored shape for explanations is defined for all five types: a grid row, an ordering position, a matching pair and a gap each carry their own explanation.',
      'A resolver maps a result\'s wrong subResults to their explanations, returning them in presentation order.',
      'A missing explanation is a PARSE-TIME failure for published content, not a runtime blank. Decide and record whether it blocks publish or only warns — and make the importer\'s behaviour match.',
      'An item-level fallback explanation is supported, so a ten-row grid need not have ten if one covers it.',
      'Tests: every wrong sub-response resolves; a correct response resolves to none; fallback used when a specific one is absent; a wrong response with no explanation anywhere behaves as decided above.',
      'THE AUTHORING COST IS WRITTEN DOWN, in the decision doc and in whatever the partner reads: a ten-row inline True/False needs up to ten explanations. This is the item type\'s real price and she must know it before designing around it.',
    ],
  },
  {
    key: 'ITEM-010',
    title: 'Dev-only item playground',
    milestone: 'M0',
    epic: 'ITEM',
    type: 'task',
    rank: 140,
    dependsOn: ['ITEM-009'],
    goal:
      'Prove the contract end-to-end by rendering one authored example of each ' +
      'type and scoring a real response. Without this, M0 ships five modules ' +
      'nobody has watched run.',
    acceptance: [
      'A dev/admin-gated route renders one example of each of the five types, accepts a response, and shows the score plus resolved explanations.',
      'NOT in `publicRoutes`, and unreachable in production by a signed-out visitor. State how that was verified, not that it is intended.',
      'Renderers are throwaway and say so in a comment — the real player is M2. This card exists to falsify the contract, not to design the UI.',
      'Composed only from classes already used in the app, per the standing rules.',
      'The five examples are committed as fixtures and reused by the M2 player\'s tests rather than re-authored.',
      'Evidence is a screenshot or a recorded interaction per type, not a description.',
    ],
  },

  // ---------------------------------------------------------------- CNT ---
  {
    key: 'CNT-001',
    title: 'Retire Colloquiz courses (code and data)',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 150,
    dependsOn: [],
    goal:
      'Remove the Colloquiz course feature and write the migration that ' +
      'deletes its data (docs/decisions/0018-alliengll-content-model.md ' +
      'Decision 1). `courses`, `course_editors`, `can_edit_course` and the ' +
      'editor-grant RPCs are kept — they are reshaped in CNT-002. Everything ' +
      'else Decision 1 marks dropped goes.',
    acceptance: [
      'Before writing the migration, a printed audit counts every reference to a course question outside the course tables: `quizzes.question_ids` elements matching the course id prefix; `results` rows on such quizzes; `quiz_history` subject derivation. Any non-zero count is resolved in the migration (and recorded) rather than left as a dangling id that breaks History.',
      'Both courses (`calculus-i` and `human-behavioral-biology`) and all their rows are deleted, with before/after row counts printed per table.',
      '`supabase/migrations/039_theory_heading_block.sql` (never applied) is deleted from the repo. The retirement migration takes number 039.',
      'The migration drops every course table, RPC and policy 0018 marks as dropped, deletes the course questions and their `questions` columns, and narrows the `visibility` CHECK. It is handed over unapplied, with the SQL to run.',
      'Quick Play is untouched (standing rule). Before and after the migration, printed output shows these results unchanged: `sampleQuestions()`; `get_subject_stats()` per subject; the `visibility=\'shared\'` question count. The `visibility=\'course\'` rows were never visible to Quick Play, so any change is a bug to explain.',
      'Removed from the app: `scripts/import-course.ts`, `lib/courseContent.ts` and `lib/theoryValidate.ts`, with their tests; the course learner and authoring routes, and `COURSES_ENABLED`; the sidebar and admin entries pointing at them.',
      'KaTeX remains wherever Colloquiz quiz questions render it. A printed `rg` shows the remaining KaTeX imports, and none of them is under a course path.',
      '`npm run check && npm test` exit 0. The vitest file count drops only by the removed suites, with before/after counts printed.',
      '`CLAUDE.md` repo map and `docs/handoff.md` no longer describe Colloquiz courses as present.',
      'The name "Alliengll" appears in no user-facing string, route segment or metadata. It is an internal name (0018).',
    ],
  },
  {
    key: 'CNT-002',
    title: 'Alliengll schema migration',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 160,
    dependsOn: ['CNT-001'],
    goal:
      'Implements 0018 Decisions 2, 4 and 6 as one migration: reshape ' +
      '`courses`, create `lessons`, `lesson_versions` and ' +
      '`course_entitlements`, write `can_read_lesson`, the RLS, the ' +
      'save/publish/free-sample RPCs, and the image bucket.',
    acceptance: [
      '`courses` has lost `access` and gained `author_id`.',
      '`lessons` and `lesson_versions` exist with the columns in 0018.',
      '`lesson_versions` has no UPDATE or DELETE path for any app role.',
      '`course_entitlements` exists, is empty, and has no grant allowing an app role to write it.',
      '`can_read_lesson` matches the 0018 definition, and is the only thing the `lesson_versions` read policy calls for non-editors.',
      '`save_lesson_version` enforces the concurrency token: saving against a stale latest-version id fails.',
      '`publish_lesson` sets `published_version_id` and `published_item_count` together.',
      '`set_lesson_free_sample` is separate from both, and neither save nor publish touches `in_free_sample`.',
      'Creating a course\'s first lesson writes `in_free_sample = true`. Every later lesson defaults to false. Nothing derives it from `ordinal`.',
      'Public storage bucket for lesson images: writes are scoped to course editors, and limits are declared in one `lib/` constant and enforced again on the bucket (the avatar precedent).',
      'Full verification protocol (this card touches entitlement and RLS), run against seeded, non-empty data with the output printed: `anon`, a signed-in non-buyer, a signed-in buyer (seeded entitlement row) and an editor; each against a free-sample lesson, a paid lesson and an unpublished draft; a 12-cell matrix, every cell matching 0018.',
      'The migration applies cleanly to a local Supabase replaying every migration from 001 (supabase start + db reset), with output printed, before it is handed over.',
      'Handed over unapplied with the SQL to run, as migration 041, after CNT-001\'s 039 and 040 (040 deletes the two retired `courses`/`course_editors` rows so this migration starts from an empty table).',
    ],
  },
  {
    key: 'CNT-003',
    title: 'Lesson document validator (lib/lessons/)',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 170,
    dependsOn: ['ITEM-001', 'ITEM-009'],
    goal:
      'The single validator for a lesson document: the Alliengll theory-block ' +
      'set with inline markup, plus practice blocks through `parseItem`.',
    acceptance: [
      'Theory block set covers at least heading, prose, example, callout, list, image and video. Its exact field shapes are recorded in a new decision file.',
      'Inline markup is limited to emphasis and English-span, and is represented structurally (not a Markdown string), so it cannot corrupt content. No Markdown parser dependency.',
      'No block type, and nothing imported by `lib/lessons/`, pulls KaTeX. This is verified by a test that inspects the module graph or by a printed `rg` over the import chain.',
      'Practice blocks are accepted only if `parseItem` accepts them. Every 0008-0017 invariant, including explanation coverage, surfaces as a lesson-level error that names the block id and field.',
      'Block ids are required and unique within a document. A duplicate is a parse error.',
      'The video block accepts only a YouTube video id, not an arbitrary URL.',
      'Tests cover: a valid mixed lesson; each rejection above; a lesson with zero practice blocks (decide and record: valid theory-only lesson, or rejected).',
    ],
  },
  {
    key: 'CNT-004',
    title: 'Lesson importer',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 300,
    dependsOn: ['CNT-002', 'CNT-003'],
    goal: 'Import an authored lesson file into a draft `lesson_versions` row, never publishing.',
    acceptance: [
      '`npx tsx scripts/import-lesson.ts <file>` validates with CNT-003 before any write. An invalid file writes nothing.',
      'Idempotent on `authored_key` for courses and lessons.',
      'Writes a new `source=\'import\'` version as a draft, and never publishes.',
      'Refuses to append over an editor save unless run with `--adopt`, and prints which lessons it skipped and why.',
      'Dry-run mode prints what would change without writing.',
    ],
  },
  {
    key: 'CNT-005',
    title: 'PDF -> lesson-document drafting step',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 310,
    dependsOn: ['CNT-003', 'CNT-007', 'CNT-008'],
    goal:
      'Draft a lesson document from a real partner PDF via an LLM pass, in ' +
      'exactly the CNT-003-validated shape (0018 Decision 3).',
    acceptance: [
      'Drafts the whole course from the PDF: one lesson per section, with C and D merged (0022 Decision 1). Level and each lesson\'s estimated minutes are taken from the PDF.',
      'Part 2\'s answers and "why" columns become per-sub-part explanations. Items with no source explanation are listed; their drafted explanations are marked as drafts.',
      'Converted paper tasks (0022 Decision 6: D, F6, F10, and any others) are marked for partner review, each with a one-line note of what changed.',
      'Open-writing tasks become `self_check` blocks with the PDF\'s model answers and checklists.',
      'Paper-only instructions are rewritten for the screen.',
      'Emits a partner QA report alongside the drafts. It lists: ambiguous items (at least F1 #4, where "came true" is defensible); internal inconsistencies (satellites "fifty" versus "sixty" years; earbuds "fifteen years" versus "since 2015"); pages missing from the file (2, 5, 24, 26-27, 38).',
      'New npm dependency (a PDF parser) is still stop-and-ask. Passing the PDF to the model directly is the alternative to weigh first.',
      'Every drafted lesson document passes the lesson validator (CNT-003 + CNT-007 extensions), or the run reports exactly which blocks failed. Drafts are written to authored/; this card writes nothing to the database (import is CNT-004).',
      'The drafting prompt and model call live under `scripts/`, and nothing reads the PDF at runtime.',
    ],
    notes: 'PDF: `authored/Future Imperfect B1+ Present Perfect vs Past Simple.pdf`.',
  },
  {
    key: 'CNT-006',
    title: 'End-to-end: the finished course through the pipeline',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 320,
    dependsOn: ['CNT-004', 'CNT-005', 'AUTH-005', 'AUTH-007'],
    goal: 'The M1 bar, demonstrated: the partner can publish a lesson without Gleb.',
    acceptance: [
      'The partner\'s finished course goes PDF -> draft -> import -> corrected in the editor -> previewed -> published, with the partner (not Gleb) doing the editing and publishing.',
      'Every lesson of that course parses and plays in preview. Printed counts of lessons and blocks are copied from output.',
      'Friction the partner hit is filed as new cards, not fixed inside this one.',
    ],
    notes: 'The "finished course" is "Future Imperfect" (B1).',
  },

  {
    key: 'CNT-007',
    title: 'Extend the lesson block set: self_check, table, two highlight marks',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 190,
    dependsOn: ['CNT-003'],
    goal:
      'Implements 0022 Decisions 2-4 in `lib/lessons/`. Records the exact ' +
      'field shapes as a "Field shapes" section appended to ' +
      'docs/decisions/0022.',
    acceptance: [
      '`self_check` is a theory-side block with a prompt, `response: \'none\' | \'short\' | \'long\'`, a required model answer, and an optional checklist of strings. It never passes through `parseItem`. A test proves it contributes nothing to the lesson aggregate (0016), and nothing to a practice-block count helper that the publish path uses for `published_item_count`.',
      '`table` has a header row, body rows and an optional caption. Every row has the same column count as the header, and a mismatch is a parse error naming the block id and row. Cells carry inline markup.',
      'Inline markup gains `mark_a` and `mark_b`. The rules for nesting them with emphasis and English-span are decided and recorded, and the tests cover them.',
      'Still KaTeX-free. The existing module-graph test covers the new files.',
      'Tests cover: a lesson using every new block and mark; each new rejection; an existing CNT-003 fixture, which still parses unchanged.',
    ],
  },
  {
    key: 'CNT-008',
    title: 'Catalog metadata: courses.level, lessons.estimated_minutes',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 200,
    dependsOn: ['CNT-002'],
    goal: 'Migration 042. Implements 0022 Decision 5.',
    acceptance: [
      '`courses.level` is `NOT NULL`, with a CHECK over A1, A2, B1, B2, C1 and C2.',
      '`lessons.estimated_minutes` is a nullable positive integer, with a CHECK that it is greater than 0.',
      'Both are readable wherever published course and lesson metadata is readable (0018 RLS), so no document read is needed.',
      'Neither is derived from content anywhere.',
      'Applies cleanly on a local Supabase replaying from 001, with output printed, before it is handed over unapplied. This card is metadata only, so no entitlement matrix is needed.',
    ],
  },

  // --------------------------------------------------------------- PLAY ---
  {
    key: 'PLAY-001',
    title: 'Lesson player: shell and theory blocks',
    milestone: 'M1',
    epic: 'PLAY',
    type: 'task',
    rank: 210,
    dependsOn: ['CNT-003', 'ITEM-008', 'ITEM-009', 'CNT-007'],
    goal:
      'The M1 player that M2 will wrap. It lives outside the Colloquiz shell ' +
      'from day one.',
    acceptance: [
      'Player components live outside `app/(main)/`, and import nothing from the Colloquiz shell, Recharts, KaTeX, or Framer Motion unless this card records why. A printed `rg` over the player\'s import graph is the evidence.',
      'Renders a lesson document block by block in authored order, parsing on read. An invalid document renders a visible author-facing error, not a crash.',
      'Every theory block renders. The English-span renders with `lang="en"`.',
      'The video block is a click-to-load facade using `youtube-nocookie.com`, so no third-party cookie is set before the learner opts in (the no-cookie-banner decision is load-bearing). The report-only CSP is extended for it.',
      'Uses tokens only: no new hex literals or palette classes. Mobile-first at 360px width.',
      'Holds a lesson-level result via `aggregateLessonScore` (0016) and explanations via `resolveExplanations` (0017). Nothing is persisted (attempt storage is M2).',
      '`self_check` renders the prompt and a response box sized to its `response` value, with the model answer hidden until the learner asks for it and the checklist ticks local and unscored. Nothing is persisted.',
      '`table` scrolls horizontally inside its own container at 360px. The page itself never scrolls horizontally.',
      '`mark_a` and `mark_b` are distinguishable without colour, and use tokens only.',
    ],
  },
  {
    key: 'PLAY-002',
    title: 'Player renderers: selection and selection_grid',
    milestone: 'M1',
    epic: 'PLAY',
    type: 'task',
    rank: 220,
    dependsOn: ['PLAY-001', 'ITEM-002', 'ITEM-003', 'ITEM-004'],
    goal:
      'Handoff\'s "item interaction design inside M1": whether the item works ' +
      'on a phone, not how it looks.',
    acceptance: [
      'Submits the response shape `selection`/`selection_grid` expect, and a malformed-response `ItemResponseError` is impossible to reach from the UI. A test drives the renderer to submission and scores the result.',
      'Presentation order comes from `lib/items/shuffle.ts`, and never affects scoring (0007).',
      'After submission, each sub-part shows correct or incorrect plus its resolved explanation.',
      'Usable on a 360px touch screen, with the interaction choices recorded in a decision file.',
      'No `ItemPlaygroundClient.tsx` code is reused. Its header marks it throwaway.',
    ],
  },
  {
    key: 'PLAY-003',
    title: 'Player renderers: ordering and matching',
    milestone: 'M1',
    epic: 'PLAY',
    type: 'task',
    rank: 230,
    dependsOn: ['PLAY-001', 'ITEM-002', 'ITEM-005', 'ITEM-006'],
    goal:
      'Handoff\'s "item interaction design inside M1": whether the item works ' +
      'on a phone, not how it looks.',
    acceptance: [
      'Submits the response shape `ordering`/`matching` expect, and a malformed-response `ItemResponseError` is impossible to reach from the UI. A test drives the renderer to submission and scores the result.',
      'Presentation order comes from `lib/items/shuffle.ts`, and never affects scoring (0007).',
      'After submission, each sub-part shows correct or incorrect plus its resolved explanation.',
      'Usable on a 360px touch screen, with the interaction choices recorded in a decision file. For drag items this covers target size, and what happens mid-drag on scroll.',
      'A drag-and-drop library is a new npm dependency: stop and ask before adding one. Native pointer events are the default assumption.',
      '`matching`: many-to-one is answerable (0013). If the renderer uses a consumable chip pool, 0013\'s revisit note is answered in the decision file.',
      'No `ItemPlaygroundClient.tsx` code is reused. Its header marks it throwaway.',
    ],
  },
  {
    key: 'PLAY-004',
    title: 'Player renderer: slots (typed and drag)',
    milestone: 'M1',
    epic: 'PLAY',
    type: 'task',
    rank: 240,
    dependsOn: ['PLAY-001', 'ITEM-007'],
    goal:
      'Handoff\'s "item interaction design inside M1": whether the item works ' +
      'on a phone, not how it looks.',
    acceptance: [
      'Submits the response shape `slots` expects, and a malformed-response `ItemResponseError` is impossible to reach from the UI. A test drives the renderer to submission and scores the result.',
      'Presentation order comes from `lib/items/shuffle.ts`, and never affects scoring (0007).',
      'After submission, each sub-part shows correct or incorrect plus its resolved explanation.',
      'Usable on a 360px touch screen, with the interaction choices recorded in a decision file. For the drag input this covers target size, and what happens mid-drag on scroll.',
      'A drag-and-drop library is a new npm dependency: stop and ask before adding one. Native pointer events are the default assumption.',
      'Typed and drag inputs score identically for the same answer (handoff), and normalisation is `lib/items/slots.ts`\'s, never re-implemented in the UI.',
      'No `ItemPlaygroundClient.tsx` code is reused. Its header marks it throwaway.',
    ],
  },
  {
    key: 'PLAY-005',
    title: 'RTL smoke tests for the PLAY-002..004 renderers',
    milestone: 'M1',
    epic: 'PLAY',
    type: 'task',
    rank: 1010,
    dependsOn: ['PLAY-002', 'PLAY-003', 'PLAY-004'],
    goal:
      'Low-priority, blocks nothing. AUTH-003 (2026-09-23) added React Testing ' +
      'Library + jsdom to this repo for the first time — the "revisit when" a ' +
      'component-rendering setup exists, named by docs/decisions/0024 Decision ' +
      '4 and 0029 Decision 3. Until now every PLAY-002..004 renderer was ' +
      'verified only through pure lib/items/*.test.ts helpers plus manual ' +
      'browser checks; the hydration mismatch and client-boundary bugs fixed ' +
      'during PLAY-001..004 (see the DndContext/SortableContext id fixes in ' +
      'recent commits) slipped through exactly that gap. A cheap smoke layer ' +
      'now that the tooling exists, not a full interaction-test rewrite.',
    acceptance: [
      'One RTL test per practice renderer (selection, selection_grid, ordering, matching, slots) that mounts it inside `LessonPlayer` with a real fixture (reuse `lib/items/__fixtures__/playgroundExamples.ts`, same precedent AUTH-003\'s tests set) and asserts it renders without throwing.',
      'At least one interaction per renderer reaches `onScore`/`scoreItem` — e.g. selecting an option, submitting an order — proving the renderer is wired to real scoring, not just that it paints.',
      'Uses the `editor` vitest project (docs/decisions/0036) or a renamed equivalent; no new test-runner config beyond what AUTH-003 already added.',
      'Does not replace the existing pure `lib/items/*.test.ts` coverage or the 360px Playwright-viewport checks recorded in 0029 Decision 3/4 — this is additive, a rendering smoke layer only.',
    ],
    notes: 'priority:low. Proposed 2026-09-23 during AUTH-003/004/005 review, not blocking any open card.',
  },

  // --------------------------------------------------------------- AUTH ---
  {
    key: 'AUTH-001',
    title: 'Authoring: courses and lesson list',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 250,
    dependsOn: ['CNT-002', 'CNT-008'],
    goal: 'The minimum screen set to manage courses and their lesson lists.',
    acceptance: [
      'An editor can create a course (slug, title, description), and publish and unpublish it.',
      'The lesson list supports create, rename, edit description, reorder, and archive. No hard delete, because purchasers keep access to what they bought.',
      'The free-sample toggle is its own explicit control, calling `set_lesson_free_sample`.',
      'Course editor delegation works through the existing grant/revoke RPCs.',
      'English-only chrome, composed from existing admin components and classes.',
      "Course level can be edited (required) and each lesson's estimated minutes can be edited.",
      'Creating a lesson generates its slug from the title at creation time; the slug is immutable afterward (docs/decisions/0023 — the importer matches re-imports on it).',
    ],
  },
  {
    key: 'AUTH-002',
    title: 'Lesson editor: block list and theory-block forms',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 260,
    dependsOn: ['AUTH-001', 'CNT-003', 'CNT-007'],
    goal: 'The theory half of the block editor.',
    acceptance: [
      'Add, edit, delete and reorder blocks. Every theory block type has a form, and no raw JSON is ever shown to the author.',
      'Inline emphasis and English-span can be applied without typing markup. A rich-text editor library is a new npm dependency: stop and ask. A minimal in-house control over the structural markup is the default assumption.',
      'Save runs the CNT-003 validator in the server route before the RPC. Errors render next to the field they name.',
      'A stale-token save shows "changed elsewhere, reload" and never silently overwrites.',
      'Version history is listed, and any version can be restored as a new draft.',
      "Forms exist for `self_check` and `table`. `mark_a` and `mark_b` are applied the same way as emphasis, without typing markup.",
    ],
  },
  {
    key: 'AUTH-003',
    title: 'Lesson editor: practice-block forms for the five item types',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 270,
    dependsOn: ['AUTH-002'],
    goal: 'The practice half of the block editor.',
    acceptance: [
      'A form for each of `selection`, `selection_grid`, `ordering`, `matching` and `slots`, including `slots`\' `input: \'typed\' | \'drag\'`.',
      'Per-sub-part explanation fields plus the item-level fallback. The form makes the cost visible: for example, "10 rows: add 10 explanations, or 1 fallback" (0017 Decision 5).',
      'Every 0008-0017 parse rejection is reachable from the form and shown in place. There is one test per item type that submits an invalid form and asserts the rendered error.',
    ],
  },
  {
    key: 'AUTH-004',
    title: 'Image upload for theory and matching blocks',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 280,
    dependsOn: ['CNT-002', 'AUTH-002'],
    goal: 'Image upload into the CNT-002 bucket, mirroring the avatar-upload precedent.',
    acceptance: [
      'Upload into the CNT-002 bucket from the image theory block and from image matching.',
      'Limits are stated before the picker opens, and enforced client-side and on the bucket.',
      'Objects are stored as `<course_id>/<uuid>.<ext>` (no URL reuse, no cache-busting). Replacing an image deletes the old object only after the new one is saved.',
      'Alt text is required on every image.',
    ],
  },
  {
    key: 'AUTH-005',
    title: 'Preview and publish',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 290,
    dependsOn: ['AUTH-002', 'PLAY-001'],
    goal:
      'Preview through the real player, and a publish action that cannot ' +
      'diverge from what was previewed.',
    acceptance: [
      'Preview renders the current draft version through the real player (PLAY-001..004), not a separate preview renderer and not sessionStorage.',
      'Publish publishes exactly the version previewed. If a newer draft was saved since preview opened, publish refuses.',
      'After publishing, the learner-visible version is unchanged by further draft edits until the next publish. This is demonstrated on a seeded lesson.',
      'The editor shows whether a lesson has unpublished changes.',
    ],
    notes:
      'Full acceptance coverage of the "real player" requirement depends on ' +
      'PLAY-002..004 as well as PLAY-001; those may still be in progress when ' +
      'this card starts, in which case preview covers whichever renderers ' +
      'exist and the gap is named, not hidden.',
  },
  {
    key: 'AUTH-006',
    title: 'Sweep orphaned lesson-image uploads',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 1020,
    dependsOn: ['AUTH-004'],
    goal:
      'Low-priority, blocks nothing. AUTH-004/docs/decisions/0037 deliberately ' +
      'defers deleting a replaced lesson image until the SAVE that replaces it ' +
      'succeeds, so an image uploaded during an edit that is never saved (tab ' +
      'closed, navigated away, CNT-003 rejected the block) becomes an orphan ' +
      'object in the `lesson-images` bucket — nothing ever references it and ' +
      'nothing ever deletes it. Accepted as a stray-file cost at the time, not ' +
      'a correctness bug, but unbounded over time without a sweep.',
    acceptance: [
      'A script (or scheduled job) lists every object in the `lesson-images` bucket and every image URL actually referenced by any `lesson_versions.document` (theory image blocks and matching image content), and reports objects in the bucket that are referenced by none.',
      'Deletion is a separate, explicit step from the report — the first run is read-only, printed output only, so the report can be sanity-checked against real data before anything is deleted.',
      'Run manually first against seeded/real data with output printed; only scheduled once that output looks correct.',
    ],
    notes: 'priority:low. Proposed 2026-09-23 during AUTH-004 review, not blocking any open card.',
  },
  {
    key: 'AUTH-007',
    title: 'Open course authoring to delegated editors',
    milestone: 'M1',
    epic: 'AUTH',
    type: 'task',
    rank: 315,
    dependsOn: ['AUTH-005'],
    goal:
      'A course_editors delegate (non-admin) can open, edit, preview and ' +
      'publish the lessons of the courses they were granted, from the app — ' +
      'the precondition for CNT-006\'s "the partner (not Gleb) doing the ' +
      'editing and publishing".',
    acceptance: [
      '/app/admin/courses, /app/admin/courses/[id], .../lessons/[lessonId] and .../lessons/[lessonId]/preview admit an admin or a can_edit_course editor of that course; anyone else gets the existing Forbidden screen.',
      'Page-level access is decided by the SQL function can_edit_course (rpc), not re-implemented in TypeScript.',
      'A non-admin editor\'s course list shows only courses they hold a course_editors row for — verified while at least one published course they do NOT edit exists.',
      'A non-admin editor sees no "New course" button and no Editors (grant/revoke) section; everything else on the course page, including the free-sample toggle, archive and publish/unpublish, stays available.',
      'The sidebar shows a "Course editing" section with a Courses link to non-admin editors; admins keep Courses under Admin. Recorded in docs/ui-decisions.md.',
      'No migration, no RPC change, no new npm dependency.',
      'Decision recorded as docs/decisions/0041-*.md, reopening 0025 Decision 1.',
    ],
    notes:
      'Plan settled in chat on 2026-09-24 — see the AUTH-007 work prompt. ' +
      '044 is applied; 2 course_editors rows exist (added after 040).',
  },

  // ---------------------------------------------------------- M1, misc ---
  {
    key: 'SHELL-013',
    title: '`/` → `/app` redirect becomes temporary (307)',
    milestone: 'M1',
    epic: 'SHELL',
    type: 'task',
    rank: 145,
    dependsOn: [],
    goal:
      'next.config.ts redirects() currently sends `/` to `/app` with ' +
      '`permanent: true` (a 308) — SHELL-001\'s Colloquiz-under-/app move. M2 ' +
      'needs `/` to eventually serve the English landing; a 308 is cached by ' +
      'browsers and some in-app browsers well past the point the redirect ' +
      'entry is removed, so it has to stop being permanent before any M2 card ' +
      'starts building toward a public `/`. Found during the M2 scoping audit, ' +
      '2026-09-24 — not something any draft M2 card was pointed at.',
    acceptance: [
      'The `/` entry in next.config.ts redirects() has `permanent: false`, and only that entry — every other entry in movedSegments keeps permanent: true.',
      '`curl -I /` against a local `next start` shows `307`, not `308`.',
    ],
    notes:
      'SHELL-010 owns removing this redirect entirely once the English ' +
      'landing is real content, not a stub — see SHELL-010\'s acceptance.',
  },
  {
    key: 'OPS-011',
    title: 'Board tooling accepts a milestone-less card (INFRA)',
    milestone: 'M1',
    epic: 'OPS',
    type: 'task',
    rank: 146,
    dependsOn: [],
    goal:
      'INFRA cards sit outside the M0-M4 milestones by design (see INFRA-001 ' +
      'etc.), but bootstrap-board.mjs, board-status.mjs and next-card.mjs were ' +
      'all written assuming every card.milestone resolves to one of M0-M4. ' +
      'board-status.mjs crashes outright the moment a milestone-less card ' +
      'exists in CARDS; bootstrap-board.mjs would pass a literal "undefined" ' +
      'milestone title to gh. Both found during the M2 scoping audit, ' +
      '2026-09-24. Fix before Phase 4 bootstraps INFRA-001.',
    acceptance: [
      'bootstrap-board.mjs omits `--milestone` entirely (in both the issue-create and issue-edit gh calls) when card.milestone is falsy, instead of passing the literal string "undefined".',
      'board-status.mjs renders a milestone-less card\'s MILESTONE column as `—` instead of throwing. Reproduce the crash first against a synthetic milestone-less card (`card.milestone.length` at the column-width calculation throws `Cannot read properties of undefined`), then show it fixed.',
      'A unit test against next-card.mjs\'s exported decide() proves a milestone-less synthetic record is never returned as a pick, for any set of other records — this confirms the existing M0-M4-only matching in activeMilestoneKey already excludes it by construction, so the test is a proof, not new picking logic.',
      '`node scripts/board/bootstrap-board.mjs --dry-run` against the real INFRA-001 card (once it exists in CARDS) prints a WOULD CREATE line with no milestone, and board-status.mjs lists it without crashing.',
    ],
  },
  {
    key: 'CNT-010',
    title: 'Transliterate lesson slugs; editable until first publish',
    milestone: 'M1',
    epic: 'CNT',
    type: 'task',
    rank: 147,
    dependsOn: [],
    goal:
      'create_lesson\'s slug step (migration 044 line 229) and its client ' +
      'mirror lib/lessonSlug.ts are both ASCII-only ([^a-zA-Z0-9]+ / ' +
      '[^a-z0-9]+), so a Cyrillic-only title — the norm for this audience, ' +
      'not the exception (docs/handoff.md) — collapses to the empty-title ' +
      'fallback "lesson", deduped only by creation order into ' +
      'lesson/lesson-2/lesson-3/…: the same "URL encodes position, not ' +
      'content" failure docs/handoff.md names for ordinal-derived free ' +
      'samples, reached through slug-collision suffixing instead. Separately, ' +
      'EditLessonDialog lets a title be renamed freely with the slug ' +
      'immutable underneath (0023) and never shown, so a placeholder working ' +
      'title\'s slug can silently outlive the real title. Found during ' +
      'SHELL-005 (docs/decisions/0044 addendum, 2026-09-26); this card is the ' +
      'proposed fix, not done inline there.',
    acceptance: [
      'Slug generation (Cyrillic -> Latin transliteration table) lives in lib/ only, no new npm dependency. The RPC no longer slugifies a title itself — it validates the lib-generated slug against ^[a-z0-9]+(-[a-z0-9]+)*$ and does the within-course collision suffixing; it never derives a slug from p_title.',
      'Test: the two titles from the 0044 finding ("Прошедшее время: вопросы" and "Прошедшее время 2: вопросы") produce meaningful, distinct, non-fallback slugs — printed in the test output, not just asserted non-equal.',
      'The slug stays editable (subject to the existing per-course uniqueness check) until the lesson has EVER been published, and is enforced frozen in the RPC after — not only in the UI. Unpublishing or archiving a previously-published lesson does not unfreeze it.',
      'EditLessonDialog shows the lesson\'s current slug: editable while unfrozen, read-only once frozen, so a rename\'s (mis)match with the URL is visible either way.',
      'courses.slug checked for the same ASCII-stripping problem. (Preliminary read: create_course takes p_slug as author-supplied text — see CoursesListView.tsx\'s manual "slug-like-this" field — with no slugify step, so it looks unaffected; this card confirms that and fixes it too if the check finds otherwise, and says which either way.)',
      'A migration (written, not applied) does a one-time re-slug of every existing lesson through the new transliteration step — safe because no lesson is publicly shared yet (SHELL-005) — and prints each row\'s slug before and after.',
    ],
  },

  // ------------------------------------------------------ M2 (Alliengll) ---
  {
    key: 'OPS-006',
    title: 'Route budget guard: cold-load JS bytes',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2000,
    dependsOn: [],
    goal:
      'Next 16 removed the `First Load JS`/`size` columns from `next build` ' +
      'output ("we found these to be inaccurate in server-driven ' +
      'architectures using React Server Components... both our Turbopack and ' +
      'Webpack implementations had issues" — Next 16 upgrade guide, ' +
      'node_modules/next/dist/docs/01-app/02-guides/upgrading/version-16.md). ' +
      'Every M2 English-route budget in docs/handoff.md\'s Performance ' +
      'boundary depends on a printed number; this card builds the ' +
      'replacement measurement before any card needs to cite it, and ' +
      'baselines the smallest route that exists today, since no route ' +
      'currently prints any size at all to compare against.',
    acceptance: [
      'Playwright is added as a new devDependency — approved 2026-09-24 (owner) specifically for this card; record the decision in docs/decisions/ when this card is actually worked.',
      '`npm run budget` starts the production server (`next start`) and, per a configured list of routes, loads each with headless Chromium in a fresh, cache-disabled browser context, sums the compressed byte size of every script resource actually downloaded, and prints `route | KB | budget`.',
      'A route whose navigation fails (non-2xx response, timeout, a page error) is a hard failure for that route, not a 0 KB pass — demonstrated by pointing the guard at a route that 500s and showing it exits non-zero, not silently green.',
      'Exits non-zero when any route exceeds its configured budget. Kept out of `npm run check` (a full server boot is slow); added to CLAUDE.md\'s command list as its own `npm run budget`.',
      'Accepts a base-URL override (env var or CLI arg) so OPS-010\'s launch rehearsal can point it at the deployed production URL instead of local `next start`, without a second tool.',
      'Baselines `/login` — the smallest route that exists today per the phase-1 audit (no route currently prints any size). Its cold-load KB is printed and recorded as the floor any English route budget starts from.',
      'Forbidden-package check is separate from the byte-budget run: an ESLint `no-restricted-imports` rule, added via `overrides` scoped to `app/(english)/**` and `app/components/lesson-player/**`, denying imports of recharts, katex, framer-motion, @supabase/ssr. Runs inside `npm run check`, shown failing on a planted import and passing without it.',
      'Demonstrated failing once on a deliberately lowered budget number for an existing route, then passing at the real budget. Both outputs printed.',
    ],
    notes:
      'docs/handoff.md\'s Performance boundary section already cites this ' +
      'card by name for the replacement wording (2026-09-24 delta).',
  },
  {
    key: 'SHELL-006',
    title: 'The English surface gets its own root layout (or doesn\'t)',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'decision',
    rank: 2010,
    dependsOn: ['OPS-006'],
    goal:
      'Route groups can define multiple root layouts, each with its own ' +
      '<html> (confirmed against the installed docs, not memory: ' +
      'node_modules/next/dist/docs/.../layout.md and .../route-groups.md). ' +
      'Decide whether the English surface takes one, and settle every ' +
      'consequence that decision has for app-root-singular files before ' +
      'SHELL-007 builds on top of it.',
    acceptance: [
      'Evidence: `npm run budget` output for a stub English route under (a) the shared root layout and (b) its own root layout. Both printed — not a next build table, which Next 16 no longer produces (see OPS-006).',
      'The case for (b): `<html lang="ru">`, no ThemeProvider or katex CSS unless the English surface wants them. The only known cost is a full page reload crossing root layouts, confirmed in route-groups.md — accepted per settled input 7 (Colloquiz reached only through a footer link).',
      'not-found: app/not-found.tsx and app/global-not-found.js are both app-root-singular files, not per-route-group. Decide between keeping app/not-found.tsx (shared, generic copy) or adopting global-not-found.js (experimental, needs `experimental.globalNotFound` in next.config.ts) — the case for it is exactly "multiple root layouts, so there\'s no single layout to compose a global 404 from" (Next docs, not-found.md). Record which, and why.',
      'global-error.tsx has no per-root-layout equivalent at all — it stays a single shared file regardless of which option wins, and "replaces the root layout... when active" (Next docs, error.md). State this as a known constraint, not something SHELL-007 discovers later.',
      'opengraph-image.tsx and the icon files (icon.tsx, apple-icon.tsx) ARE per-route-segment conventions (confirmed, opengraph-image.md) — each root group can carry its own; state this so SHELL-009 doesn\'t re-derive it.',
      'Which root layout (auth) and (legal) sit under is decided and stated explicitly — today both inherit the single shared app/layout.tsx.',
      'Sentry\'s client init (instrumentation-client.ts) is a genuinely global Next instrumentation hook, not something app/layout.tsx opts into — its cost is measured as part of the OPS-006 stub-route baseline, and whether/how (or whether at all) it can be scoped away from English routes is decided here, not assumed solved by giving English its own layout.',
      'Records the cold-load KB budget for each English route kind (landing, course page, lesson) as this card\'s output, per docs/handoff.md\'s Performance boundary.',
    ],
  },
  {
    key: 'OPS-012',
    title: 'Remove Sentry',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2025,
    dependsOn: [],
    goal:
      'docs/decisions/0046 (SHELL-006): Sentry has never been wired to a ' +
      'monitored destination anyone acts on, so its ongoing cost — bundle ' +
      'bytes on every route including every future English route, a CSP ' +
      'connect-src allowance, and the lib/sentryScrub.ts PII-scrubbing ' +
      'surface that has to be kept correct — is being paid for no realized ' +
      'benefit. Owner-approved dependency removal.',
    acceptance: [
      'instrumentation-client.ts, the server/edge Sentry init (sentry.server.config.ts, sentry.edge.config.ts), instrumentation.ts\'s register() call into them, and next.config.ts\'s Sentry wrapper are removed.',
      'Sentry calls in app/(main)/error.tsx and any other error boundary are removed; the boundaries keep their existing user-facing behavior otherwise.',
      'lib/sentryScrub.ts and lib/sentryScrub.test.ts are deleted — nothing else imports it (confirmed with rg before deleting).',
      'The CSP connect-src entry for Sentry ingest (next.config.ts headers()) is removed.',
      'The @sentry/nextjs dependency is removed from package.json; NEXT_PUBLIC_SENTRY_DSN and any other Sentry env var references are removed from .env.example and deployment config notes.',
      'docs/release/legal/subprocessors.md and privacy-policy.md are updated in the same commit to drop Sentry as a subprocessor/data recipient.',
      'Evidence: `npm run budget` on /login before and after the removal, printed, showing the byte delta. `rg -i sentry` finds nothing outside git history. `npm run check && npm test` green.',
    ],
  },
  {
    key: 'OPS-013',
    title: 'Guard against cross-route commons-chunk leaks into the English surface',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2041,
    dependsOn: ['SHELL-007'],
    goal:
      'OPS-012 (issue #118) found that a throwaway English-shaped stub route ' +
      'shipped ~5.17 KB of lucide-react\'s shared Icon base component despite ' +
      'importing nothing from lucide-react — confirmed by grepping the built ' +
      '.next/static/chunks/*.js, not inferred from size. Turbopack\'s own ' +
      'commons-chunk splitting shares popular-enough pieces of a dependency ' +
      'across the whole build regardless of per-route need, which is a leak ' +
      'OPS-006\'s no-restricted-imports ESLint rule cannot see — that rule only ' +
      'catches an explicit import statement in app/(english)/**, not a shared ' +
      'chunk assembled by the bundler. Ranked after SHELL-007 because the real ' +
      'chunk graph — and therefore what actually leaks — changes once the ' +
      'English route group is built for real instead of measured against a ' +
      'one-page stub.',
    acceptance: [
      'First check, before building anything: does app/components/lesson-player/** (or anything else a real English route renders) already import lucide-react? If yes, state that the base Icon component reaching English routes is then EXPECTED, not a leak, and narrow this card\'s remaining scope accordingly rather than treating it as still open.',
      'npm run budget is extended to also scan each configured route\'s actual shipped chunks for forbidden-package content signatures (recharts, katex, framer-motion, @supabase/ssr — the same list OPS-006\'s no-restricted-imports rule names) and fail the run on a hit, catching commons-chunk leakage that rule cannot see. Demonstrated failing once on a deliberately reintroduced signature, then passing without it — both outputs printed.',
      'The stub (or, once it exists, a real English route) is re-measured after SHELL-007 lands, and the run records whether unrelated Colloquiz-only commits still move the English floor — docs/decisions/0046\'s addendum (253.0 KB → 229.28 KB, drift unrelated to Sentry, issue #118) is the reference precedent for what "drift" looks like here.',
      'Findings and any config change (e.g. tuning Turbopack\'s chunk-splitting for app/(english)/**, or accepting a small leak as noise) are recorded in a decision file — a type:decision card is opened instead if the right fix is not obvious from this card\'s own findings.',
    ],
  },
  {
    key: 'OPS-014',
    title: 'Reconcile backlog.mjs with live board',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2091,
    dependsOn: [],
    goal:
      'PLAY-011 (#116) found bootstrap-board.mjs --dry-run reporting a real ' +
      'WOULD UPDATE for PLAY-007 (#96, already Done) — backlog.mjs and the ' +
      'live issue have drifted (title/labels/milestone) outside any run this ' +
      'session made. A --dry-run pass only prints a boolean per field ' +
      '(title:true/false etc.), not what the actual difference is, so fixing ' +
      'the drift means guessing at the diff by hand today.',
    acceptance: [
      'bootstrap-board.mjs gains a diff-only mode (e.g. --diff) that prints, per card, the field-level differences between backlog.mjs and the live issue (title/body/labels/milestone) without writing anything — a read-only counterpart to --dry-run\'s WOULD CREATE/UPDATE lines, showing the actual diff content, not just a boolean per field.',
      'Run against the live board; the diff is non-empty and includes PLAY-007 (#96).',
      'backlog.mjs is corrected so the diff drops to zero for every Done issue.',
      'node scripts/board/bootstrap-board.mjs --dry-run reports 0 updates outside newly-added cards after the fix (print the run).',
    ],
  },
  {
    key: 'OPS-015',
    title: 'Scheduled cleanup for insert-only rate-limit log tables',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2092,
    dependsOn: [],
    goal:
      'ANON-006\'s privilege review (docs/decisions/0066) found ' +
      '`pending_claims_creation_log` has no cleanup at all — every create ' +
      'attempt inserts a row and nothing ever deletes one, so it grows ' +
      'unbounded. Checking the two existing insert-only rate-limit logs ' +
      '(`feedback`\'s rate-limit trigger, 026; `account_export_log`, 038) ' +
      'found the same gap in both — this is not new to ANON-006, it is a ' +
      'shape all three tables share and none of them has a sweep for. ' +
      '(`pending_claims` itself is separately lazy-swept by 049\'s own ' +
      'create RPC; only the three *_log tables are unaddressed.) ' +
      'OPS-008 (migration 051, docs/decisions/0069) added a fourth: ' +
      '`funnel_events_creation_log`. Unlike the other three, its writer ' +
      '(record_funnel_event) already prunes rows past the 1-hour window on ' +
      'every call — the IP address it holds must never outlive the ' +
      'rate-limit window it serves (0069 Decision 4), so this one can\'t ' +
      'wait for a scheduled sweep the way the other three do. It belongs in ' +
      'this card\'s report anyway, as a check that the inline prune is ' +
      'actually holding steady near zero over time, not as a table that ' +
      'needs the same deletion step the other three are missing.',
    acceptance: [
      'A script (or scheduled job), modelled on AUTH-006\'s report-first shape, prints per-table row counts and age distribution for `pending_claims_creation_log`, and the feedback/account-export rate-limit log tables\' rows past their own rate-limit window (1 hour in all three).',
      'The same report also covers `funnel_events_creation_log` — expected near-zero at all times given its inline prune (051); a nonzero steady count is a signal that prune is broken, not something this card\'s own deletion step needs to fix.',
      'Deletion is a separate, explicit step from the report — the first run is read-only, printed output only, so real row counts can be sanity-checked before anything is deleted. Applies to the three tables with no existing cleanup; funnel_events_creation_log needs no deletion step of its own.',
      'Run manually first against real data with output printed; only scheduled once that output looks correct.',
    ],
    notes: 'priority:low. Proposed 2026-09-27 during ANON-006 (#121) privilege review, not blocking any open card. Scope widened 2026-09-27 during OPS-008 to also report on funnel_events_creation_log (docs/decisions/0069).',
  },
  {
    key: 'OPS-016',
    title: 'Privacy policy housekeeping: error-monitoring text and version/date',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2202,
    dependsOn: [],
    goal:
      'docs/release/legal/privacy-policy.md still describes an error-monitoring service (the paragraph ' +
      'after the funnel-events one, and the section 7 "Error reports" retention row), although Sentry was ' +
      'removed in OPS-012 (0046/0047). Its section 13 promises a new version number and date with every ' +
      'change, but OPS-008, OPS-009 and ANON-009 all changed the policy without bumping "Version 1.0 · ' +
      'Last updated 2026-09-26".',
    acceptance: [
      'Every mention of error monitoring is removed or matches what the code does. `rg -i "sentry|error.monitor|error report" docs/release/legal` printed before and after; subprocessors.md checked the same way.',
      'Version and Last-updated date bumped. A decision records whether every future policy edit bumps them, written where the next session editing the policy will see it.',
      '/privacy renders: HTTP 200 and the changed text present.',
    ],
    notes: 'Proposed in #135.',
  },
  {
    key: 'OPS-017',
    title: 'Budget guard rebuilds (or refuses) a stale .next',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2211,
    dependsOn: [],
    goal:
      'scripts/budget.ts\'s header says it builds "if `.next` is missing or stale", but buildIfNeeded() ' +
      'only checks that .next/BUILD_ID exists. Found in SHELL-019 (#140): a run after a source change ' +
      'silently reused the previous build and printed the baseline figure (178.0 KB on /) for code that, ' +
      'rebuilt from scratch, measured 241.3 KB (docs/decisions/0086). Any before/after comparison that ' +
      'does not `rm -rf .next` first can report "no change" for a change it never measured.',
    acceptance: [
      'Reproduce first: on the current code, change a file under app/ that alters a route\'s client JS, run `npm run budget` without deleting .next, and show the printed figure did not move.',
      'After the fix, the same sequence either measures the changed code (the figure moves) or refuses to run with a message naming the stale build. Which of the two is recorded as a decision, with the staleness rule it uses.',
      'The `--url` path (OPS-010, an already-running server) is unaffected: it builds nothing and checks nothing about .next.',
      'The header comment matches what the code does.',
    ],
    notes: 'priority:low. Proposed in #140 (SHELL-019). Until it lands, every budget figure in a decision file should come from a fresh `rm -rf .next` build.',
  },
  {
    key: 'SHELL-014',
    title: 'Colloquiz gets its own root layout',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2030,
    dependsOn: ['OPS-012'],
    goal:
      'docs/decisions/0046 (SHELL-006): the English surface gets its own ' +
      'root layout, which means no shared app/layout.tsx can remain — ' +
      'Colloquiz moves into its own root group ' +
      '(e.g. app/(colloquiz)/layout.tsx wrapping (main), (auth), (legal)) ' +
      'with zero behavior change. URLs are unchanged; this is a pure move.',
    acceptance: [
      'app/layout.tsx\'s content (ThemeProvider, Geist Sans + Geist Mono, Analytics, SpeedInsights, katex CSS, metadata) moves to a new Colloquiz root layout wrapping (main), (auth) and (legal). No top-level app/layout.tsx remains (per Next docs, layout.md: a top-level root layout is optional once multiple root layouts exist via route groups).',
      'app/not-found.tsx becomes the Colloquiz root\'s not-found.tsx (or is moved accordingly per SHELL-006\'s not-found decision); app/global-error.tsx stays a single shared file per docs/decisions/0046.',
      'app/icon.tsx, apple-icon.tsx and opengraph-image.tsx are confirmed still correct at their current location (per-route-segment, not tied to a root layout — docs/decisions/0046) or moved if the audit says otherwise.',
      'Evidence: /login and /app budget within noise of their pre-move numbers (npm run budget, before and after, both printed). Manual smoke of /app, /login, /privacy and a duel page. Theme toggle still works.',
    ],
  },
  {
    key: 'SHELL-005',
    title: 'English URL scheme and the public-path rule',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'decision',
    rank: 2020,
    dependsOn: [],
    goal:
      'Telegram posts link directly to a course or a lesson (settled input ' +
      '2), so the URL shape has to be decided before any public route exists ' +
      'to link to.',
    acceptance: [
      'Choice recorded between /c/[course]/[lesson] and /courses/[course]/[lesson], and whether a lesson slug is unique per course — lessons.slug is already unique PER COURSE, not globally (migration 043), so a cross-course-unique scheme would need a second key.',
      'proxy.ts\'s exact-match publicRoutes (today: /terms, /privacy, /subprocessors, /robots.txt — proxy.ts:47) is replaced by a prefix rule admitting the chosen English path shape, unauthenticated.',
      'Decides whether an anonymous English request skips the Supabase session refresh in proxy.ts (server latency only — no client JS either way, since the session refresh already happens server-side before any response).',
      'URLs are stated to never change when a lesson is reordered — lessons.ordinal carries no uniqueness constraint and is explicitly display-order-only (migration 041 comment), so the chosen scheme must key off something that doesn\'t move, i.e. slug.',
    ],
  },
  {
    key: 'ANON-001',
    title: 'Attempt storage and the anonymous→account migration',
    milestone: 'M2',
    epic: 'ANON',
    type: 'decision',
    rank: 2030,
    dependsOn: [],
    goal:
      'Progress lives in the in-app browser\'s localStorage (Instagram or ' +
      'Telegram). The email-confirmation link usually opens in the system ' +
      'browser, whose storage is empty — "migrate after registration" can ' +
      'find nothing there. Redesigned 2026-09-24 (owner) for confirmations ' +
      'ON at launch: the hosted project has them OFF today only temporarily.',
    acceptance: [
      'Compares exactly two options — (b) a claim token carried in emailRedirectTo, vs (c) Supabase anonymous users created lazily at lesson end, kept off the critical path. Option (a) ("upload local attempts when the signup form is submitted") is dropped: with confirmations ON there is no live, confirmed session at the moment the form submits, so nothing proves the anonymous attempts belong to the not-yet-real account.',
      'Settles the attempt record shape, keyed (lesson_version_id, block_id) per 0018.',
      'Settles that client-computed scores are accepted (0018: answer keys ship to the client; there is no English leaderboard), with the server capping earned at possible.',
      'Settles how "best score" behaves across republished versions.',
    ],
    notes:
      'Hosted project\'s "Confirm email" is OFF today and will be ON at ' +
      'launch (owner, 2026-09-24) — design for ON. ANON-004\'s cross-browser ' +
      'test and OPS-010\'s launch rehearsal both depend on this being real.',
  },
  {
    key: 'SHELL-007',
    title: 'English route group, layout and Russian strings module',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2040,
    dependsOn: ['SHELL-005', 'SHELL-006', 'SHELL-014'],
    goal:
      'The route group SHELL-005/SHELL-006 decided, built for real, with no ' +
      'Colloquiz weight riding along.',
    acceptance: [
      'app/(english)/ exists with its own root layout per docs/decisions/0046: <html lang="ru">, Geist Sans, globals.css, <SpeedInsights/>. No ThemeProvider, Geist Mono, <Analytics/> or katex CSS. Dark mode via a small inline script reading prefers-color-scheme, no toggle.',
      'experimental.globalNotFound is enabled and app/global-not-found.tsx is Russian-first with a link to `/`, per docs/decisions/0046. Each root layout also has its own in-segment not-found.tsx for notFound() calls.',
      'proxy.ts lets its paths through anonymously per SHELL-005\'s prefix rule.',
      'All learner-facing chrome strings live in one module (e.g. lib/alliengll/copy.ts), in Russian — landing, catalogue, course page, player buttons, completion screen, signup offer (docs/handoff.md, Audience and language, 2026-09-24 delta). Nothing selects a locale.',
      'A route under it renders with no Supabase session and no @supabase/ssr in its client chunks — verified in the actual build output, not asserted.',
      'Cold-load KB budget printed via `npm run budget` (OPS-006), including <SpeedInsights/>\'s bytes — re-measured for real, not copied from SHELL-006\'s stub figure.',
    ],
  },
  {
    key: 'CNT-009',
    title: 'Catalogue fields: course cover and short summary',
    milestone: 'M2',
    epic: 'CNT',
    type: 'task',
    rank: 2050,
    dependsOn: [],
    goal:
      'The catalogue is course cards — cover, title, short summary (owner, ' +
      '2026-09-24) — and neither field exists on `courses` today (confirmed ' +
      'against migrations 041-045: only author_id, level and slug were ' +
      'added/kept; description stays the long-form text on the course page).',
    acceptance: [
      'A migration (written, not applied) adds a cover-image reference and a short summary to courses.',
      'Decided inside the card and recorded in a decision file: the column names; whether a published course requires a cover (NOT NULL at publish, like level in 042) or falls back to a placeholder; which bucket covers live in (reuse lesson-images or a new one).',
      'Anonymous read of the new columns is verified on a seeded published course, and a draft course\'s fields stay invisible to anon — checked against seeded rows in both states, not an empty table.',
    ],
  },
  {
    key: 'AUTH-008',
    title: 'Authoring: edit summary, description and cover',
    milestone: 'M2',
    epic: 'AUTH',
    type: 'task',
    rank: 2060,
    dependsOn: ['CNT-009', 'AUTH-004'],
    goal:
      'The partner can set a course\'s summary, long description and cover ' +
      'from the authoring UI, and replace the cover. Today\'s CourseDetailView ' +
      'edits only title, description and level (confirmed by reading the ' +
      'component) — summary and cover are net-new fields with no editor.',
    acceptance: [
      'The partner can set a course\'s summary, long description and cover from the authoring UI, and replace the cover.',
      'Upload reuses the AUTH-004 path, limits and deferred-deletion rule (0037).',
      'The editor shows the catalogue card as it will render.',
    ],
    notes:
      'Renamed from a draft "AUTH-007" — AUTH-007 was already taken by the ' +
      '2026-09-24 "Open course authoring to delegated editors" card (closed) ' +
      'before this card was drafted. Renaming avoids bootstrap-board.mjs\'s ' +
      'title-prefix matching silently overwriting that closed issue.',
  },
  {
    key: 'PLAY-008',
    title: 'Per-sub-part explanations: result + "Why?" in place, numbered sub-parts',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2061,
    dependsOn: [],
    goal:
      'After submitting, the learner reads each explanation next to the sub-part it explains, instead of ' +
      'matching a list of red text below the exercise back to a statement (partner review note 3).',
    acceptance: [
      'The block-level explanation list in LessonPlayer.tsx (lines 107-111, text-destructive-text) is removed; explanations reach renderers through the practiceRenderer slot, keyed by subResultId (0009, 0017).',
      'After submission each sub-part shows its result and, when it has an explanation, a "Why?" control that expands the explanation directly beneath that sub-part and collapses it again. Collapsed by default.',
      'STOP AND ASK before implementing: resolveExplanations (lib/items/explanations.ts:117-120) returns explanations for WRONG sub-parts only. Authored explanations like "Real. Edison did believe this…" are useful on a correct answer too. Showing "Why?" on correct sub-parts changes that lib contract and revisits 0017 — present the change and its test impact, Gleb decides.',
      'Applies to every renderer with sub-parts: selection_grid rows, matching rows, ordering elements, slots gaps, and selection options where 0029 Decision 2 marks per-option.',
      'Explanation text uses a neutral existing token, not destructive-*. The incorrect state stays signalled by the existing row tint and ✗/✓ marker, never by colour alone.',
      'selection_grid rows and matching rows are visibly numbered 1, 2, 3 … in display order. Evidence this matters: the self_check after a-predictions (future-imperfect.json:111) asks about "items 1, 4 and 7", which today point at nothing. selection_grid rows are not shuffled (SelectionGridRenderer.tsx:15), so display order = authored order = the numbers the content uses; confirm the same for matching rows before numbering them.',
      'The disclosure is a real <button> with aria-expanded and a 44px target (0029 Decision 4 precedent).',
      'Recorded in docs/ui-decisions.md in the same commit; a decision file covers how explanations enter the renderer contract.',
      'State how PLAY-007\'s end-of-lesson explanation review will read explanations after this change.',
    ],
    notes: 'PLAY-002/003/004 acceptance already asked for "each sub-part shows correct or incorrect plus its resolved explanation"; the block-level list under-delivered on that.',
  },
  {
    key: 'PLAY-009',
    title: 'Ordering: numbered positions, grip handle as the only pointer control',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2062,
    dependsOn: [],
    goal: 'One way to reorder instead of three (grip, ▲, ▼), with visible positions (partner review note 2).',
    acceptance: [
      'Each row shows its current position number (1, 2, 3 …), updating as rows move. Numbers are positions, not authored ids — ordering display is shuffled (lib/items/ordering.ts, 0007).',
      'The ▲/▼ move buttons are removed; the existing grip handle stays as the drag affordance.',
      'Keyboard reordering still works through the existing KeyboardSensor + sortableKeyboardCoordinates (useLessonPlayerSensors.ts): focus the handle, pick up, move, drop, with a visible focus state. Verified by an RTL test driving the keyboard path, not by inspection.',
      'Touch: the 200ms press-and-hold activation (TouchSensor delay) is now the only touch path — a short visible hint tells the learner to hold and drag.',
      'Decision file supersedes 0030 Decision 1 and the part of 0032 that keeps the move buttons as the fallback; both get a "Superseded in part by" note.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-010',
    title: 'Matching layout for long answers and parallel columns',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'decision',
    rank: 2063,
    dependsOn: [],
    goal:
      'Decide how matching shows long right-side content and whether rows and bank sit side by side ' +
      '(partner review notes 1 and 4), knowing what 0039 was protecting.',
    acceptance: [
      'Starting fact (confirmed from the partner\'s screenshot): the answer slot is min-h-11 w-28 (MatchingRenderer.tsx:228). A long placed answer ("Pair 4", future-imperfect.json:944) wraps to one or two words per line and grows the row vertically — so 0039 Decision 1\'s "row height never moves" already fails for long content. Say so in the decision; don\'t defend a guarantee that doesn\'t hold.',
      'Evidence: the longest right-side text across the 10 matching items in future-imperfect.json, printed; which items are "long-answer" (Pair 2-4, converted from written tasks) and which are short (expression ↔ meaning).',
      'Width constraint: LessonPlayer caps the whole player at max-w-xl (LessonPlayer.tsx:93). Two columns inside ~576px, and whether that cap should change for practice blocks, is part of this decision — not something to discover during implementation.',
      'Options laid out with trade-offs, at least: (a) the placed answer moves under the left content at full row width; (b) two columns — rows left, bank right — from a breakpoint up, current stacked layout below it (vs 0039 Decision 5); (c) layout chosen per item by content length; (d) a combination.',
      'State the tension between the two notes: parallel columns narrow long answers further, so note 4\'s fix can make note 1 worse.',
      'Gleb makes the call; the chosen option becomes a task card.',
    ],
  },
  {
    key: 'PLAY-011',
    title: 'Categorisation presentation for many-to-one matching',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'decision',
    rank: 2064,
    dependsOn: ['PLAY-010'],
    goal:
      '"Sort into categories" items should look like sorting into visible groups, not like another ' +
      '"Tap to match" (partner review note 5; example g1-sort in future-imperfect.json: 4 predictions → 3 categories).',
    acceptance: [
      'Evidence: count the matching items in the course file that are categorisations (few right elements, many-to-one); printed, not estimated.',
      'Options laid out, at least: (i) the renderer infers a bucket layout from the payload shape; (ii) an explicit authored presentation hint on the matching payload (parse change in lib/items/matching.ts; validator, importer and PracticeItemForm must carry it; scoring unchanged); (iii) a new item type (a new item type is a stop-and-ask per CLAUDE.md).',
      'For the bucket layout: category areas always visible; a statement placed into an area appears inside it; tap-to-place alternative to drag; how 0039 Decision 2\'s reusable-bank reasoning maps when categories are the targets.',
      'Gleb makes the call; the chosen option becomes a task card.',
    ],
  },
  {
    key: 'PLAY-011a',
    title: 'Matching presentation field, contract only',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2065,
    dependsOn: ['PLAY-011'],
    goal:
      'docs/decisions/0060: an optional presentation: "pairs" | "sort" hint on matching\'s payload, ' +
      'defaulting to "pairs", scoring untouched — the schema/pipeline half of the categorisation decision.',
    acceptance: [
      'MatchingPayloadSchema accepts an optional presentation: "pairs" | "sort" that defaults to "pairs". Tests: omitted -> "pairs", valid values parse, an invalid value is rejected, and "sort" with fewer than 2 right elements is rejected.',
      'score() output is byte-identical for the same pairs under either presentation (test).',
      'The field is carried through the validator, import-lesson.ts and PracticeItemForm. It round-trips through import -> stored JSON -> editor -> save (show the evidence).',
      'The import/validate warning (a matching item with some right element reused by 2+ pairs and no presentation field) fires on f5-sort/g1-sort without the field, and stays silent once presentation is set to either value — an explicit "pairs" is how an author silences it on a legitimate many-to-one item (0013). Show a run where a reused-right item with "pairs" set emits no warning, and a run where it stays silent on all 8 ordinary matching items in future-imperfect.json (non-empty run printed).',
      'f5-sort and g1-sort in future-imperfect.json carry "presentation": "sort".',
      'No rendering change: MatchingRenderer ignores the field.',
    ],
  },
  {
    key: 'PLAY-011b',
    title: 'Bucket renderer for presentation: "sort"',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2066,
    dependsOn: ['PLAY-011a'],
    goal:
      'The rendering half of docs/decisions/0060: matching items authored with presentation: "sort" ' +
      'look like sorting into visible groups, not "tap to match" (partner review note 5).',
    acceptance: [
      'Layout: category buckets are always visible and act as the drop targets, above or beside a pool of unplaced statements. A placed statement renders inside its bucket, grouped with the other statements there. Buckets grow with their contents rather than having a fixed height, since f5-sort puts 4 in one bucket. On narrow widths they stack vertically, with no horizontal scroll.',
      'Interaction: a statement can be dragged into a bucket, moved to another bucket, or returned to the pool. The tap/keyboard flow is select a statement, then select a bucket; selecting a bucket first does nothing. This mirrors the existing row/bank tap fallback.',
      'Topology (inverts 0039 Decision 2, cite it): categories never close, disable or filter, while statements are used up one placement at a time. Every placement, including the last statement, still offers every category, so elimination doesn\'t return.',
      'Feedback: a per-statement correct/incorrect mark on the statement where the learner put it. In review, a wrong statement stays in the learner\'s bucket with a note naming the correct one. It is NOT moved, because moving it hides what the learner chose.',
      'Stored answer shape unchanged: still the same left->right mapping score() consumes today, with identical subResults for the same placements (test).',
      'No new npm dependency; npm run budget for the lesson player route stays within its budget (print before/after).',
      'Components and classes come only from existing app/components/ and token colours, with no new hex values (npm run check hex guard). A docs/ui-decisions.md entry is added in the same commit.',
      '"pairs" rendering is unchanged (show b-match-1 before and after).',
    ],
  },
  {
    key: 'PLAY-012',
    title: 'Per-type code-splitting for practice renderers',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2062,
    dependsOn: ['PLAY-006'],
    goal:
      'practiceRenderer (app/components/lesson-player/practice/index.tsx) statically imports all five ' +
      'renderers unconditionally, so every lesson pays for dnd-kit and all five renderers regardless of ' +
      'which item types its own document uses — found and measured while itemizing PLAY-006\'s budget ' +
      '(docs/decisions/0056, 0057). Scope is settled by 0057: per-type code-splitting only, not ' +
      'near-viewport deferral, which was prototyped and measured WORSE on the real free-sample lesson ' +
      '(its practice block already sits above the fold).',
    acceptance: [
      'practiceRenderer dispatches to a lazy import per item type actually present in the parsed document — not a blanket next/dynamic on the whole practice slot (docs/decisions/0057 measured that backfiring).',
      'Evidence is a FRESH `npm run budget` run against /courses/future-imperfect/true-or-false taken AFTER the real code-split lands — not the renderer-stripping prototype 0057 used to estimate the saving. The printed number includes whatever dynamic-import loader overhead the real implementation adds, and clears the 260 KB target for real. The run also states which item type(s) this lesson contains (selection_grid only, per 0057 — confirm this still holds).',
      '260 KB is scoped (docs/decisions/0057): it is the reel entry point\'s budget — a course\'s FIRST FREE lesson — not a budget for every lesson. A second scripts/budget.ts route is added for a drag-heavy seeded lesson (future-imperfect\'s applied-practice: matching + ordering + selection, 25 blocks) with its OWN regression budget, set to that lesson\'s measured POST-SPLIT size plus a stated headroom (not 260 KB, and not left unbudgeted) — so a future regression on the drag-heavy path is caught even though it will never clear 260 KB itself.',
      'The drag-heavy seeded lesson (applied-practice) still renders and scores correctly with the split code loaded on demand — matching, ordering and selection items all exercised.',
    ],
  },
  {
    key: 'PLAY-006',
    title: 'Public lesson page',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2070,
    dependsOn: ['SHELL-007', 'CNT-010'],
    goal:
      'The first genuinely public read path — anonymous, no session, ' +
      'entitlement-gated by can_read_lesson (migration 041).',
    acceptance: [
      'The server reads the published version with the anon key and no session. attemptId is generated on the server (0029).',
      'A free lesson opens the player. An unpublished lesson returns 404. An invalid stored document shows a visible author error, not a crash.',
      'A paid lesson without entitlement renders nothing playable. In M2 this is a plain "not available" state; the real preview screen is M3.',
      'Full protocol, because this is the first public read path. Seed a free lesson, a paid lesson, a draft lesson and one entitlement row, then check anon, signed-in and entitled callers against each. Every result is printed — a check against empty tables is a failure.',
      'Cold-load KB budget printed via `npm run budget`.',
    ],
  },
  {
    key: 'PLAY-007',
    title: 'Lesson completion screen',
    milestone: 'M2',
    epic: 'PLAY',
    type: 'task',
    rank: 2080,
    dependsOn: ['PLAY-006'],
    goal:
      'Closes the loop after a lesson without ever reading as a failure ' +
      '(handoff: scoring principles).',
    acceptance: [
      'Shows the lesson score and the explanation review, plus a link to the next lesson (by ordinal, never forced).',
      'Has a slot for the registration offer (ANON-004).',
      'Nothing on it blocks, and nothing says "failed".',
      'Russian chrome, from the shared strings module (SHELL-007).',
      'The "next lesson" link is an in-app navigation, not a full page load — so a practice renderer whose chunk isn\'t loaded yet (PLAY-012/0057\'s per-type `next/dynamic`, all currently `ssr:true` with no `loading` fallback) could flash blank on arrival if its chunk isn\'t already fetched. Either (a) give the affected `dynamic()` calls a height-reserving `loading` fallback, or (b) verify — on a throttled network, with the result printed — that Next\'s `<Link>` prefetch already fetches the next lesson\'s renderer chunk(s) before the tap, so there is nothing to reserve space for. Record which option was taken, and why, in docs/decisions/0057.',
    ],
  },
  {
    key: 'SHELL-008',
    title: 'Course page (the target of a catalogue card)',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2090,
    dependsOn: ['SHELL-007', 'CNT-009'],
    goal: 'The page a catalogue card opens into.',
    acceptance: [
      'Shows the cover, title, level and long description.',
      'Lesson list: title, description, item count, estimated_minutes, and the learner\'s best score where one exists.',
      'One tap from this page to the first free lesson. No locks and no forced order.',
      'Course progress is the two numbers as text (lessons attempted / total; average over attempted lessons only), never blended into one (docs/handoff.md, Scoring and progress).',
      'Cold-load KB budget printed via `npm run budget`.',
    ],
  },
  {
    key: 'SHELL-012',
    title: 'English is the default surface; Colloquiz behind a footer link',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2100,
    dependsOn: ['SHELL-007'],
    goal:
      'Settled input 7 (owner, 2026-09-24): Colloquiz is reachable only ' +
      'through a footer link; signed-in users land on / after login, not ' +
      '/app. This card verifies the REDIRECT LOGIC only — that every login, ' +
      'signup, OAuth-callback and email-confirm path is configured to send a ' +
      'signed-in user to /. Whether a real, live English surface actually sits ' +
      'at / in production is a separate claim: `/` still 307-redirects to ' +
      '/app until SHELL-010 removes that redirect entirely once the landing ' +
      'is real content. That end-to-end, on-production confirmation belongs ' +
      'to OPS-010\'s launch rehearsal, not this card — otherwise this card ' +
      'would transitively depend on the partner\'s landing-page copy (SHELL-010\'s ' +
      'own external dependency), inverting the section B/C/D build order.',
    acceptance: [
      'The English surface has its own lightweight navigation. AppSidebar, NotificationBell and DuelRealtime never appear in any English route (checked with rg against the English route group\'s imports, and in the build chunks).',
      'A footer link is the only way from the English surface to /app.',
      'Every redirect target found in the phase-1 audit (proxy.ts:66-85: unauthenticated bounce, signed-in-on-auth-route bounce, stray-code forwarding) is reviewed against the SHELL-005/SHELL-007 English paths and updated to send a signed-in user to / — verified against a build with SHELL-013\'s temporary redirect disabled locally, since production `/` still redirects to /app until SHELL-010.',
      'Existing Colloquiz entry points (duel invites, notifications, share links) still go to /app.',
      'Production confirmation that a signed-in user actually lands on live English content at / is explicitly OUT of this card\'s acceptance — it is OPS-010\'s job.',
    ],
  },
  {
    key: 'ANON-002',
    title: 'localStorage attempt store (lib/)',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2110,
    dependsOn: ['ANON-001'],
    goal: 'The client-side half of whatever ANON-001 decides.',
    acceptance: [
      'A versioned schema, as decided in ANON-001 (0048).',
      'Keeps the best score and never lowers a visible number.',
      'Never throws: when storage is unavailable or full, it falls back to memory. Tested under lib/, including an unparseable and an old-version payload.',
      'Each stored attempt carries a client-generated UUID, unique, for idempotent upload (0048 Decision 3).',
      'Uploads local attempts through the ANON-003 record RPC whenever an authenticated Supabase session exists in the browser (0048 Decision 1 — the default path: covers OAuth, a same-browser email confirmation, and any later login on a browser still holding unsynced attempts), then clears local storage on success.',
    ],
  },
  {
    key: 'ANON-003',
    title: 'lesson_attempts table and record RPC',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2120,
    dependsOn: ['ANON-001'],
    goal:
      'The server-side attempt record. Neither lib/accountExport.ts (covers ' +
      'profiles, results, user_achievements, group_members, get_my_duels()) ' +
      'nor lib/accountDelete.ts covers this table today — confirmed by ' +
      'reading both, phase-1 audit.',
    acceptance: [
      'Migration written, not applied. The RPC is SECURITY DEFINER, checks can_read_lesson for each attempt, and caps earned at possible.',
      'The RPC enforces the client-attempt-UUID uniqueness from ANON-002, so a duplicate upload is a no-op rather than a second row or an error.',
      'The RPC is callable both from a live authenticated session\'s direct upload (ANON-002\'s default path) and from ANON-006\'s claim callback — it is the only writer of lesson_attempts either way; pending_claims never writes the table directly (0048 Decision 2).',
      'The table is added to account export and account deletion. Full protocol, on seeded rows: export contains them, and deletion removes/anonymises them per the existing docs/adr/0002 pattern.',
    ],
  },
  {
    key: 'ANON-006',
    title: 'pending_claims: cross-browser claim mechanism',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2125,
    dependsOn: ['ANON-003'],
    goal:
      'The cross-browser half of 0048\'s mechanism: the email-confirmation ' +
      'link normally opens in the system browser, whose localStorage is ' +
      'empty, so the local attempts have to travel through the server via a ' +
      'claim token rather than through storage.',
    acceptance: [
      'pending_claims migration (written, not applied): hashed 128-bit random token, ~7-day expiry, a payload size cap, per-IP rate limit on creation.',
      'Unauthenticated create endpoint, called at signup submission: writes the local attempts payload keyed by the token, and returns the token for emailRedirectTo. The create path deletes already-expired pending_claims rows before inserting (lazy sweep — 0048 Decision 7; no cron).',
      'Authenticated claim endpoint, called from the confirmation callback: looks up the token, feeds its attempts through the ANON-003 record RPC (never writes lesson_attempts directly), and consumes the row so it cannot be claimed twice.',
      'Full protocol, on seeded data: a valid claim succeeds once; a replayed token is a no-op; an expired token is refused; an oversized payload is refused; the rate limit trips; a claimed attempt for a lesson the account cannot read is rejected by the record RPC, not silently accepted. Every result printed.',
    ],
  },
  {
    key: 'ANON-004',
    title: 'Registration offer and progress migration',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2130,
    dependsOn: ['ANON-002', 'ANON-003', 'ANON-006', 'PLAY-007', 'SHELL-012'],
    goal: 'The conversion moment — after value has been delivered, not before.',
    acceptance: [
      'Shown after a completed lesson, never before one.',
      'The signup form on the English surface is in Russian and returns to the lesson.',
      'At submission, calls ANON-006\'s create endpoint with the local attempts and threads the returned token through emailRedirectTo (0048 Decision 2); on the confirmation callback, calls ANON-006\'s claim endpoint. Demonstrated end to end in the cross-browser case, WITH EMAIL CONFIRMATION ON: play in browser A, confirm the email in browser B, and the attempts are visible in B. The hosted project has confirmations OFF today (temporary) — this test runs against a local build with `enable_confirmations = true` set in supabase/config.toml for the run, not the current hosted default.',
      'OAuth buttons are hidden, or come with a warning, inside in-app browsers. Google rejects OAuth in embedded webviews; this is verified on a device in OPS-007, not assumed.',
    ],
  },
  {
    key: 'ANON-007',
    title: 'Remove unused /api/pending-claims/claim route',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2135,
    dependsOn: ['ANON-004'],
    goal:
      'ANON-004\'s pre-push review (docs/decisions/0068 Decision 4) found ' +
      'the confirmation callback calls claim_pending_claim directly rather ' +
      'than round-tripping through ANON-006\'s authenticated claim endpoint ' +
      '(app/api/pending-claims/claim/route.ts) — the only caller that route ' +
      'was ever built for. `rg -n "pending-claims/claim|pending_claims/claim"` ' +
      'finds nothing but the route\'s own doc comment referencing itself.',
    acceptance: [
      'app/api/pending-claims/claim/route.ts is deleted.',
      '`rg -n "pending-claims/claim|pending_claims/claim"` shows no references anywhere in the repo.',
      '`npm run check && npm test` both green.',
    ],
  },
  {
    key: 'ANON-008',
    title: 'Sweep pending_claims_creation_log IPs after the rate-limit window',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2137,
    dependsOn: [],
    goal:
      '049 inserts caller IPs into pending_claims_creation_log for ' +
      'rate-limiting, but no migration ever deletes from it (`rg "DELETE ' +
      'FROM pending_claims_creation_log" supabase/migrations` — no hits). ' +
      '051:217 sweeps its equivalent log (funnel_events_creation_log) after ' +
      'a 1-hour window on every call to record_funnel_event; 049 never did ' +
      'the same for create_pending_claim.',
    acceptance: [
      'New migration 052_* re-emits create_pending_claim with `DELETE FROM pending_claims_creation_log WHERE created_at <= NOW() - INTERVAL \'1 hour\';` alongside the existing lazy sweep of pending_claims itself, mirroring 051:217, plus a one-off purge of rows already older than 1 hour.',
      'Migration written and handed over with the SQL to run; not applied.',
    ],
    notes: 'Proposed 2026-09-27 during OPS-009 (legal copy review). Narrower and faster than OPS-015 (which reports on this same table\'s cleanup gap as part of a generic scheduled sweep across all four rate-limit log tables) — this fixes only pending_claims_creation_log inline, the same way 051 already fixes funnel_events_creation_log; OPS-015 still stands for the other two (feedback, account_export_log).',
  },
  {
    key: 'ANON-009',
    title: 'Acquisition: record which course and channel a learner signed up from',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2208,
    dependsOn: ['ANON-004', 'OPS-008'],
    goal:
      'The partner needs to see which free course each registered learner ' +
      'came from (partner spec 2026-10-06; owner pulled it into M2 on ' +
      '2026-10-07 because it is the only part of that spec that loses data ' +
      'if it lands after launch). The signup paths already carry what is ' +
      'needed: /auth/confirm (token_hash branch) and /auth/callback ' +
      '(new-account branch) receive `next` and the tab\'s funnel `source`, ' +
      'and already record a server-side `signup` event (0069). But ' +
      'funnel_events has no user id by design (051), so nothing ties a ' +
      'channel or a course to an account. Record both once, at the signup ' +
      'moment. The admin view that reads them is M3.',
    acceptance: [
      'Storage is a NEW table keyed by user_id (PK, FK profiles ON DELETE CASCADE) with course_id (FK courses ON DELETE SET NULL), source (same CHECK as funnel_events.source) and created_at. It is NOT columns on profiles: profiles rows are readable by tutors (006 "profiles: linked read"), group co-members (014) and admins (027). RLS on, owner-read only; no INSERT/UPDATE/DELETE grant — written only by a SECURITY DEFINER RPC that uses auth.uid().',
      'Write-once: the RPC inserts ON CONFLICT (user_id) DO NOTHING. A second call never changes the row — shown on a seeded user, printing the row before and after a second call.',
      'The course is resolved on the server from the `next` path (`/courses/<courseSlug>/...`) to a PUBLISHED course, never from a client-supplied id. Any other path (`/`, `/app/...`, an unpublished or unknown slug, garbage) gives course_id NULL. The path parser is a pure lib/ function under vitest: course path, lesson path, trailing slash, query string, `/app/...`, encoded input and `//evil`-style input.',
      'Written from both genuine-signup branches: /auth/confirm token_hash (including the cross-browser confirmation) and /auth/callback new-account. Never written on an ordinary sign-in by an existing user. A failed write never blocks or alters the redirect (same posture as recordServerFunnelEvent).',
      'source = null (GPC/DNT opt-out, or a path that does not thread a source) → no row at all, per 0069. Covered by a test.',
      'FULL PROTOCOL on seeded rows: the owner reads their own row; another signed-in user, a group co-member of the owner, a tutor linked to the owner and anon each read zero rows; a direct INSERT/UPDATE from an authenticated session is denied. Every result printed. A check against an empty table is a failure.',
      'Account export includes the row and account deletion removes it, shown on a seeded account (precedent: lesson_attempts, 0064).',
      'docs/release/legal/privacy-policy.md says, in the same commit, that the course and channel a learner signed up from are stored with their account, why, and that GPC/DNT prevents it (OPS-008 precedent: a new category of data means a privacy change in the same commit).',
      'Migration written as 053_*, handed over with the SQL to run, not applied. After the owner applies it: one email signup from a lesson completion confirmed in a different browser, and one OAuth signup, each with its resulting row printed. Plus the count of existing accounts with no row (not backfilled).',
      '`npm run check && npm test` exit 0. `npm run budget` before and after printed; no English route moves (the change is server-side).',
    ],
    notes: 'Attribution is the signup moment, not the first-ever visit; a first-visit model would need a cross-session identifier, which 0069 rules out. No backfill. Out of scope: the admin stats view (M3), Telegram sign-in (M3; it will reuse /auth/callback and so inherit this write), and M3\'s sign-in prompt on lessons the partner does not mark open (partner, 2026-10-07: after sign-in the learner returns to that same lesson, so `next` is the lesson path and the course resolves through this same parser). Spec: claude/partner-spec-cohort-course.md §4.7 in the claude.ai project.',
  },
  {
    key: 'ANON-013',
    title: 'Anonymous lesson attempts are stored locally and migrate at signup',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2150,
    dependsOn: [],
    goal:
      'docs/handoff.md ("Audience and language"): "progress lives in localStorage until registration, ' +
      'then migrates." The pieces exist: the local attempt store (lib/lessonPlayer/attemptStore.ts, ' +
      'ANON-002), the cross-browser stash (RegistrationOffer stashLocalAttempts -> /api/pending-claims -> ' +
      '/auth/confirm claim, ANON-006/ANON-004) and the same-browser mount-time flush (LessonPlayer ' +
      'recordSignedInAttempt, 0068 Decision 6). But LessonPlayer.tsx:196 returns before ' +
      'attemptStore.record() unless the learner is already signed in, and that is the only `.record(` ' +
      'call in app/ and lib/ (4edf65a, ANON-005). So an anonymous learner\'s attempts never reach ' +
      'localStorage and both migration paths upload nothing. Measured in ANON-009\'s OAuth test ' +
      '(2026-10-07, #135): a learner who answered every exercise of ' +
      'auth003-smoke-test/one-of-each-item-type and signed up with Google had 0 lesson_attempts and no ' +
      'new pending_claims row.',
    acceptance: [
      'An anonymous learner\'s scored block is written to the local attempt store, with no network call and no @supabase/ssr chunk loaded on that path; the signed-in path is unchanged. A LessonPlayer test covers it and fails on the current code.',
      'Same browser, OAuth: an anonymous learner answers a free lesson, signs up from the signup offer and lands back with every attempt as a lesson_attempts row; the course page shows the lesson as attempted with its best score. Rows printed.',
      'Cross-browser email (confirmation ON, local stack): the pending_claims stash carries the attempts and /auth/confirm\'s claim turns them into lesson_attempts rows. Rows printed.',
      'The decision file records why ANON-004/ANON-005\'s verification did not catch this, read from their closing comments. Suspected pattern (a hypothesis until confirmed): a check that passed on a seeded or empty store.',
      '`npm run check && npm test` exit 0. `npm run budget` before and after for the lesson routes; the anonymous path ships no new chunk.',
    ],
    notes: 'Found during ANON-009\'s OAuth test (#135 evidence comment). Blocks OPS-010. Out of scope: whether the lesson should show the just-finished result after the signup redirect (it re-renders empty today); raise it as its own card if the course page\'s best score is not enough.',
  },
  {
    key: 'ANON-014',
    title: 'Attribute signups that start from the landing "Log in" link',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2209,
    dependsOn: ['ANON-009'],
    goal:
      'ANON-009 records the signup course and channel only when the signup redirect threads `source`. ' +
      'AuthScreen threads neither value: its email signup passes a bare /auth/confirm as emailRedirectTo ' +
      '(app/(colloquiz)/(auth)/AuthScreen.tsx:261) and its OAuth callback carries `next` only, never ' +
      '`source` (:294-296). The landing header\'s "Log in" (app/(english)/LandingHeader.tsx:36) leads ' +
      'there, so a learner who registers that way gets no signup_acquisitions row.',
    acceptance: [
      'A signup that starts from the English surface\'s login entry point threads `source` (getCurrentFunnelSource(), null under GPC/DNT) and `next` into both the email and OAuth redirects. Colloquiz-only signups are unaffected.',
      'Tests: from that entry point, email and OAuth reach /auth/confirm and /auth/callback with the source; a GPC/DNT visitor sends none.',
      'One signup per method from the landing link, each with its signup_acquisitions row printed (email needs confirmation ON).',
      'Hypothesis from #135\'s audit, confirmed or refuted with a printed redirect chain: AuthScreen\'s email confirmation unwraps `next` to a bare /auth/confirm and ends at /login?error=confirm_expired.',
    ],
    notes: 'Proposed in #135. Interacts with SHELL-019, which decides what the English header shows a signed-in learner.',
  },
  {
    key: 'ANON-015',
    title: 'Signup offer works when browser storage is blocked',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2204,
    dependsOn: [],
    goal:
      'Hypothesis from #135\'s audit, unverified: getCurrentFunnelSource() (lib/funnelSource.ts:96-106) ' +
      'reads window.sessionStorage, and RegistrationOffer.tsx calls it inside the signup handlers\' try ' +
      'blocks (buildEmailRedirectTo, handleOAuth). If storage access throws (storage blocked), the signup ' +
      'would fail with the generic error instead of only losing the source.',
    acceptance: [
      'Reproduce first: a test, or a real browser with storage blocked, shows whether signUp / signInWithOAuth is reached when sessionStorage throws. If it does not reproduce, close the card with that evidence.',
      'If it reproduces: the signup proceeds with source = null (no acquisition row, per 0069/0081), covered by a test that fails on the current code.',
      'The same check for the local attempt store reads and writes that ANON-013 adds to the anonymous lesson path.',
    ],
    notes: 'Proposed in #135.',
  },
  {
    key: 'ANON-005',
    title: 'Signed-in learners record attempts directly',
    milestone: 'M2',
    epic: 'ANON',
    type: 'task',
    rank: 2140,
    dependsOn: ['ANON-003', 'PLAY-006'],
    goal: 'The steady-state path once ANON-004 has converted someone.',
    acceptance: [
      'A signed-in learner\'s completed lesson writes a lesson_attempts row, and the course page shows their best score from the server.',
    ],
  },
  {
    key: 'SHELL-009',
    title: 'Per-page share metadata (OG) for Telegram',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2150,
    dependsOn: ['SHELL-008', 'CNT-009'],
    goal:
      'Telegram renders rich link previews (settled input 2), so per-page OG ' +
      'metadata is a real feature here, not polish.',
    acceptance: [
      'Course and lesson pages carry a Russian title, a description and the course cover as the OG image — built as opengraph-image.tsx files scoped to the relevant route segment (confirmed per-segment in SHELL-006\'s audit), not the single app-root file.',
      'A real Telegram post of each URL type shows a rich preview (screenshot attached).',
      'If app/robots.ts\'s blanket disallow (app/robots.ts:11-18) blocks the preview fetcher, the card says so with evidence and proposes the smallest fix as a separate card — this was flagged unknown in the phase-1 audit and is exactly what this card tests empirically.',
    ],
  },
  {
    key: 'SHELL-016',
    title: 'Exempt TelegramBot from robots.txt\'s blanket disallow',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2152,
    dependsOn: ['SHELL-009'],
    goal:
      'SHELL-009 confirmed (docs/decisions/0065; third-party documentation of ' +
      'TelegramBot\'s crawler behaviour, not a first-party Telegram statement ' +
      'or a live-deployment observation) that app/robots.ts\'s blanket ' +
      '`User-agent: * / Disallow: /` blocks Telegram\'s own link-preview ' +
      'fetcher, not just search engines — so no course or lesson URL shared ' +
      'in Telegram gets a rich preview today.',
    acceptance: [
      'app/robots.ts serves an additional `User-agent: TelegramBot` / `Disallow:` rule block alongside the existing `User-agent: * / Disallow: /` rule — the documented syntax for exempting one named agent from a blanket disallow.',
      'The site-wide "public but unlisted, not indexed" 1.0 decision (DoR) stays intact for every other crawler: no other User-agent gets an exemption, and /robots.txt output is pasted showing both rule blocks.',
    ],
  },
  {
    key: 'SHELL-017',
    title: 'Verify OG previews in Telegram on production',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2154,
    dependsOn: ['SHELL-016'],
    goal:
      'SHELL-009 (docs/decisions/0065) implemented and locally verified ' +
      'per-page OG metadata for course/lesson pages, but its own acceptance ' +
      'line 2 — a real Telegram post showing a rich preview, screenshot ' +
      'attached — could not be closed from that session: it needs a ' +
      'publicly reachable URL, which needs a deployed build containing ' +
      'commit e62f10d, and at least one published course (neither existed ' +
      'at the time). This card is that deferred verification, once both ' +
      'preconditions are real, run against production, not a preview URL.',
    acceptance: [
      'A real Telegram post of each URL type shows a rich preview (screenshot attached).',
      'og:image fetched over https from the production origin (screenshot of the Telegram preview for one course URL and one lesson URL).',
    ],
  },
  {
    key: 'OPS-007',
    title: 'Spike: devices inside the Instagram and Telegram in-app browsers',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2160,
    dependsOn: ['PLAY-006'],
    goal:
      'Real-device verification of every in-app-browser assumption this ' +
      'backlog makes. Deliberately run in TWO PASSES, not gated by a formal ' +
      'dependsOn edge on ANON-004: OPS-007\'s OAuth-in-webview finding is an ' +
      'INPUT to ANON-004\'s "hide or warn" decision, so OPS-007 has to start ' +
      'before ANON-004 exists — but one of its own rows (the signup → ' +
      'confirm round trip) needs ANON-004\'s actual signup form to test ' +
      'against. A dependsOn: [\'ANON-004\'] edge would block the whole card, ' +
      'including the part ANON-004 is waiting on — so instead that row is a ' +
      'named partial, closed in a second pass on this same card rather than a ' +
      'hidden or circular dependency.',
    acceptance: [
      'First pass (before ANON-004): the matrix covers iOS and Android × Instagram and Telegram for every item type, with dnd-kit drag against page scrolling; inline inputs with the on-screen keyboard; whether localStorage survives closing and reopening the in-app browser; whether the OAuth buttons work against a bare Supabase OAuth link (no signup flow needed for this row — it does not require ANON-004 to exist).',
      'NAMED PARTIAL, second pass (after ANON-004 ships): the signup → email-confirm round trip, with confirmations ON (per ANON-001), re-run against ANON-004\'s real form. Left explicitly unchecked when this card first closes; completed as a follow-up on this same card, not a new one, and not silently skipped.',
      'Recorded as a table in a decision file, one row per matrix cell plus the named partial. Every failure becomes a proposed card.',
    ],
    notes: 'ANON-004\'s last acceptance row depends on this card\'s OAuth-in-webview finding.',
  },
  {
    key: 'OPS-008',
    title: 'Minimal funnel events',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2170,
    dependsOn: ['SHELL-007'],
    goal: 'Minimal funnel analytics are in M2 (settled input 3).',
    acceptance: [
      'Record the choice inside the card: a first-party events table through a route handler, or Vercel custom events (check the plan they require).',
      'Four events: landing view, lesson start, lesson complete, signup. Each records its source (utm_source or referrer: instagram, telegram, direct).',
      'A privacy-page change goes in the same commit if the chosen route adds a processor or a new category of data.',
      'Shown firing once each on a preview deployment.',
    ],
  },
  {
    key: 'SHELL-010',
    title: 'Russian landing page with the catalogue (built once, late)',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2180,
    dependsOn: ['SHELL-008', 'AUTH-008', 'SHELL-009'],
    goal:
      'docs/handoff.md, Visual work §1 exception: the landing page IS the ' +
      'function, built once, late. "Do not build a placeholder landing page."',
    acceptance: [
      'A hero section, then a catalogue of course cards (cover, title, summary). Tapping a card opens its course page.',
      'From the bio link to the first free lesson takes at most one tap after / loads.',
      'The / → /app redirect (SHELL-013\'s temporary 307) is removed entirely from next.config.ts: `curl -I /` returns 200, and the redirect entry is gone.',
      'Cold-load KB budget printed via `npm run budget`. No placeholder version ships before this card.',
    ],
    notes:
      'Depends on the partner\'s copy and visuals — a named external ' +
      'dependency, per the original draft. Cannot be scheduled purely by ' +
      'engineering rank.',
  },
  {
    key: 'SHELL-011',
    title: 'Visual polish pass on the English surface',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2190,
    dependsOn: ['SHELL-010'],
    goal: 'docs/handoff.md, Visual work §3 — brand and aesthetic polish, end of M2.',
    acceptance: [
      'Typography, spacing and the player\'s look.',
      'Every deliberate change has an entry in ui-decisions.md, and every colour is a token.',
    ],
  },
  {
    key: 'OPS-009',
    title: 'Legal copy changes',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2200,
    dependsOn: ['ANON-003', 'OPS-008'],
    goal: 'Lesson attempts, localStorage progress and funnel events are new categories of data the legal pages don\'t cover yet.',
    acceptance: [
      'The privacy page covers lesson attempts, localStorage progress and the analytics events.',
      'Open question, recorded rather than decided: do the legal pages need a Russian version for this audience?',
    ],
  },
  {
    key: 'SHELL-015',
    title: 'Reset-password page requires a recovery session',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2205,
    dependsOn: ['SHELL-007'],
    goal:
      'Discovered during SHELL-007\'s full-protocol audit of its proxy.ts ' +
      'change (docs/decisions/0049): narrowing the unauthenticated bounce to ' +
      '/app made /reset-password reachable anonymously, where before it was ' +
      '307\'d to /login (it\'s in neither authRoutes nor /app). Not a ' +
      'security hole — ResetPasswordScreen does no server-side read or ' +
      'write of its own; its only action is a client-side ' +
      'supabase.auth.updateUser({password}) call that fails outright without ' +
      'a live recovery session — but it is a UX regression: an anonymous or ' +
      'stale-link visitor now sees a form that will error instead of a clear ' +
      'message. Low priority: no exploit path, not required for the M2 ' +
      'launch bar (not in OPS-010\'s dependsOn).',
    acceptance: [
      'With no recovery session, the page shows an expired-link message and a link to request a new reset email, instead of the update-password form.',
      'With a recovery session, the page behaves exactly as today — unchanged.',
      'The distinction is NOT made via proxy.ts\'s authRoutes list. That list also bounces a SIGNED-IN user away from auth routes (proxy.ts: the `user && isAuthRoute` guard) — and a recovery session IS a signed-in session (Supabase issues it real access/refresh tokens), so adding /reset-password there would bounce a legitimate recovery visit straight to /app before the learner can set a new password. The check belongs in the component or a page-level server check, not the route gate.',
      'Recorded in docs/ui-decisions.md if the resulting UI diverges from the existing AuthScreen error-box precedent it should reuse.',
    ],
  },
  {
    key: 'SHELL-018',
    title: 'Tech debt: the page language marker matches the interface language',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2207,
    dependsOn: [],
    goal:
      'Tech debt left by docs/decisions/0080 (Decision 5, "Not changed"). ' +
      'app/(english)/layout.tsx hardcodes `<html lang="ru">` on every ' +
      'English-surface route, but since 0080 the interface language varies ' +
      'by page: `/` and `/courses/[courseSlug]` render in the visitor\'s ' +
      'saved EN/RU choice, lesson pages are always English, and the 404 and ' +
      'error pages stay Russian. An English page marked as Russian fails ' +
      'WCAG 2.1 SC 3.1.1 (Language of Page), which exists because assistive ' +
      'technology and browsers use the page language for pronunciation and ' +
      'translation. Low priority: not part of OPS-010\'s launch bar.',
    acceptance: [
      'On every English-surface route, `<html lang>` equals the language of that page\'s interface chrome: `/` and `/courses/[courseSlug]` follow the saved EN/RU choice, lesson pages are `en`, the 404 and error pages are `ru`. The rule is decided in one pure, unit-tested function beside `footerLangForPath` (lib/alliengll/surfaceLang.ts), not re-derived per page.',
      'The marker stays correct without a full reload: after toggling EN/RU on `/` and on a course page, and after client-side navigation course → lesson → course, `document.documentElement.lang` matches the visible chrome. Verified in a real browser, with the printed value pasted for each step.',
      'No new hydration warning in the console, and `npm run budget` shows `/` and the course page still within their 180 / 182 KB budgets (output pasted).',
    ],
    notes:
      'The root layout persists across client-side navigation and re-renders ' +
      'only on a full load or the toggle\'s Server Action, so a ' +
      'server-rendered `lang` alone goes stale on a soft navigation between a ' +
      'course page and a lesson. That is the same reason EnglishFooterGate ' +
      'reads `usePathname()` (docs/decisions/0080 Decision 4). Out of scope: ' +
      'tagging authored content (theory, explanations) with its own `lang`; ' +
      'that needs per-block language data the authoring model does not have.',
  },
  {
    key: 'SHELL-019',
    title: 'Account state on the English surface: signed-in indicator and sign-out',
    milestone: 'M2',
    epic: 'SHELL',
    type: 'task',
    rank: 2206,
    dependsOn: [],
    goal:
      'The English surface has no account chrome. LandingHeader.tsx:36 links "Log in" to /login for ' +
      'everyone; a signed-in learner who clicks it is sent straight back to / by proxy.ts, so the link ' +
      'looks dead. The only sign-out is in AppSidebar.tsx, inside the Colloquiz shell. Found in ANON-009\'s ' +
      'OAuth test (#135): after signing up, the owner could not tell whether they were signed in and could ' +
      'not sign out from the English surface.',
    acceptance: [
      'A decision file records how `/`, the course page and the lesson page know a learner is signed in without breaking the performance boundary (docs/handoff.md: the landing and the free lesson render WITHOUT an authenticated Supabase session, with no @supabase/ssr client JS on the critical path). Options with measured cost.',
      'A signed-in learner sees that they are signed in and can sign out from `/`, the course page and the lesson page. A signed-out visitor sees "Log in" exactly as today, and a signed-in learner does not see it.',
      'Copy follows the per-route language rules (landing and course page: EN/RU toggle; lesson page: English).',
      'docs/ui-decisions.md entry in the same commit.',
      '`npm run budget` before and after for `/`, the course page and the lesson pages; `/` stays within 180 KB (177.3 KB at 89e4714).',
    ],
    notes: 'Proposed in #135. The footer stays the only path to /app (SHELL-012, 0062); sign-out is not a second path to Colloquiz.',
  },
  {
    key: 'OPS-010',
    title: 'Launch rehearsal (M2 exit)',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2210,
    dependsOn: [
      'SHELL-010', 'SHELL-011', 'SHELL-012', 'SHELL-013', 'ANON-004', 'ANON-005',
      'OPS-006', 'OPS-007', 'OPS-008', 'OPS-009', 'PLAY-007', 'INFRA-001',
      'ANON-009', 'ANON-013', 'OPS-022',
    ],
    goal:
      'M2\'s bar, proven end to end on production: a reel viewer can play a ' +
      'free lesson with no account.',
    acceptance: [
      'On production: tap the bio link and a Telegram post on a real phone; play a free lesson anonymously; register and see the progress carried over.',
      'Hosted "Confirm email" is ON (owner, 2026-09-24 — it is OFF today only temporarily); the rehearsal\'s signup goes through a real confirmation email opened in a different browser than the one that played the lesson — this is what SHELL-012\'s production-landing claim and ANON-004\'s cross-browser claim both resolve to in the end.',
      'The production `npm run budget` output is pasted (pointed at the deployed URL, per OPS-006\'s base-URL override).',
      'The first course is published and all its lessons are free (settled input 1), with counts printed.',
      'After the owner applies OPS-022\'s migration, a fresh production signup has profiles.terms_version = \'1.1\' (printed).',
    ],
  },

  // --------------------------------------------- M3 (first paid cohort) ---
  // Scoped through prompts/m3-cohort-backlog.md (phases 1-2, owner answers
  // 2026-10-07). Shared rules every M3 card inherits, stated once here:
  // - Full protocol: seeded rows, every caller x content cell printed, a check
  //   against an empty table counts as a failure, and every denial has a
  //   positive control (the same cell succeeding for the caller who should).
  // - Migration numbering and re-emitted bodies: at write time and again just
  //   before commit, print `ls supabase/migrations | tail -1` and
  //   `rg -l "FUNCTION delete_my_account" supabase/migrations | sort | tail -1`.
  //   If either changed, renumber, re-emit from the new latest body, re-check.
  //   The owner applies migrations strictly in number order.
  // - A migration touching can_read_lesson, has_course_entitlement or the
  //   lessons / lesson_versions policies re-runs PLAY-006's anonymous-path
  //   rows (docs/decisions/0056 Decision 4) alongside its own matrix.
  // - Budgets: /, a free course page and a free lesson keep their figures
  //   byte for byte (178.0 / 171.7 / 257.6 KB at scoping time). Every card
  //   touching an English route prints `npm run budget` before and after.
  {
    key: 'ANON-016',
    title: 'Every sign-in path returns to the lesson',
    milestone: 'M3',
    epic: 'ANON',
    type: 'task',
    rank: 2300,
    dependsOn: [],
    goal:
      'M3 audit item 5: /auth/confirm\'s failed `code` branch (app/auth/confirm/route.ts:79-90) and ' +
      'the expired-link redirects drop `next`, so a cross-browser confirmation lands on /login and ' +
      'then on /, not on the lesson. A learner with an existing email account has no sign-in entry ' +
      'on a lesson at all: RegistrationOffer offers signup and OAuth only, and the landing "Log in" ' +
      'carries next=/. Helps M2 learners too.',
    acceptance: [
      '/auth/confirm\'s failed `code` branch (/login?notice=confirmed_sign_in) and both expired-link redirects (confirm_expired, recovery_expired) carry `next` through `safeNext`, and /login honours `next` alongside `notice` and `error`. Route tests cover all three shapes, including next=%40evil.com staying on-origin.',
      'A "Sign in" entry for an existing account sits next to the registration offer and links to /login?next=<lesson path>. Signing in from it by email/password and by OAuth lands on the same lesson; the redirect chain is printed for each.',
      'Cross-browser email confirmation ends on the same lesson, signed in, or on /login with `next` intact; the chain is printed.',
      'External step, owner: confirm the hosted "Confirm signup" template uses token_hash and next={{ .RedirectTo }} (docs/decisions/0068 Decision 5). The result is recorded in the closing comment, whatever it is.',
      '`npm run budget` before and after: / and the free lesson unchanged (the entry is a link; no new client module).',
    ],
    notes:
      'Lesson chrome is English (0080 Decision 5). ANON-011 depends on this card. Worked with an explicit ' +
      '`work on ANON-016`: M2 stays the active milestone.',
  },
  {
    key: 'CNT-011',
    title: 'Lesson access levels and the sign-in prompt (owner settles)',
    milestone: 'M3',
    epic: 'CNT',
    type: 'decision',
    rank: 2310,
    dependsOn: [],
    goal:
      'Replace the `in_free_sample` boolean with three levels: open to anyone / needs sign-in / needs ' +
      'entitlement, and settle the two conflicts docs/handoff.md records under "Partner answers ' +
      '(2026-10-07)". This card, and nowhere else, is where the owner settles them.',
    acceptance: [
      'Column and value names are given, named so nobody mistakes the column for a general lock (docs/handoff.md, "Entitlement and access"). The migration mapping changes no behaviour: true -> open, false -> entitlement.',
      'What `create_lesson` writes for a new lesson (today: the first lesson open, every later one paid, 046:111), and the fate of `set_lesson_free_sample` and app/api/admin/courses/[id]/lessons/[lessonId]/free-sample/route.ts.',
      'Conflict 1, for the owner: a sign-in wall in front of some lessons vs "no signup wall; registration is offered only after a completed lesson". Scope options laid out: free courses only; never the entry lesson of a Telegram post; default open lesson = first.',
      'Conflict 2, for the owner: "the start of the lesson" for a denied visitor. Options: (a) title + description only; (b) the leading theory blocks up to the first practice block, returned by a SECURITY DEFINER function under the same access rule; (c) an author-marked teaser boundary. For every option, answer keys and practice payloads never reach a denied client. States whether a teaser exists for entitlement lessons or for sign-in lessons only, against "partial play of paid lessons is NOT built".',
      'States that moving a lesson from sign-in to entitlement deliberately removes access from signed-in, non-entitled learners: an author action, not a regression (so CNT-013 does not flag it).',
      'Return-to-lesson after sign-in is covered by ANON-016 for every path; anonymous progress on open lessons still migrates (ANON-004/013).',
      'Output: a decision file, plus the docs/handoff.md delta text for the owner to commit.',
    ],
    notes: 'Feeds CNT-012 (migration), CNT-014 (readers), AUTH-009 (editor) and ANON-011 (sign-in state).',
  },
  {
    key: 'COH-001',
    title: 'Cohort data model, grant ownership and the unlock rule',
    milestone: 'M3',
    epic: 'COH',
    type: 'decision',
    rank: 2320,
    dependsOn: [],
    goal:
      'Decide how runs, enrolments, tiers, calls and weekly unlocks are stored, and how cohort access ' +
      'reaches the single access function. Runs repeat (partner, 2026-10-07), so a learner may be in ' +
      'more than one run of the same course, and `course_entitlements` has one row per (user_id, ' +
      'course_id) (041:174).',
    acceptance: [
      'Where enrolment lives: (a) run_id + tier columns on course_entitlements; (b) a run_enrolments table. With (a), joining a later run overwrites the first; for each option, what happens to that learner\'s earlier submissions, final screen and roster history.',
      'Grant ownership, three options compared: (i) one shared grant row that stays while any non-revoked enrolment points at it; (ii) a row per enrolment (needs a new key); (c) cohort access derives from enrolments: has_course_entitlement(course) is true for an active course_entitlements row OR a non-revoked enrolment in any run of that course; a claim writes one enrolment row, a revoke sets its revoked_at, and course_entitlements stays for comps and future self-serve sales. Compared on rows written per claim, what a revoke touches, what the access function reads, and the protocol cells each needs.',
      'How revocation is stored: a revoked_at column (0018 Decision 6 / 0025: "additive") vs deleting the row.',
      'The unlock rule: week N opens at starts_at + 7*(N-1) days; a late joiner sees every past week at once; a learner in two runs gets a lesson open in ANY of their runs; after the run everything stays open.',
      'Editing a lesson\'s week, or a run\'s start, after the run has started never re-locks a lesson a learner could already open (the cohort form of the "ordinal-derived free samples" failure mode). Decide between: freezing weeks and the start date once a run starts; keeping the earliest unlock ever computed; forward-only edits.',
      'Run lifecycle: what "close a run" means, and what a closed run still shows.',
      'lessons.week (nullable; required at publish for a cohort course), courses.format (self_paced | cohort), and whether a cohort course may also have open or sign-in lessons (a taster).',
      'Calls: a per-run list with starts_at, a Meet URL and an optional title; who can read the URL; display in the learner\'s local time with the zone named.',
      'What a non-enrolled visitor sees on a cohort course page; optionally an external "how to join" link per course, a plain link with no provider JS.',
      'Whether invite contact labels are learner personal data (and so join export and deletion).',
      'The state function returns e.g. open | sign_in | not_entitled | opens_at(ts) per lesson for the caller (settled: the UI never computes these).',
      'Output: a decision file, a schema sketch, the protocol matrix COH-002 must print, and, if (c) wins, the delta text for docs/handoff.md\'s Payments paragraph ("manual grants ... course_entitlements.source = \'grant\'").',
    ],
    notes: 'Feeds COH-002, COH-003 and CNT-013.',
  },
  {
    key: 'OPS-019',
    title: 'M3 legal changes: which are material under §13, and how notice is given',
    milestone: 'M3',
    epic: 'OPS',
    type: 'decision',
    rank: 2330,
    dependsOn: [],
    goal:
      'Privacy §13 promises notice BEFORE a material change takes effect, so legal text cannot trail ' +
      'the features. M3 audit item 12: privacy:174 says a learner\'s email is never shown to other ' +
      'users; terms:57 and privacy:140 say the Service is free; nothing covers recordings; Telegram is ' +
      'not a listed provider. The owner decides; the text then ships in each feature card\'s commit.',
    acceptance: [
      'For each change below: material or not under §13, and how notice is given if it is (in-app, email, or none). Owner\'s call.',
      'Output lists the text each card must carry, keyed by card: COH-003 (terms:57 "free of charge", privacy:140, invite contact labels if COH-001 says they are personal data); AUTH-011 (privacy:174, the course author sees contacts, activity and acquisition); VOICE-005 (recordings: what, why, who hears them, retention); ANON-012 (Telegram as an identity provider, subprocessors.md).',
      'Paid access wording: granted manually after payment made outside the app, revoked by hand on a refund or chargeback.',
      'Terms versioning: terms-of-service.md has its own version line and profiles.terms_version stamps it (036). Whether 0083\'s minor-bump rule extends to the terms is decided here.',
      'The Russian-version question is answered or recorded as still open.',
    ],
    notes:
      'Each carrying card bumps the minor version and date per docs/decisions/0083 in its own commit, ' +
      'and depends on this card.',
  },
  {
    key: 'OPS-022',
    title: 'Legal revision for launch',
    milestone: 'M2',
    epic: 'OPS',
    type: 'task',
    rank: 2209.5,
    dependsOn: ['OPS-019'],
    goal:
      'One pre-launch revision of the legal text, worded conditionally, so M3 features need no ' +
      'per-card legal edits and no notice period (docs/decisions/0095).',
    acceptance: [
      'terms-of-service.md is 1.1 and privacy-policy.md is 1.2, each with the date, carrying 0095 Decisions 2 and 3: terms:57-60, terms:130 (§8), privacy:140, privacy:174 and §5, voice, Telegram, invite contact labels, paid access via Patreon. Also covered: per-learner lesson opens (PROG-001), cohort enrolments (run, tier, when joined, when revoked), and the author\'s written feedback and final comment (VOICE-002, COH-005). Rendered /terms and /privacy checked.',
      'Draft all three files (terms-of-service.md, privacy-policy.md, subprocessors.md), then STOP and show the full diff for owner sign-off before committing.',
      'Every new category (recordings, feedback and final comment, invite contact labels, enrolments, lesson opens, Telegram identity) appears in every section of the privacy policy that lists categories: what we collect, legal basis, who sees it, retention, export and deletion. Printed as a category x section grid with no empty cell.',
      'subprocessors.md lists Telegram, with its version and date bumped per its change procedure.',
      'A migration redefines handle_new_user() once, from 036\'s body, to call current_terms_version(); written, not applied, with the SQL handed over for the owner to apply.',
      'A guard test (0034\'s pattern) fails if the version in the latest current_terms_version() disagrees with the Terms markdown header; shown failing on a deliberate mismatch.',
      '0083\'s minor-bump rule is stated in terms-of-service.md\'s maintainer note.',
    ],
    notes:
      'OPS-019 (M3) is kept as dependsOn for the record; it is closed when 0095 is committed and ' +
      'pushed (Closes #145), so it does not hold up M2.',
  },
  {
    key: 'VOICE-002',
    title: 'Feedback text: storage shape and paste',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'decision',
    rank: 2340,
    dependsOn: [],
    goal:
      'The partner pastes feedback text, shown under the recording, with basic formatting, at least ' +
      'bold (partner, 2026-10-07). Decide how it is stored and how paste works. The same shape serves ' +
      'the final-screen comment (COH-005).',
    acceptance: [
      'Options: (a) structured paragraphs of runs with a strong mark, like InlineContent (lib/lessons/inline.ts); widening INLINE_MARKS is itself a decision (0020/0022), so say whether feedback gets its own type instead; (b) a light-markup string (**bold**) rendered by a KaTeX-free renderer.',
      'Paste from Google Docs: whether clipboard HTML is parsed into runs, or plain-text paste plus a bold button. Docs wraps everything in <b style="font-weight:normal">, so <b> alone is not bold: a real Docs clipboard sample is committed as a test fixture and its parsed runs are printed.',
      'No rich-text library unless the owner says so (a new npm dependency is a stop).',
    ],
  },
  {
    key: 'VOICE-001',
    title: 'Spike: recording and playback on real devices',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2350,
    dependsOn: [],
    goal:
      'Find out what native MediaRecorder actually does on the devices and in-app browsers this ' +
      'audience uses, before the voice block, the bucket and the recorder are designed around it.',
    acceptance: [
      'A throwaway recorder page behind the admin gate, never imported by an English route; deleted or kept-and-gated at the end, and the card says which.',
      'Matrix, iOS Safari, Android Chrome, desktop Chrome and Safari, Instagram in-app (iOS, Android), Telegram in-app (iOS, Android): getUserMedia permission; MediaRecorder present and the printed isTypeSupported list; the MIME actually produced; whether audioBitsPerSecond is honoured and bytes per minute at the chosen rate; what happens on screen lock or app switch mid-recording. An untested cell is printed as "not tested", never omitted.',
      'Cross-playback: every produced file played on every device, including the partner\'s own phone. No transcoding on Vercel: the playback matrix decides which formats are acceptable.',
      'Recorded as tables in a decision file. Recommendations: accepted MIME list, bitrate, max duration, the bucket size limit, and the in-app-browser fallback. Every failure becomes a proposed card.',
    ],
    notes:
      'Needs phones, as do OPS-007 (M2), ANON-010 and SHELL-017; the owner decides whether to batch ' +
      'the sessions. No M3 card becomes a dependency of OPS-007.',
  },
  {
    key: 'ANON-010',
    title: 'Spike: Telegram sign-in through OIDC and a Supabase custom provider',
    milestone: 'M3',
    epic: 'ANON',
    type: 'task',
    rank: 2360,
    dependsOn: [],
    goal:
      'Telegram\'s OIDC login (oauth.telegram.org, Authorization Code + PKCE, client id/secret via ' +
      'BotFather) through hosted Supabase\'s custom provider (custom:telegram, email_optional: true). ' +
      'Re-read core.telegram.org/bots/telegram-login and ' +
      'supabase.com/docs/guides/auth/custom-oauth-providers; do not rely on this summary.',
    acceptance: [
      'Sign-in demonstrated and printed on desktop, and inside Telegram\'s and Instagram\'s in-app browsers on iOS and Android (does it hand off to the Telegram app and come back?). lib/inAppBrowser.ts currently hides all OAuth in both; the result says where Telegram works.',
      'The claims that land in auth.identities.identity_data are printed (is preferred_username there?).',
      'Whether the telegram:bot_access scope can be requested through the custom provider, and whether the bot can then message that user (input for COH-006).',
      'An email-less account through: ANON-009\'s acquisition write and 0081 Decision 3\'s 24 h window, /auth/callback\'s 60 s new-account window, account export and deletion, terms acceptance.',
      'Account linking: a Telegram identity has no email, so nothing auto-links; a learner who claims an invite with Telegram and later signs in by email gets a second account without the course. Linking lives only in /app/settings (ProvidersSection) today. The card recommends the minimum linking path; ANON-012 builds it.',
      'Output: go/no-go, plus the exact config steps, as a decision file.',
    ],
    notes:
      'External: the owner creates the bot in BotFather and enters the provider config in the Supabase ' +
      'dashboard. Needs phones (see VOICE-001\'s notes).',
  },
  {
    key: 'OPS-018',
    title: 'Supabase plan before the first paid cohort',
    milestone: 'M3',
    epic: 'OPS',
    type: 'decision',
    rank: 2370,
    dependsOn: ['VOICE-001'],
    goal: 'Decide the Supabase plan before real learners and recordings depend on the project (docs/decisions/0076 left it open).',
    acceptance: [
      'Facts with sources: Free-plan pause behaviour (0076); backup and restore on Free vs the next plan; cost.',
      'Storage and egress growth projected from stated inputs: learners per run, voice tasks per run, VOICE-001\'s measured bytes per minute and the chosen max duration.',
      'The owner decides; the decision file records what would trigger revisiting.',
    ],
  },
  {
    key: 'CNT-012',
    title: 'Migration: access levels and the lesson state function',
    milestone: 'M3',
    epic: 'CNT',
    type: 'task',
    rank: 2380,
    dependsOn: ['CNT-011'],
    goal:
      'Write the migration for the levels and mapping CNT-011 chose: can_read_lesson, the lessons / ' +
      'lesson_versions policies, and a state function the UI renders from instead of deciding itself. ' +
      'Migration and protocol only; the pages that read it are CNT-014.',
    acceptance: [
      'The levels column with CNT-011\'s mapping; can_read_lesson and the policies (044:139-195, 041:242-262) respect it.',
      'A set-returning state function per course, e.g. course_lesson_states(course_id) -> lesson_id, state, opens_at, plus the single-lesson form getPublicLesson will use. The teaser function too, if CNT-011 chose one.',
      'Seeded data has at least one lesson per old in_free_sample value; per-level counts before and after are printed, and a zero in any cell is a failure. The owner pastes the hosted counts when applying.',
      'The teaser check runs against a lesson that has practice blocks and asserts no practice payload and no answer key in the response.',
      'Full protocol: anon / signed-in / entitled / editor x open / sign-in / entitlement / draft / archived, plus PLAY-006\'s anonymous-path rows.',
      'Migration-number and re-emitted-body print rule (section header).',
    ],
    notes: 'Serialised before COH-002 and CNT-013, which rewrite the same functions.',
  },
  {
    key: 'CNT-014',
    title: 'Learner surfaces read lesson states from SQL',
    milestone: 'M3',
    epic: 'CNT',
    type: 'task',
    rank: 2390,
    dependsOn: ['CNT-012'],
    goal:
      'M3 audit item 3: the lesson page asks SQL, but the course page and landing decide "free", ' +
      '"whole course free" and where the CTA points from the raw in_free_sample column ' +
      '(lib/coursePage.ts:61,84; lib/coursePageProgress.ts:29,97; courses/[courseSlug]/page.tsx:131; ' +
      'app/(english)/page.tsx:36). Make every learner surface render the state CNT-012 returns.',
    acceptance: [
      'getPublicLesson uses the single-lesson state form.',
      'The course page, its per-row free badges, the "all free" pill and its CTA read course_lesson_states (or the name CNT-012 chose).',
      'The landing\'s anonymous CTA is the first lesson whose state for anon is open, taken from SQL.',
      'No TypeScript computes open / sign-in / entitlement; `rg -n in_free_sample app lib` (and the new column) is printed.',
      '`npm run budget` before and after: /, the free course page and the free lesson unchanged byte for byte (server-only change).',
    ],
  },
  {
    key: 'AUTH-009',
    title: 'Editor: per-lesson access level',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2400,
    dependsOn: ['CNT-012'],
    goal: 'Replace the free-sample toggle with the three access levels in the course editor.',
    acceptance: [
      'Each lesson row sets its level through CNT-012\'s RPC; a course-level summary shows which lessons are open to anyone.',
      'The editor shows each lesson\'s level and, for sign-in and entitlement lessons, renders the actual denied-state component with that lesson\'s metadata. No access state is computed in TypeScript (no lib/entitlement.ts deciding state).',
      'A non-editor\'s call to the RPC is denied (printed), with an editor\'s call succeeding as the positive control.',
      'Authoring chrome stays English.',
    ],
  },
  {
    key: 'ANON-011',
    title: 'Sign-in prompt on sign-in lessons',
    milestone: 'M3',
    epic: 'ANON',
    type: 'task',
    rank: 2410,
    dependsOn: ['CNT-014', 'ANON-016'],
    goal:
      'A denied sign-in lesson renders the CNT-011 shape (title, description, the teaser if chosen) ' +
      'plus a sign-in prompt. Return-to-lesson itself is ANON-016\'s.',
    acceptance: [
      'The sign-in state renders as a Server Component; an open lesson ships no new client JS.',
      'After signing in from the prompt by any path, the learner is on the same lesson (ANON-016\'s chains re-run and printed from this state).',
      'Anonymous progress from open lessons still migrates.',
      'After this card, `rg -n in_free_sample app lib` (and the new column) hits only authoring code; printed.',
      'Lesson chrome stays English. `npm run budget` before and after: an open lesson unchanged.',
    ],
  },
  {
    key: 'COH-002',
    title: 'Migration: cohort schema, editor functions and the schedule branch',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2420,
    dependsOn: ['COH-001', 'CNT-012'],
    goal:
      'Write what COH-001 chose: runs, weeks, enrolment and tier, calls, courses.format, revocation, ' +
      'and every editor function for runs, weeks and calls (the 044 precedent: schema and RPCs ' +
      'together; AUTH-010 is UI only). The schedule branch goes inside the access function, and the ' +
      'state function returns opens_at.',
    acceptance: [
      'Every editor function is gated on can_edit_course; a non-editor\'s denial and an editor of another course\'s denial are printed, each with a positive control.',
      'The re-lock rule COH-001 chose holds: editing a week or the start of a started run never re-locks a lesson a learner could open (seeded before/after printed).',
      'Full protocol, seeded with a run whose start is in the past so some weeks are open and some are not. Callers: anon, signed-in non-enrolled, basic enrolled before and after unlock, extended enrolled, a learner in two runs, editor. Content: open-week lesson, future-week lesson, a call URL. The run has at least 2 calls, and the extended learner in the same run seeing both is the positive control for "a basic learner sees no calls".',
      'Export and deletion cover course_entitlements and every new user-keyed table. delete_my_account is re-emitted from 053\'s body (or whatever the print rule shows is latest), not from memory; full protocol on a seeded account.',
      'PLAY-006\'s anonymous-path rows re-run; migration-number and re-emitted-body print rule (section header).',
      'The access-level freeze (docs/decisions/0094 Decision 4, extending 0093 Decision 5) holds: while a run of the course is in progress, raising a published lesson\'s access_level to entitled is denied, and lowering it is allowed. Each is printed with a positive control (the same raise on a course with no run in progress succeeds; the lowering leaves can_read_lesson true for the same callers).',
    ],
  },
  {
    key: 'AUTH-010',
    title: 'Cohort authoring: format, weeks, runs, calls',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2430,
    dependsOn: ['COH-002'],
    goal: 'UI only, over COH-002\'s functions.',
    acceptance: [
      'An editor can set a course\'s format; set each lesson\'s week (required at publish for a cohort course); create, edit and close runs (start date and time); add, edit and delete calls on a run, including a "repeat weekly xN" helper.',
      'The re-lock rule is demonstrated through the UI on a run that has already started.',
      'Pages sit under /app/admin/courses/[id]/... behind canEditCourse(id). English chrome.',
    ],
  },
  {
    key: 'COH-003',
    title: 'Invite links: create, claim, revoke',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2440,
    dependsOn: ['COH-002', 'ANON-016', 'OPS-022'],
    goal:
      'Payment happens outside the app; the partner enrols each paying learner by sending an invite ' +
      'link for a run and tier.',
    acceptance: [
      'An editor creates an invite for a run + tier with a name and a contact label (email or @telegram) and gets a one-time link. Tokens are hashed and rate-limited, as in 049/0066.',
      'The claim page /invite/[token] is English with no toggle; its budget is stated and printed. Sign-in by any method returns to the claim (ANON-016\'s paths). The claim writes access atomically per COH-001\'s grant-ownership choice, then the learner lands on the course page.',
      'Expired, used and revoked states each have a page.',
      'Revoke follows COH-001\'s rule and removes exactly the access that invite created; a learner in a second run keeps that run\'s access (printed).',
      'Contact labels are readable by editors only. This migration does not touch the access function; it writes enrolment/grant rows only.',
      'Full protocol, including the first claim succeeding (positive control), a second claim of the same link by another account, and an editor of course A acting on course B. Migration-number and re-emitted-body print rule if it touches delete_my_account.',
      'Unclaimed invite contact labels are purged 30 days after the invite expires or is revoked (0095); the mechanism is the card\'s choice, and the purge is shown on seeded data (positive control: a label inside the window survives).',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'COH-004',
    title: 'Cohort course page and the schedule states',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2450,
    dependsOn: ['COH-002', 'CNT-014'],
    goal: 'Lessons grouped by week with their unlock dates, and the calls for extended-tier learners.',
    acceptance: [
      'Lessons are grouped by week, with "opens on <date>" in the learner\'s local time. A direct link to a not-yet-open lesson shows the same state on the lesson page. Every state comes from the state function; the states render as Server Components.',
      'An extended-tier learner sees the run\'s calls, next one first, with a Join link. A basic learner sees nothing about calls, with the extended learner in the same run seeing them as the positive control. A non-enrolled visitor sees what COH-001 decided.',
      'Copy goes through courseCopy.ts and its EN/RU toggle; lesson chrome stays English.',
      '`npm run budget` before and after; free routes unchanged.',
    ],
  },
  {
    key: 'CNT-013',
    title: 'Purchased access survives every editor action',
    milestone: 'M3',
    epic: 'CNT',
    type: 'task',
    rank: 2460,
    dependsOn: ['CNT-012', 'COH-002', 'COH-003'],
    goal:
      'Owner\'s call (2026-10-07) on the card 0025 and 0041 proposed: archive and unpublish stay ' +
      'editor-gated (the entitled branch already bypasses archived_at and course status, 044:139-164, ' +
      'and the partner must manage her own courses). Replace "gate on is_admin" with an invariant: no ' +
      'editor-callable function removes access from an entitled learner, except the deliberate revoke.',
    acceptance: [
      'Every editor-callable function is listed by rg over supabase/migrations (the list is printed): archive, unpublish, any lesson/course/version delete, anything that clears published_version_id, the access-level change, the week change, the run start change.',
      'Each is run against a seeded entitled learner (a grant and a cohort enrolment); can_read_lesson before and after is printed. Revoke is the one named exception.',
      'Any function that can still remove access is fixed or made admin-only.',
      'Closes the card proposed in docs/decisions/0025 and 0041 by reference.',
    ],
    notes: 'Must be Done before OPS-020.',
  },
  {
    key: 'CNT-015',
    title: 'Migration: drop lessons.in_free_sample',
    milestone: 'M3',
    epic: 'CNT',
    type: 'task',
    rank: 2465,
    dependsOn: ['AUTH-009', 'COH-002'],
    goal:
      'Proposed by AUTH-009 (docs/decisions/0103 Decision 5). After AUTH-009 no app code reads ' +
      'in_free_sample; it survives only as the 055 mirror of access_level (docs/decisions/0099 Decision 2), ' +
      'written by create_lesson, set_lesson_access_level and scripts/seed-local-fixtures.ts. Drop the ' +
      'column and its CHECK. Serialised after COH-002, which rewrites create_lesson and ' +
      'set_lesson_access_level, so their bodies are re-emitted once, from the COH-002 version.',
    acceptance: [
      'A migration drops lessons_in_free_sample_mirrors_access_level and lessons.in_free_sample; create_lesson and set_lesson_access_level are re-emitted from their latest bodies without the column (and the create_lesson result without its in_free_sample key).',
      'scripts/seed-local-fixtures.ts stops writing the column; a fresh `supabase db reset` plus the seed succeeds, and per-level counts are printed with no zero cell.',
      '`rg -n in_free_sample app lib scripts` (excluding scripts/board) prints comments only.',
      'An editor calling create_lesson and set_lesson_access_level still succeeds (printed), and a non-editor is still denied, as the positive and negative controls.',
      'Migration-number and re-emitted-body print rule (section header). The owner pastes the hosted per-level counts before and after applying.',
    ],
  },
  {
    key: 'CNT-016',
    title: 'Archiving keeps a published course’s open lesson',
    milestone: 'M3',
    epic: 'CNT',
    type: 'task',
    rank: 2467,
    dependsOn: ['CNT-012', 'COH-002'],
    goal:
      'Proposed by CNT-012 (docs/decisions/0099 Decision 3). 055 enforces "a published self-paced course ' +
      'keeps at least one non-archived lesson open to anyone" in publish_course and set_lesson_access_level, ' +
      'but set_lesson_archived (044:329) can still archive that last lesson, leaving the reel funnel with no ' +
      'entry point. Serialised after COH-002, so the self_paced condition from courses.format is written ' +
      'once rather than retrofitted.',
    acceptance: [
      'set_lesson_archived is re-emitted from its latest body and refuses, with no_open_lesson, to archive the last non-archived anyone lesson of a published self-paced course; the course row is locked FOR UPDATE, the set_lesson_access_level precedent.',
      'Printed with controls on seeded data: archiving a non-last anyone lesson succeeds; archiving the last one is refused; the same archive succeeds once another lesson is anyone; restoring is never refused; a cohort course and a draft course are not subject to the rule.',
      'A non-editor is still denied (forbidden), with an editor succeeding as the positive control.',
      'The editor shows the refusal as a toast through lib/courseAuthoringErrors.ts (no_open_lesson is already mapped).',
      'Migration-number and re-emitted-body print rule (section header).',
    ],
  },
  {
    key: 'VOICE-003',
    title: 'The voice block in the lesson document and editor',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2470,
    dependsOn: ['VOICE-001'],
    goal:
      'Voice tasks are a third block kind, never an item type and never scored (docs/handoff.md, ' +
      '"Item types"). Defaults (max duration) come from VOICE-001.',
    acceptance: [
      'A third block kind, e.g. { kind: \'task\', type: \'voice\', id, prompt, maxSeconds, compare?: \'before\' | \'after\' }, parsed in lib/lessons under vitest. Item count, lesson score and completion are unaffected (tests).',
      'The player\'s block switch is exhaustive (a `never` check), so an unknown kind fails to compile instead of rendering as theory (LessonPlayer.tsx:371).',
      'At most one before and one after per course, enforced at publish by reading the other lessons\' published versions; tested across two lessons.',
      'The editor can insert it anywhere; the preview shows a placeholder recorder.',
      'The importer and prompts/draft-lesson.md (0028) know the block.',
      'Each script in M3 audit item 6 (import-lesson, validate-course-file, seed-local-fixtures, sweep-lesson-images, lessonImages, perfReport, session, blockWidth) handles the new kind or is shown not to care, by test or printed rg.',
      'A pure plain-text rendering of the block, under vitest (content export itself is M4).',
    ],
  },
  {
    key: 'VOICE-004',
    title: 'Migration: submissions, feedback and the voice bucket',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2480,
    dependsOn: ['COH-002', 'VOICE-002', 'VOICE-003', 'OPS-022'],
    goal: 'Store learners\' recordings and the partner\'s feedback, in the project\'s first private bucket.',
    acceptance: [
      'A private bucket with VOICE-001\'s size limit and MIME list; path {course}/{user}/{submission}.{ext}. Storage RLS: a learner inserts and reads only under their own prefix; an editor of the course reads; nobody else.',
      'Playback through signed URLs, with the expiry stated and a fetch after expiry shown to fail. The report-only CSP gains the media-src / connect-src entries playback needs (next.config.ts has no media-src today).',
      'The submit RPC checks the block exists in the published version and is a voice block, and the caller is entitled with the lesson open.',
      'Decided (owner, 2026-10-07): a re-send supersedes the previous recording until feedback is published; after that the block locks. The superseded recording\'s object is deleted, and the card states when.',
      'Feedback (VOICE-002\'s shape) is written only by can_edit_course; a learner reads their own once it is published.',
      'Export lists submissions and feedback. Deletion removes the rows (delete_my_account re-emitted from the latest body) AND the objects, in app/api/account/delete/route.ts the way it already does for avatars (route.ts:49-52); shown on a seeded account by listing the bucket before and after.',
      'Full protocol: owner / another learner / editor / editor of another course / anon x read audio, read feedback, write feedback, submit to a locked block; positive controls: the owner reads their own audio, the course editor reads it.',
      'Migration-number and re-emitted-body print rule (section header).',
      'Recordings are deleted automatically 6 months after the run ends (mechanism is the card\'s choice). Objects are removed through the Storage API, never by deleting storage.objects rows. A replaced recording\'s object is deleted when it is replaced. Shown on seeded data, with a recording inside the window as the positive control.',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'VOICE-005',
    title: 'Recorder and feedback in the lesson player',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2485,
    dependsOn: ['VOICE-004', 'OPS-022'],
    goal: 'The learner records, listens, re-records and sends; feedback appears under the recording.',
    acceptance: [
      'Record -> listen -> re-record -> send. Upload happens only on send, with progress and retry. English lesson chrome.',
      'States: entitled (can send); sent (own playback + "waiting for feedback"); feedback published (shown under the recording); locked after feedback; free or anonymous context (local-only practice, nothing uploaded); in-app browser (VOICE-001\'s fallback).',
      'The recorder is a dynamic import reached only from a voice block. `npm run budget` before and after: a lesson without a voice block unchanged.',
      'Demonstrated on the VOICE-001 devices that passed.',
      'Permissions-Policy allows microphone=(self) on the lesson route(s) only; every other route keeps microphone=(). Shown with response headers.',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'VOICE-006',
    title: 'Review queue for the partner',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2490,
    dependsOn: ['VOICE-004', 'SHELL-020', 'COH-008'],
    goal: 'Where the partner listens to submissions and writes feedback, and the final comment.',
    acceptance: [
      'Per run and week: submissions without published feedback, oldest first, with the audio player and the VOICE-002 editor. Save a draft, publish, and edit after publishing (the learner sees the latest version).',
      'The final comment for COH-005 is written here (VOICE-002\'s shape).',
      'Status per learner and week. One cross-course queue at /studio/reviews, filtered by course, run, week and status; per-course pages link into it pre-filtered (docs/decisions/0109 Decision 7).',
      'Each submission is gated by can_edit_course in SQL; the cross-course page uses the getCourseAccess() gate. Full protocol: an editor of course A sees no submission of course B. English chrome. Listening and writing feedback work at 360px.',
    ],
  },
  {
    key: 'VOICE-007',
    title: 'Voice dry run on a stub course',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2492,
    dependsOn: ['VOICE-005', 'VOICE-006'],
    goal: 'Prove the voice flow end to end on real devices before the cohort dry run.',
    acceptance: [
      'A one-lesson course with one voice block, kept unpublished so it never reaches the catalogue. Test learners reach it through the entitled bypass of course status (0025); confirm that holds on the player path.',
      'Two or three test learner accounts, each on a VOICE-001 device that passed, opening the lesson from a link posted in Telegram and Instagram. Each records, re-records and sends.',
      'The partner, on her own phone, plays each submission, writes feedback and publishes it; each learner sees it under their recording. One re-send before feedback, one attempt after it (expect the lock).',
      'Recorded as a device x step table in a decision file. Every failure becomes a proposed card.',
    ],
  },
  {
    key: 'COH-005',
    title: 'Final screen: before / after and the final comment',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2495,
    dependsOn: ['VOICE-005', 'VOICE-006', 'COH-003', 'COH-008'],
    goal: 'The same prompt recorded at the start and at the end, compared on one screen.',
    acceptance: [
      'For an enrolled learner of a run: the before and after recordings side by side, plus the partner\'s final comment.',
      'Each state has a defined render: before missing, after missing, comment not yet published. English, no toggle; budget printed.',
      'A recording removed by the 6-month purge (VOICE-004) renders as removed, not as "before missing", so a learner who returns later is not told they never recorded.',
      'Readable only by the learner and course editors (full protocol, with the learner reading their own screen as the positive control).',
    ],
  },
  {
    key: 'PROG-001',
    title: 'Per-learner lesson opens',
    milestone: 'M3',
    epic: 'PROG',
    type: 'task',
    rank: 2500,
    dependsOn: ['OPS-022'],
    goal: 'Record which lessons a signed-in learner has opened, for the learners page (AUTH-011).',
    acceptance: [
      'A signed-in learner opening a lesson records (user, lesson, first_opened, last_opened). Nothing is recorded for anon.',
      'Kept separate from funnel_events, which stay anonymous (docs/decisions/0069); this write is per-user.',
      'Hypothesis to test first: recording during server render could be triggered by link prefetch. Show that a prefetched-but-not-opened lesson records nothing, or record on mount instead, fired from the point that already fires lesson_start in LessonPlayer, so no new client module ships on the free lesson.',
      'Export and deletion cover the table; delete_my_account re-emitted from the latest body. Migration-number and re-emitted-body print rule (section header).',
      '`npm run budget` before and after: the free lesson unchanged, or the difference measured and justified.',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'AUTH-011',
    title: 'Learners page: roster and stats',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2505,
    dependsOn: ['COH-003', 'VOICE-004', 'PROG-001', 'OPS-022', 'SHELL-020'],
    goal: 'The partner sees who her learners are, where they came from and what they have done.',
    acceptance: [
      'One SECURITY DEFINER RPC returning only learners of courses the caller edits. Columns: email from auth.users; the invite\'s contact label; acquisition course + channel (signup_acquisitions, 053); run and tier; lessons opened and completed; last activity; voices sent and answered.',
      'Telegram username: present if ANON-012 is Done when this card is worked; otherwise out of scope, and the closing comment says so.',
      'Filters: course, run. At /studio/learners, usable at 360px (docs/decisions/0109). English chrome; the cross-course page uses the getCourseAccess() gate.',
      'Full protocol: a non-editor gets zero rows, and an editor of course A sees no learner who only touched course B; positive control: the editor of course A sees at least one seeded learner of A.',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'COH-007',
    title: 'Editor: change an enrolment\'s tier',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2507,
    dependsOn: ['COH-003'],
    goal:
      'Proposed by COH-003 (docs/decisions/0107 Decision 3). 0093 "Tier change" says basic -> extended ' +
      'updates run_enrolments.tier in place with no history, but no editor path writes it: a second invite ' +
      'to an enrolled learner is refused (already_enrolled) on purpose, so an upgrade today needs a revoke ' +
      'and a new invite.',
    acceptance: [
      'A SECURITY DEFINER RPC sets the tier of one active enrolment, gated on can_edit_course of the run\'s course; a revoked enrolment is refused. No grants on run_enrolments change.',
      'The runs page offers the change on a claimed invite\'s row (or on AUTH-011\'s roster if that has landed), English chrome, refusal toasted through lib/courseAuthoringErrors.ts.',
      'Full protocol: the editor of the course succeeds (positive control) and course_calls returns the run\'s calls to the learner after basic -> extended and zero rows after extended -> basic; a non-editor and an editor of another course are denied (forbidden).',
      'Migration-number print rule (section header).',
    ],
  },
  {
    key: 'COH-009',
    title: 'Editor: delete an unclaimed invite',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2508,
    dependsOn: ['COH-003'],
    goal:
      'Reported by the owner, 2026-10-14: an author typed a wrong email into an invite and could not ' +
      'remove it. The runs page only offers Revoke (revoke_run_invite, 059), which keeps the row, with ' +
      'the wrong contact label, for 30 days until purge_unclaimed_run_invites. Scenario: create the ' +
      'invite again with the right email, then delete the old one.',
    acceptance: [
      'A SECURITY DEFINER RPC deletes one unclaimed invite (pending, expired or revoked-unclaimed), gated on can_edit_course of the run\'s course. A claimed invite is refused with a named error; its label is kept with the enrolment (059 section 6). No grants on run_invites change.',
      'The runs page offers Delete on every unclaimed invite row, with a confirm dialog, English chrome; the refusal is toasted through lib/courseAuthoringErrors.ts. After deleting, the old link shows the invite page\'s not-found state.',
      'Full protocol: the editor of the course deletes a pending invite (positive control) and the row is gone from course_run_invites; a claimed invite, a non-editor and an editor of another course are refused; the deleted token\'s run_invite_preview is not_found.',
      'Recorded in docs/ui-decisions.md. Migration-number print rule (section header).',
    ],
  },
  {
    key: 'COH-008',
    title: 'Migration: final comment storage',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2488,
    dependsOn: ['VOICE-004'],
    goal:
      'Proposed by VOICE-004 (docs/decisions/0110, "Not in this card"). VOICE-006 writes COH-005\'s final ' +
      'comment and COH-005 renders it, but no card creates its storage. privacy-policy.md already lists it ' +
      '(export, erasure, "until you close your account").',
    acceptance: [
      'One final comment per run enrolment, in VOICE-002\'s FeedbackContent shape with the same 5,000-character cap (FEEDBACK_CONTENT_MAX_CHARS); draft / published, one-way publish, edits after publishing are live (060\'s voice_feedback precedent).',
      'Written only by can_edit_course of the run\'s course through a SECURITY DEFINER RPC; the learner reads their own once published; no write grants.',
      'Export includes it (published only); delete_my_account re-emitted from the latest body deletes it.',
      'Full protocol: owner / another learner / editor / editor of another course / anon x read, write; positive controls: the editor writes, the learner reads after publish and not before.',
      'Migration-number and re-emitted-body print rule (section header).',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'OPS-023',
    title: 'Account export size with voice recordings on Vercel',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 2493,
    dependsOn: ['VOICE-004'],
    goal:
      'Proposed by VOICE-004 (docs/decisions/0110 Decision 6). The export embeds each voice take as base64 ' +
      '(privacy-policy.md section 8: "includes a copy"). Vercel caps a non-streamed function response at ' +
      '4.5 MB (a hypothesis, not measured here); six 3-minute takes at 32 kbps are about 5.8 MB in base64.',
    acceptance: [
      'On a Vercel preview, a seeded account with six 3-minute takes exports successfully; the response size is printed.',
      'If it fails, the export streams its body or moves the audio into an archive, and the same account then exports successfully; the privacy text still holds.',
    ],
  },
  {
    key: 'SHELL-020',
    title: 'Studio shell and the move of course authoring',
    milestone: 'M3',
    epic: 'SHELL',
    type: 'task',
    rank: 2486,
    dependsOn: [],
    goal:
      'One place for the author\'s course work, apart from Colloquiz (docs/decisions/0109 Decisions 1-3, 11). ' +
      'Course authoring moves out of the Colloquiz shell into /studio, before VOICE-006 and AUTH-011 are built there.',
    acceptance: [
      'app/(studio)/ is its own root layout: ThemeProvider and Toaster as in (colloquiz), Geist Sans, a Studio nav built from ui/sidebar (Courses; "View site" to /; sign-out; /app/admin for admins only). No KaTeX CSS, no Analytics, nothing from the Colloquiz shell. English chrome.',
      'Every page under /app/admin/courses/** (list, editor, runs, lesson editor, preview, visitor view) moves to /studio/courses/** unchanged; /app/admin/courses/** 308s to the same path under /studio. app/api/admin/courses/** does not move. `rg -n "/app/admin/courses"` printed before and after: only the redirect rule remains.',
      'Gate: a signed-out visitor to /studio/** is sent to /login?next=<path> (proxy.ts, the /app rule extended); a signed-in non-editor gets a 404 (getCourseAccess()). Full protocol: positive controls are an editor and an admin opening the same page.',
      '/studio redirects to /studio/courses until AUTH-012 lands. The Colloquiz sidebar\'s Admin "Courses" and "Course editing" entries point to /studio.',
      '`npm run budget` before and after: every English route unchanged; OPS-013\'s commons-chunk guard green.',
      'A docs/ui-decisions.md entry in the same commit. No new tokens or hex literals.',
    ],
  },
  {
    key: 'SHELL-021',
    title: 'Studio entry points: account chip and post-login landing',
    milestone: 'M3',
    epic: 'SHELL',
    type: 'task',
    rank: 2487,
    dependsOn: ['SHELL-020'],
    goal: 'An author reaches Studio from where she already is (docs/decisions/0109 Decision 4).',
    acceptance: [
      'AccountMenu shows a "Studio" link to /studio only to a caller who can edit at least one course. Still a Server Component, no client JS; no extra query for an anonymous visitor. `npm run budget` before and after for /, a free course page and a free lesson.',
      'An editor who signs in with `next` absent or "/" lands on /studio; an explicit deeper `next` wins; a non-editor lands where they do today. The rule is a pure function in lib/ under vitest, applied on the password sign-in and the OAuth callback; ANON-012\'s Telegram path is named in that card\'s closing comment if it has landed, else left to ANON-012.',
      'Shown in a browser: an editor signing in from the landing "Log in" lands on /studio; a learner lands on /; an editor with next=<lesson> lands on the lesson. ANON-016\'s chains unchanged (its tests green).',
      'docs/handoff.md\'s "Signed-in users land on / after login" is updated in the same commit.',
    ],
  },
  {
    key: 'AUTH-012',
    title: 'Studio inbox: what needs attention',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2491,
    dependsOn: ['SHELL-020', 'VOICE-006'],
    goal: 'Studio opens on what needs doing, across every course the author edits (docs/decisions/0109 Decision 5).',
    acceptance: [
      '/studio lists: submissions waiting for feedback per course, run and week (count and the oldest\'s age), linking into /studio/reviews pre-filtered; unpublished feedback drafts; calls in the next 7 days, linking to the runs page.',
      'A waiting-count badge on the Studio nav, from the same SQL source as the list, not a second count.',
      'Full protocol: seeded submissions in courses A and B; an editor of A sees only A\'s; the empty state is shown only against a seeded positive control.',
      'Usable at 360px. English chrome. A docs/ui-decisions.md entry.',
    ],
    notes: 'The count is the only author alert: no push, Telegram or email (0109 Decision 5).',
  },
  {
    key: 'ANON-012',
    title: 'Telegram sign-in button',
    milestone: 'M3',
    epic: 'ANON',
    type: 'task',
    rank: 2510,
    dependsOn: ['ANON-010', 'OPS-022'],
    goal: 'Build Telegram sign-in where ANON-010 proved it works.',
    acceptance: [
      'On the English sign-in paths, AuthScreen, and ProvidersSection linking.',
      'lib/inAppBrowser.ts becomes per-provider: Google stays hidden in in-app browsers; Telegram shows wherever ANON-010 proved it works (tests).',
      'The minimum account-linking path ANON-010 recommended.',
      '`next` and acquisition are preserved (ANON-016\'s chains, 0081).',
      '`npm run budget` before and after: no change to an anonymous visitor\'s critical-path JS; the lesson route\'s figure printed (the button sits in RegistrationOffer).',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'COH-006',
    title: 'Telegram bot notifications',
    milestone: 'M3',
    epic: 'COH',
    type: 'decision',
    rank: 2515,
    dependsOn: ['ANON-010'],
    goal: 'Reminders through a Telegram bot (partner, 2026-10-07). Not part of the M3 bar.',
    acceptance: [
      'Which events ("week N is open", "your feedback is ready", others), the wording, and how the bot reaches a learner (telegram:bot_access vs a /start deep link), with opt-in and opt-out.',
      'Scheduling for "week N is open": a cron job vs computed at send time.',
      'Output: a decision file and proposed build cards, with their milestone left to the owner.',
    ],
  },
  // Telegram reminders (owner, 2026-10-14, docs/decisions/0140): filed in M3,
  // not part of the M3 bar; moved to the bottom of M4 (owner, 2026-10-15,
  // docs/decisions/0141 Decision 21). The bot reaches a learner only through a
  // /start deep link (ANON-010, docs/decisions/0098).
  {
    key: 'COH-010',
    title: 'Telegram reminders: a learner links the bot',
    milestone: 'M4',
    epic: 'COH',
    type: 'task',
    rank: 2900,
    dependsOn: ['COH-006'],
    goal:
      'A cohort learner links @Alliengll_bot once, through a /start deep link, and every reminder card ' +
      'sends through that link (docs/decisions/0140). Sign-in gives the bot nothing it can message (0098).',
    acceptance: [
      'A migration: a link table (user, Telegram chat id, language and time zone captured at link time, linked_at, stopped_at) and hashed, single-use link tokens valid for one hour, written through SECURITY DEFINER RPCs; a learner reads only their own link. Written, not applied; migration-number and re-emitted-body print rule (section header).',
      'POST /api/telegram/webhook refuses any request without the X-Telegram-Bot-Api-Secret-Token set by setWebhook. `/start <token>` links the sender\'s chat (from.id) and replies with what the bot sends and how to stop; `/stop` sets stopped_at; anything else gets a short help reply. TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET are server-only env vars; the closing comment gives the owner the exact setWebhook call.',
      '"Get reminders in Telegram" with the linked state and Turn off, on /my and on the cohort course page, for an enrolee only; EN/RU follows the saved choice. The link captures the saved language and the browser time zone. `npm run budget` before and after for /my and a cohort course page.',
      'One server-only sender with pure message builders in lib/ under vitest: a 403 from sendMessage marks the link stopped, and a failed send never throws into its caller.',
      'Account export includes the link and account deletion removes it (delete_my_account re-emitted per the print rule). Full protocol: another user can neither read nor change a link; a token works once and expires; positive control: the owner links a chat on production and /stop works, printed.',
      'Legal: privacy-policy rows for the chat id and for message text passing through Telegram; subprocessors.md\'s Telegram row gains messaging (0140 "Legal"). Drafted, owner signs off before commit. docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'COH-011',
    title: 'Telegram reminder: feedback and final comment are ready',
    milestone: 'M4',
    epic: 'COH',
    type: 'task',
    rank: 2901,
    dependsOn: ['COH-010'],
    goal: 'Tell a linked learner when the author has answered (docs/decisions/0140, events 2 and 3).',
    acceptance: [
      'Publishing voice feedback (VOICE-006) or a final comment (COH-008) messages the learner, in the language saved at link time, with a link to the lesson or to /runs/<run>. Sent after the publish succeeds; a send failure never fails or delays the publish.',
      'A sent log keyed by the feedback or comment: a republish or an edit sends nothing twice; an unlinked or stopped learner gets nothing.',
      'Wording from docs/decisions/0140, EN and RU, in a pure lib/ module under vitest.',
      'Live: the owner publishes feedback to a linked test learner on production and the message arrives (printed sendMessage result or screenshot).',
    ],
  },
  {
    key: 'COH-012',
    title: 'Telegram reminder: week N is open (daily cron)',
    milestone: 'M4',
    epic: 'COH',
    type: 'task',
    rank: 2902,
    dependsOn: ['COH-010'],
    goal: 'Tell linked cohort enrolees that a new week has opened (docs/decisions/0140, event 1, option A).',
    acceptance: [
      'One daily Vercel cron in vercel.json (Hobby: once a day, fires within the hour) calls /api/cron/telegram-reminders with Authorization: Bearer $CRON_SECRET, the voice-purge pattern (docs/decisions/0110).',
      'The weeks that opened since the last send are computed at send time from the same SQL schedule the lesson state uses (docs/decisions/0093, 0108), never from a stored per-week queue. Week 1 reads "the course has started". Only live enrolments of linked, not-stopped learners.',
      'A sent log unique per enrolment and week. Printed on seeded data: a run whose week opened gets exactly one message across two cron runs; a week not yet open gets none; a revoked enrolee gets none.',
      'Migration written, not applied; migration-number print rule (section header).',
    ],
  },
  {
    key: 'COH-013',
    title: 'Telegram reminder: calls in the next 24 hours (extended tier)',
    milestone: 'M4',
    epic: 'COH',
    type: 'task',
    rank: 2903,
    dependsOn: ['COH-012'],
    goal:
      'Remind extended enrolees of their calls (docs/decisions/0140, event 4). Under the daily cron this is a ' +
      'digest of the next 24 hours, not an hour-before alert.',
    acceptance: [
      'The COH-012 cron sends each linked extended enrolee one message listing their run\'s calls that start in the next 24 hours, with times in the time zone saved at link time and each call\'s join link. Basic enrolees get none; which calls an enrolee sees comes from SQL (058), not TypeScript.',
      'A sent log unique per enrolment and call: a call is announced at most once to each enrolee.',
      'No wording promises a fixed lead time ("in an hour"): the cron fires once a day within its hour (0140).',
      'Printed on seeded data: an extended enrolee with a call tomorrow gets it; a basic enrolee and a stopped link get nothing; a second cron run sends nothing new.',
    ],
  },
  // Follow-ups from ANON-012 (owner, 2026-10-14, #166's closing comment).
  {
    key: 'ANON-018',
    title: 'Telegram sign-in inside in-app browsers, where phones prove it',
    milestone: 'M5',
    epic: 'ANON',
    type: 'task',
    rank: 2515.5,
    dependsOn: ['ANON-012'],
    goal:
      'ANON-012 ships Telegram hidden in the in-app registration offer until a phone pass proves it there ' +
      '(docs/decisions/0098 Decision 1, 0139 Decision 2). The owner runs that pass on production.',
    acceptance: [
      'The device matrix on production at /login?next=<lesson>: iOS and Android x Telegram and Instagram in-app browsers, plus mobile Safari and Chrome. Each cell printed: does sign-in hand off to the Telegram app and come back signed in on the lesson? An untested cell reads "not tested", never omitted. The cells fill 0098\'s device rows.',
      'lib/inAppBrowser.ts offers Telegram in exactly the in-app browsers where it worked (per browser if the cells differ), under tests; the registration offer\'s in-app notice is reworded to match.',
      '`npm run budget` for a lesson route before and after.',
      'The ANON-012 entry in docs/ui-decisions.md is updated.',
    ],
  },
  {
    key: 'AUTH-019',
    title: 'Studio shows a Telegram learner\'s username',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2515.6,
    dependsOn: ['ANON-012'],
    goal:
      'A learner who signs in with Telegram has no email (docs/decisions/0098), so Studio labels them by ' +
      'invite name or nothing. The privacy policy already says a course author sees "your email or Telegram ' +
      'username" (privacy-policy.md section 5). AUTH-011 deferred this to after ANON-012 (0116 D6).',
    acceptance: [
      'A migration re-emits every Studio RPC that returns auth.users.email, derived with rg over the migrations and printed (at filing time: 062\'s review_queue in two places, and 063\'s learner_roster), adding the Telegram username (auth.identities, provider custom:telegram, identity_data->>preferred_username) for an account whose email is empty. Written, not applied; migration-number and re-emitted-body print rule (section header).',
      'The roster, the learner page, the review queue and the inbox show "@username" where they show the email; the label order stays invite name, then email, then @username.',
      'Full protocol: an editor of course A sees the username of a Telegram learner of A (positive control) and not of a learner who only touched course B; a non-editor gets zero rows.',
      'Usable at 360px. docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'SHELL-024',
    title: 'Account menu names a Telegram user',
    milestone: 'M3',
    epic: 'SHELL',
    type: 'task',
    rank: 2515.7,
    dependsOn: ['ANON-012'],
    goal:
      'With no email the English account chip shows a person icon and "Signed in" (docs/decisions/0086). ' +
      'A Telegram account has a username (docs/decisions/0098), so the menu can say who is signed in.',
    acceptance: [
      'getSignedInAccount (lib/signedInAccount.ts) returns the Telegram username when the email is empty. It reads it from the JWT\'s user_metadata if it is there (0098 printed preferred_username in user_metadata), so no network call is added; which source it used is printed.',
      'The chip shows the username\'s first letter and the card reads "Signed in as @username"; email accounts are unchanged. AccountMenu stays a Server Component with zero client JS.',
      '`npm run budget` before and after for /, a course page and a lesson: unchanged.',
      'docs/ui-decisions.md entry.',
    ],
  },
  // Authors build a course in Studio (owner, 2026-10-11, docs/decisions/0125).
  {
    key: 'AUTH-015',
    title: 'Editors create courses',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2516,
    dependsOn: ['SHELL-020'],
    goal:
      'An author who already edits a course can create a new one in Studio and edit it at once ' +
      '(docs/decisions/0125 Decisions 2 and 4).',
    acceptance: [
      'A migration redefines create_course: allowed for is_admin OR a caller with at least one course_editors row; a non-admin creator gets a course_editors row (granted_by = self) in the same transaction, an admin gets none. Grant and revoke stay admin-only. Written, not applied.',
      'Full protocol, as a rollback-wrapped SQL for the owner: a signed-in user with no grant gets forbidden; an editor of another course gets ok and the row exists; an admin gets ok and no row; anon has no EXECUTE; positive control: the creator reads the new course through "courses: editor read".',
      '"New course" in /studio/courses shows for every Studio user. The slug fills from the title (slugifyLessonTitle) until the author edits it; slug_taken shows inline.',
      'The new editor can upload a cover for the new course: the lesson-images upload policy is checked and its rule cited.',
      'docs/ui-decisions.md entry; the CLAUDE.md Studio repo-map line updated.',
    ],
  },
  {
    key: 'AUTH-016',
    title: 'Lesson editor: add exercises',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2517,
    dependsOn: ['AUTH-015'],
    goal:
      'An author adds any of the five item types from the lesson editor, so a course built in Studio ' +
      'has exercises (docs/decisions/0125 Decisions 5 and 6).',
    acceptance: [
      '"Add block" has an Exercise group: Multiple choice, True / False (options prefilled), True/False statements, Put in order, Match pairs, Sort into groups, Fill the gaps, Drag words into gaps. Templates live in a pure lib/studio module.',
      'Tests: every empty template fails parseItem at the fields the form flags, and each template filled with minimal real content parses.',
      'The matching form gets a "Show as: Pairs / Sort into groups" Select bound to payload.presentation.',
      'Block rows use the same friendly labels instead of the raw item type.',
      'An unfinished exercise blocks Save with its errors in place; no placeholder content and no lenient drafts.',
      'An RTL test adds, fills and saves one variant of each type. Checked at 360px. docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'AUTH-017',
    title: 'Lesson editor: chapter outline',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2518,
    dependsOn: ['AUTH-016'],
    goal:
      'The lesson editor groups blocks into chapters, a chapter being a level-1 heading and the blocks ' +
      'under it. No schema or player change (docs/decisions/0125 Decisions 1 and 7).',
    acceptance: [
      'Grouping and the chapter operations (insert into a chapter, move a chapter, delete a chapter, add a chapter) are pure functions over the flat block array in lib/studio, with tests: order round-trips, edge moves are no-ops, the intro group never moves, delete removes exactly the chapter\'s blocks, level-2 headings stay inside their chapter.',
      'The editor shows collapsible chapters with ↑↓, a per-chapter "+ Add block", delete with a confirm that gives the block count, and "+ Add chapter" that asks for the title first.',
      'Ordinary blocks drag within and across chapters; a level-1 heading row is not dragged on its own.',
      'An imported lesson that already uses level-1 headings renders as chapters. The player and the lesson document are unchanged.',
      'An RTL test drags a block across chapters, moves a chapter and deletes one. Checked at 360px. docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'AUTH-018',
    title: 'Delete a draft course',
    milestone: 'M3',
    epic: 'AUTH',
    type: 'task',
    rank: 2519,
    dependsOn: ['AUTH-015'],
    goal:
      'An editor deletes a draft course nobody has played, so test and abandoned courses can be cleaned ' +
      'up (docs/decisions/0125 Decision 8).',
    acceptance: [
      'A migration adds a blocker function (gated by can_edit_course, a named reason per blocker) and delete_course(course, confirm title), which locks the course row, re-checks the blockers and deletes. Written, not applied.',
      'Blockers: status published, and a row in any table that references the course, its lessons, versions or runs. The table list is derived with rg over the migrations (CASCADE and SET NULL alike) and printed in the evidence.',
      'Full protocol, as a rollback-wrapped SQL for the owner: one seeded row per blocker table returns its reason and the course survives; a published course is refused; a non-editor gets forbidden; a clean draft deletes; row counts printed before and after.',
      'delete_course is added to docs/decisions/0124\'s inventory: it never removes an entitled learner\'s access, because entitlements and enrolments block it.',
      'The route purges the course\'s lesson-images folder after the RPC succeeds (service-role client, the account-delete precedent); the course-id path prefix is verified first.',
      'A danger zone in the course editor: while deletable, a dialog that asks for the course title, then back to /studio/courses; otherwise a muted line naming the blocker. docs/ui-decisions.md entry.',
    ],
  },
  // House-first teacher features (owner, 2026-10-15, docs/decisions/0141):
  // everything the partner uses with her own students as the house teacher,
  // all before the cohort dry run (Decision 21). Other teachers are M4.
  {
    key: 'VOICE-008',
    title: 'Choose between voice takes before sending',
    milestone: 'M3',
    epic: 'VOICE',
    type: 'task',
    rank: 2521,
    dependsOn: ['VOICE-005'],
    goal:
      'A learner records several takes, listens, and sends the one they like (docs/decisions/0141 ' +
      'Decision 11). VoiceRecorder.tsx keeps only the last take today; the server keeps one take per ' +
      'enrolment and task (060), and that stays.',
    acceptance: [
      'The voice-task card lists up to 5 takes made on this page, each with a native player and Delete; in send mode each also has "Send this take". A sixth recording asks the learner to delete one first.',
      'One line says takes stay on this device until the page is reloaded. Nothing is written to IndexedDB or localStorage; blob URLs are revoked on delete and on unmount.',
      'Sending, replace-until-feedback, the sent take\'s playback and the lock after published feedback are unchanged: no migration, no route change. Practice mode lists takes the same way, without Send.',
      'The take-list rules (cap, delete, which take is sent) live in a pure lib/voice/ module under vitest.',
      '`npm run budget` before and after for a free lesson and a cohort lesson; the recorder stays a lazy chunk. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'OPS-024',
    title: 'Privacy policy and terms for the house-teacher features',
    milestone: 'M3',
    epic: 'OPS',
    type: 'task',
    rank: 2525,
    dependsOn: [],
    goal:
      'docs/decisions/0141 adds data the live legal text does not cover: every signed-in answer is ' +
      'stored (Decision 7); a linked teacher sees a student\'s answers and scores (Decision 6), which ' +
      '0109 Decision 8 forbids today; messages with exercise snapshots, private groups, homework, ' +
      'custom events and a calendar feed token. One revision, drafted before the cards that ship them.',
    acceptance: [
      'A drafted delta to docs/release/legal/privacy-policy.md for: stored answers (what, who reads them, retention, export, deletion); the student link and what a linked teacher sees; messages and exercise snapshots; groups as private teacher labels, and whether the export carries them; homework; custom events; the .ics feed token.',
      'The legal basis per item, how a learner leaves a link, and what happens to each item after they do.',
      'The §13 materiality check (the OPS-019 precedent) and the notice route from docs/decisions/0095, pre- or post-launch.',
      'terms-of-service.md and subprocessors.md checked: changes drafted, or "none" stated with the reason.',
      'Drafted; the owner signs off before commit.',
    ],
  },
  {
    key: 'PROG-005',
    title: 'Store each signed-in answer',
    milestone: 'M3',
    epic: 'PROG',
    type: 'task',
    rank: 2527,
    dependsOn: ['OPS-024'],
    goal:
      'lesson_attempts (048) stores earned and possible per block, not the answer (docs/decisions/0141 ' +
      'Decision 7). A linked teacher reads answers (TCH-003), and resume and restore (PROG-003, 0088 ' +
      'option B) need them.',
    acceptance: [
      'A migration: nullable `response jsonb` on lesson_attempts; record_lesson_attempts (re-emitted from its latest body) accepts an optional response per element, drops only the response of an element over a fixed size cap, and still caps earned at possible. Written, not applied; migration-number print rule (section header).',
      'The player sends each block\'s response with its attempt; the local attempt store keeps it so the claim path uploads it; an older local entry without one uploads null.',
      'Read access unchanged: the owner-read policy only. The account export includes the response; delete_my_account already deletes the rows (checked, printed).',
      'Full protocol: another user cannot read a response; positive control: the owner reads their own; seeded attempts with and without a response, printed.',
      '`npm run budget` before and after for a free lesson. The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'TCH-001',
    title: 'A learner links to a teacher',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2529,
    dependsOn: ['OPS-024'],
    goal:
      'Groups, homework, messages and answers work only on students who linked to a teacher, after a ' +
      'visible statement of what the teacher sees (docs/decisions/0141 Decision 3). Until seats ' +
      '(TCH-007), a teacher is anyone holding a course_editors row.',
    acceptance: [
      'A migration: a teacher-student link table (teacher, student, linked_at, ended_at, ended_by) and a rotating per-teacher join token stored hashed (the 0107 pattern), with SECURITY DEFINER RPCs to join, leave, remove and rotate. Written, not applied; print rule.',
      'English route /join/[token]: the teacher\'s name, what they will see (docs/decisions/0141 Decision 6) and "Join"; sign-in first, returning to the same page; an invalid or rotated token says so. EN/RU follows the saved choice. `npm run budget` printed.',
      'Claiming a run invite links the learner to the invite\'s creator when that creator edits the course; the invite page shows the same statement before "Join the course".',
      '/my gains "Your teachers" with Leave (confirmed). Studio Learners shows linked students, including those with no activity yet, with a "Linked" pill and Remove, and the teacher\'s join link with Copy and Rotate.',
      'The account export includes links; delete_my_account ends them (re-emitted per the print rule).',
      'Full protocol: a learner cannot link anyone else; a teacher sees only their own links; an ended link stops every TCH read; positive controls printed. The live legal text describes what this card does; if it doesn\'t, stop and ask. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-002',
    title: 'A teacher groups their linked students',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2531,
    dependsOn: ['TCH-001'],
    goal:
      'Private, multi-membership groups of linked students: a Learners filter now and a homework ' +
      'target in TCH-005 (docs/decisions/0141 Decision 12).',
    acceptance: [
      'A migration: teacher-owned groups (name) and memberships; a member must be a live linked student of that teacher; a student may be in several groups. Written, not applied; print rule.',
      'Studio: create, rename and delete a group; add and remove members from the group page and from a learner\'s page; Learners gains a Group filter (URL-driven, the existing filter row).',
      'No learner-facing page shows a group or its name in the app. The learner\'s data export includes the names of groups they are in (docs/decisions/0144 Q2). Everywhere Studio names a group (create, rename, add members), a muted line tells the teacher that students see group names in their data export. A link that ends removes the student from that teacher\'s groups.',
      'Full protocol: another teacher cannot read or change a group; a non-linked user cannot be added; positive controls printed. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-003',
    title: 'A linked student\'s answers and scores in Studio',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2533,
    dependsOn: ['PROG-005', 'TCH-001'],
    goal:
      'For a linked student, the teacher sees every attempt\'s answer per exercise and the best lesson ' +
      'score (docs/decisions/0141 Decision 6). This supersedes 0109 Decision 8 for linked students ' +
      'only; TCH-005 extends the scope to the lessons and courses assigned.',
    acceptance: [
      'A SECURITY DEFINER reader returns a student\'s attempts with responses only to a teacher with a live link to that student, on courses the teacher edits; unlinked, ended-link and other-teacher callers get nothing. Written, not applied; print rule.',
      '/studio/learners/[userId] for a linked student: per lesson the best score and, per exercise, each attempt\'s time, earned/possible and answer. A non-linked learner\'s page is unchanged (no scores).',
      'Answers are rendered as text by a pure lib/ module, one function per item type, read against the lesson version the attempt was made on, under vitest; an attempt with no stored response says so.',
      'Full protocol on seeded attempts (not an empty table): unlinked, ended-link and other-teacher denials with positive controls. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-004',
    title: 'Messages between a linked student and their teacher',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2535,
    dependsOn: ['TCH-001'],
    goal:
      'One conversation per linked pair, in the app, with in-app counts (docs/decisions/0141 ' +
      'Decisions 8, 9 and 17). Telegram pings are TCH-012.',
    acceptance: [
      'A migration: conversations (teacher, student) and messages (author, body, created_at, read_at), written through SECURITY DEFINER RPCs that need a live link to start or post; a 2,000-character cap; a DB rate limit (the 026/038 pattern). An ended link leaves the conversation readable to both and closed. Written, not applied; print rule.',
      'Learner: /my/messages (saved EN/RU) with one conversation per teacher; a dot on the account chip and a count on /my while a teacher reply is unread. The chip stays zero client JS; `npm run budget` before and after for / and /my.',
      'Studio: /studio/messages (conversations newest first, then the thread); the inbox gains "Unanswered questions" (last message from the student) and the nav a badge, both from one cached read. The teacher may write first.',
      'Bodies use the feedback format (**bold**, blank line = paragraph), rendered by FeedbackContentView.',
      'The account export includes the learner\'s conversations; delete_my_account removes the whole conversation, both sides, with its attachments and snapshots (docs/decisions/0144 Q4; re-emitted per the print rule).',
      'Full protocol: a third user cannot read or post; an unlinked learner cannot start one; the rate limit fires; positive controls printed. The live legal text describes what this card does; if it doesn\'t, stop and ask. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-005',
    title: 'Homework: a teacher assigns a lesson or a course and tracks it',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2537,
    dependsOn: ['TCH-002', 'TCH-003', 'PROG-004', 'PROG-006'],
    goal:
      'Assign a lesson or a whole course to students and/or groups, with an optional due date that ' +
      'never locks; done is PROG-004\'s attempted lesson, at any time (docs/decisions/0141 Decisions 13 ' +
      'and 14).',
    acceptance: [
      'A migration: assignments (teacher, course, optional lesson, optional due date, note) with targets (a student or a group); a group\'s open homework applies to a student added later; the content is a course the teacher edits or a published course. Written, not applied; print rule.',
      'TCH-003\'s reader also covers the lessons and courses the teacher assigned to that student, and no more: a teacher who assigned one lesson reads answers for that lesson only, not the rest of its course (docs/decisions/0144; privacy 1.5 section 5). Full protocol: a single-lesson assignment returns nothing for the course\'s other lessons; positive control printed.',
      'Studio: assign from the course editor and from a learner or group page; a homework page lists each assignment with, per student, done or not yet (PROG-004), best score and last activity.',
      'Learner: "Homework" on /my (teacher, lesson or course, due date, ✓ when done, and the access state of a lesson the student cannot open yet); the lesson band shows a "Homework" pill with the due date. Past due reads "Was due <date>" in muted tokens, never destructive ones. Nothing locks.',
      'Full protocol: another teacher cannot see or change an assignment; an unlinked student never receives one; positive controls printed. `npm run budget` before and after for /my and a lesson. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-006',
    title: '"Ask the teacher" from an exercise or voice-task card',
    milestone: 'M3',
    epic: 'TCH',
    type: 'task',
    rank: 2539,
    dependsOn: ['TCH-004', 'TCH-005'],
    goal:
      'A student sends the exercise they are stuck on, with their answer, into the conversation ' +
      '(docs/decisions/0141 Decision 10).',
    acceptance: [
      'Shown only to a linked student whose teacher edits the course or assigned it, with a picker when more than one teacher qualifies; absent for everyone else, including the Studio preview and the demo.',
      'The composer opens with a frozen snapshot: the exercise as rendered and, after Check, the student\'s answer, with an "Include my answer" toggle. The message stores the snapshot, not a reference, so a later lesson edit does not change it.',
      'In both threads the snapshot renders as a read-only card naming the course, lesson and "Exercise N", linking to the lesson.',
      'The link and composer load lazily: `npm run budget` before and after for a free lesson, unchanged for a visitor who is not linked.',
      'Snapshot building lives in a pure lib/ module under vitest, one case per item type and the voice task. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'COH-014',
    title: 'A teacher adds dated events to a run or a group',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2541,
    dependsOn: ['TCH-002'],
    goal:
      'The "other significant dates" ("Test day", "No call this week") for the calendar ' +
      '(docs/decisions/0141 Decision 15).',
    acceptance: [
      'A migration: events (title, starts_at, optional ends_at, optional link; scope a run or a TCH-002 group), written through SECURITY DEFINER RPCs that check can_edit_course for a run and ownership for a group. Written, not applied; print rule.',
      'Studio: add, edit and delete on the runs page (per run) and on the group page.',
      'Readable by the run\'s live enrolees or the group\'s members only, through one SQL reader.',
      'Full protocol: another run\'s enrolee, a revoked enrolee and a non-member see nothing; positive controls printed. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'COH-015',
    title: 'Calendar on /my and in Studio',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2543,
    dependsOn: ['COH-014', 'TCH-005'],
    goal: 'One view of the dates that matter, for a learner and for a teacher (docs/decisions/0141 Decisions 15 and 16).',
    acceptance: [
      'One SQL read of a viewer\'s dated events: run start and end, every week\'s opening (the _lesson_access_at formula, past weeks included), calls by course_calls\' rules, homework due dates and COH-014 events. A learner gets their own; a teacher gets those across the courses they edit and their groups.',
      'A server-rendered month grid at sm and up and an agenda list on a phone, on /my and at /studio/calendar; the month is in the URL; each event links to its lesson, call or homework.',
      'Days are placed in the viewer\'s time zone; how the server learns it (cookie or hydration) is decided in the card and recorded in docs/decisions/.',
      'No new dependency; app/components/ui/calendar.tsx is not used. `npm run budget` before and after for /my. Usable at 360px (no horizontal scroll, printed); docs/ui-decisions.md entry.',
      'Full protocol on the reader: a call never reaches a basic enrolee; another teacher\'s events never appear; positive controls printed.',
    ],
  },
  {
    key: 'COH-016',
    title: 'A private .ics calendar feed',
    milestone: 'M3',
    epic: 'COH',
    type: 'task',
    rank: 2545,
    dependsOn: ['COH-015'],
    goal: 'The same events in Google or Apple Calendar through a subscription URL (docs/decisions/0141 Decision 16).',
    acceptance: [
      'A migration: a per-user feed token stored hashed, created and rotated through an RPC; "Subscribe in your calendar" with Copy and Rotate on /my\'s calendar and in Studio. Written, not applied; print rule.',
      'An unauthenticated GET /api/calendar/<token>.ics (in proxy.ts publicRoutes) returns COH-015\'s events for the token\'s user as RFC 5545 VEVENTs with stable UIDs; a rotated or unknown token returns 404.',
      'The .ics builder is a pure lib/ module under vitest (escaping, line folding, UTC times).',
      'The account export says whether a token exists, never the token; account deletion removes it.',
      'Full protocol: one user\'s token never returns another\'s events; positive control: the owner subscribes from a phone calendar on production and sees a call. The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'OPS-020',
    title: 'Cohort dry run on production (M3 exit)',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 2590,
    dependsOn: [
      'ANON-016', 'CNT-011', 'COH-001', 'OPS-019', 'VOICE-002', 'VOICE-001', 'ANON-010', 'OPS-018',
      'CNT-012', 'CNT-014', 'AUTH-009', 'ANON-011', 'COH-002', 'AUTH-010', 'COH-003', 'COH-004',
      'CNT-013', 'VOICE-003', 'VOICE-004', 'VOICE-005', 'VOICE-006', 'VOICE-007', 'COH-005', 'PROG-001',
      'AUTH-011', 'ANON-012', 'OPS-010', 'SHELL-020', 'SHELL-021', 'AUTH-012',
      // House-first teacher features (docs/decisions/0141 Decision 21).
      'VOICE-008', 'PROG-004', 'PROG-006', 'OPS-024', 'PROG-005', 'TCH-001', 'TCH-002', 'TCH-003', 'TCH-004',
      'TCH-005', 'TCH-006', 'COH-014', 'COH-015', 'COH-016',
    ],
    goal: 'Rehearse a whole cohort on production with test accounts on real phones.',
    acceptance: [
      'A run whose start is in the past, so weeks 1-2 are open and week 3 shows its date.',
      'One basic and one extended learner invited; claims made inside Telegram\'s in-app browser and in Safari.',
      'Recording and sending from iOS and Android; the partner reviews on her own device; feedback appears; the extended learner sees the next call; the final screen shows before/after; the learners page shows all of it.',
      'One learner is revoked and their access is gone; a learner in another run keeps theirs.',
      'The partner as house teacher (docs/decisions/0141): a test student links through her join link, is put in a group and gets a lesson as homework with a due date; records three voice takes and sends the second; asks about an exercise from its card and gets her reply; she sees the student\'s answers in Studio; both calendars and the .ics feed show a call, a week opening and the due date.',
      'Every row involved is printed. The production `npm run budget` table is pasted, and free routes are unchanged from their M2 figures.',
    ],
    notes:
      'Writes to production: owner-run, or explicitly authorised at the time (a stop under CLAUDE.md). ' +
      'COH-006 is deliberately not a dependency.',
  },
  // ------------------------------------------- M4 (progression & polish) ---
  // M3's shared rules (full protocol, migration numbering, budgets, legal
  // text) apply here unchanged.
  {
    key: 'AUTH-013',
    title: 'Studio learner page: activity and recordings',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 2600,
    dependsOn: ['AUTH-011', 'VOICE-006'],
    goal: 'One page per learner with everything the author may see about them (docs/decisions/0109 Decisions 8, 13).',
    acceptance: [
      '/studio/learners/[userId], opened from the roster: AUTH-011\'s columns broken down per lesson, for courses the caller edits only. No scores (0109 Decision 8).',
      'Every recording of that learner in those courses with its feedback and its draft/published state; before/after side by side where the voice block sets `compare`; a purged recording renders as removed (COH-005\'s rule). Signed-URL playback with VOICE-004\'s expiry; no download control.',
      'Full protocol: an editor of course B gets a 404 and zero rows for a learner who only touched course A; positive control: the editor of A sees them.',
      'Usable at 360px. English chrome. A docs/ui-decisions.md entry.',
      'The live legal text describes what this card does; if it doesn\'t, stop and ask.',
    ],
  },
  {
    key: 'AUTH-014',
    title: 'Studio course stats: lesson funnel and per-exercise averages',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 2610,
    dependsOn: ['SHELL-020'],
    goal:
      'Show the author which lesson loses learners and which exercise is broken or too hard, ' +
      'without identifying anyone (docs/decisions/0109 Decision 9).',
    acceptance: [
      'One SQL function gated on can_edit_course, for one course: per lesson, distinct signed-in learners who opened it (lesson_opens) and who attempted it (lesson_attempts); per practice block, the average earned/possible across distinct learners, NULL when fewer than 5 distinct learners attempted it. How lesson versions are combined is decided and recorded.',
      'The threshold is enforced in SQL, not the UI. Full protocol: a seeded block with 4 learners returns no average and one with 5 returns it; a non-editor and an editor of another course get zero rows; positive control: the editor of the course.',
      'At /studio/courses/[id]/stats. The page says the averages cover signed-in learners only (anonymous attempts stay in the browser). English chrome.',
      'privacy-policy.md:287 ("nothing else in the Service reads another learner\'s attempts") is revised to cover aggregates, with a materiality check under section 13 (the OPS-019 precedent). Stop and ask before the text changes.',
    ],
  },
  {
    key: 'PROG-002',
    title: 'Learner home: my courses, progress and feedback',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 2620,
    dependsOn: ['SHELL-021', 'VOICE-005'],
    goal:
      'A signed-in learner sees their courses in one place, on the English surface, reusing Studio\'s ' +
      'components but not its shell (docs/decisions/0109 Decision 2).',
    acceptance: [
      '/my lists the learner\'s courses: self-paced courses they attempted, cohort runs they are enrolled in, and granted courses. Per course, the two progress numbers (lessons attempted of total; average over attempted lessons), never blended.',
      'Published feedback received, and the next call for an extended enrolee, read through the existing SQL paths (course_calls, the submission read path); no access rule decided in TypeScript.',
      'Under the English root layout, with its own auth guard (0049\'s revisit clause): a signed-out visitor goes to /login?next=/my. `/my` is checked against next.config.ts\'s 308 list.',
      'AccountMenu links to /my for every signed-in learner, with no client JS. A new budget entry for /my with its `npm run budget` figure; /, a free course page and a free lesson unchanged.',
      'Chrome language: stop and ask (docs/handoff.md, "Audience and language", forbids extending the toggle without asking).',
    ],
  },
  // ------------------------------------------------ milestone-less chores ---
  {
    key: 'OPS-021',
    title: 'Delete or archive docs/instruction_external_LLM_course.txt',
    epic: 'OPS',
    type: 'task',
    rank: 3030,
    dependsOn: [],
    goal:
      'The file describes the retired Colloquiz stages schema (lines 4-5, 55), not the lesson document; ' +
      'the live drafting prompt is prompts/draft-lesson.md (docs/decisions/0028). Found in the M3 audit.',
    acceptance: [
      '`rg -n instruction_external_LLM_course` over the repo is printed before; every reference is removed or repointed to prompts/draft-lesson.md.',
      'The file is deleted, or moved under an archive path with a header saying it is retired; the card records which.',
    ],
    notes: 'No milestone (the OPS-011 shape), so next-card never picks it.',
  },
  // -------------------------------------------------------------- INFRA ---
  {
    key: 'INFRA-001',
    title: 'Measure storage, egress and plan',
    epic: 'INFRA',
    type: 'task',
    rank: 3000,
    dependsOn: ['OPS-011'],
    goal:
      'Outside the milestones (see OPS-011 for why this card has no ' +
      'milestone field). Self-hosting Postgres on AWS is explicitly NOT the ' +
      'starting point; measurement is.',
    acceptance: [
      'Print the database size, each bucket\'s size, monthly egress, and the Supabase plan.',
      'On the free plan, record the inactivity-pause behaviour as a launch risk.',
      'Set trigger thresholds (e.g. 60% of any limit) that open INFRA-003.',
      'Must run before OPS-010.',
    ],
  },
  {
    key: 'INFRA-002',
    title: 'Resize and convert images at upload',
    epic: 'INFRA',
    type: 'task',
    rank: 3010,
    dependsOn: ['INFRA-001'],
    goal: 'Bound per-image storage and egress cost before volume grows.',
    acceptance: [
      'Lesson images and covers are resized to a maximum width and converted to WebP on upload.',
      'Before/after byte sizes for the existing bucket contents are printed.',
      'New npm dependency (e.g. sharp), so stop and ask.',
    ],
  },
  {
    key: 'INFRA-003',
    title: 'Storage and hosting when a threshold fires',
    epic: 'INFRA',
    type: 'decision',
    rank: 3020,
    dependsOn: ['INFRA-001'],
    goal: 'Opened only by INFRA-001\'s trigger.',
    acceptance: [
      'Options, in order: upgrade the Supabase plan; move images to an egress-free object store; self-host.',
      'Self-hosting costs rebuilding auth, RLS roles (auth.uid(), anon, authenticated), PostgREST and Storage. That cost is stated with evidence.',
      'Local Docker Postgres already exists through the Supabase CLI (supabase start), so "easier local testing" is not an argument for it.',
    ],
  },
  // ----- VIS ---
  {
    key: 'VIS-001',
    title: 'Course cover: crop to 16:9 on upload',
    milestone: 'M2',
    epic: 'VIS',
    type: 'task',
    rank: 2185,
    dependsOn: [],
    goal:
      'Covers render at 16:9 in four places (admin preview, CourseCard, ' +
      '/courses/[slug], OG 1200×630), all object-cover, but the upload stores ' +
      'whatever the author picked — any other ratio is silently center-cropped ' +
      'and small sources upscale blurry. Let the author choose the framing at ' +
      'upload and store an image that already has the right shape and resolution.',
    acceptance: [
      'Picking a cover opens a crop dialog locked to 16:9 with drag and zoom (mouse and touch). Confirm uploads the cropped image; Cancel uploads nothing.',
      'Stored output is 16:9, width = min(crop width, 1920), never upscaled; JPEG (not WebP — Satori, the share-image renderer, cannot decode WebP; see lib/courseCoverCanvas.ts). Evidence: printed content-type and pixel dimensions of an uploaded object.',
      'A crop area below 960×540 source px is blocked with a message; below 1600 px wide shows a non-blocking warning.',
      'Source files up to 20 MB (PNG/JPEG/WebP) are accepted; the uploaded output still passes validateLessonImageFile (5 MB). Bucket limits are unchanged.',
      'A portrait phone photo carrying EXIF rotation crops upright.',
      'The crop library loads only when the dialog opens and appears in no English route: `npm run budget` before/after printed, every English route unchanged.',
      'Deferred cover deletion (pendingCoverDeletion) is unchanged: an unsaved or cancelled swap deletes nothing.',
      'The per-course share image (og:image) still renders for a course with a cropped cover. Verified by GETting the og:image URL (not HEAD — HEAD returns 200 even when the actual body generation throws) and decoding the response as an image. A cover URL Satori cannot decode (isOgDecodableCoverUrl) falls back to the branded gradient card instead of a 500.',
      'Crop math lives in lib/courseCover.ts under vitest; `npm run check` exits 0.',
      'Decision doc records destructive crop vs stored crop rect, 16:9 as the single cover ratio (OG trim), output size and minimums.',
    ],
    notes:
      'Lesson images (theory image block, image matching) are out of scope — they render at natural aspect. ' +
      'Existing covers are not migrated; the author re-uploads to reframe.',
  },
  {
    key: 'VIS-002',
    title: 'Cover dialog: fit mode, display-based size rule, live preview',
    milestone: 'M2',
    epic: 'VIS',
    type: 'task',
    rank: 2186,
    dependsOn: ['VIS-001'],
    goal:
      'VIS-001 blocked any image whose 16:9 crop was under 960×540, and told ' +
      'the author to "zoom out" when she couldn\'t: an 829px square image was ' +
      'unusable. Square and portrait images could only be cropped, never shown ' +
      'whole. Add a fit mode with a blurred fill, replace the fixed minimum with ' +
      'a rule based on where the cover is displayed, and show a live preview of ' +
      'the exact output.',
    acceptance: [
      'Zoom can go below 1, down to the zoom where the whole image fits the 16:9 frame; a "Fit whole image" / "Fill frame" control jumps between the two ends. The area outside the image is filled with a blurred, darkened copy of it.',
      'Output stays 16:9 JPEG at 1 source px per output px, width capped at 1920, never upscaled. Evidence: an 829×829 source fitted → 1474×829 (sharp metadata), plus the file opened and looked at.',
      'Size rule on output width: <480 blocked; 480–799 soft; 800–1599 phone_ok; ≥1600 ok. A message suggests "zoom out" only when zoom is above its minimum.',
      'The dialog shows a catalogue-card-sized preview drawn by the same function that renders the upload.',
      'Crop maths (fit zoom, draw plan, size rule) lives in lib/courseCover.ts under vitest.',
      'No effect-driven state added; set-state-in-effect suppressions stay at 1.',
      'Share image for a fitted cover: GET + decode → 200 png 1200×630 showing the fitted cover.',
      'Decision doc supersedes 0074 §5.',
    ],
    notes: 'Solid-colour fill was considered and not built; blurred fill only.',
  },
  // ----------------------------------- desktop UX run, 2026-10-12 ---
  // Found on colloquiz.app at 1440×900 (Edge, Windows) while playing
  // Future Imperfect signed out then signed in. The clear visual bugs from
  // the same run were fixed in 777edcc..e0f81b7; these are what was left.
  {
    key: 'SHELL-022',
    title: 'Hero stays still when the demo is answered',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2630,
    dependsOn: [],
    goal:
      'Answering the landing\'s hero demo grows its card by about 37px (the feedback line and ' +
      '"Try again"). The hero grid is `items-center` (app/(english)/LandingContent.tsx:105), so the ' +
      'headline column re-centres and the value strip moves down with it: the page jumps on a ' +
      'visitor\'s first interaction.',
    acceptance: [
      'Answering the demo, right or wrong, moves nothing outside the demo card: the h1, the CTA row and the value strip keep their y position, measured before and after at 1440 and 360.',
      'The demo card does not change width or shift sideways on answer.',
      '`npm run budget` printed: `/` stays within its 180 KB budget (179.0 KB on 2026-10-12, so the fix has under 1 KB).',
      'Recorded in docs/ui-decisions.md (it changes the 0078 landing layout).',
    ],
  },
  {
    key: 'PLAY-013',
    title: 'Typed gaps keep their line breaks on Check',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2640,
    dependsOn: [],
    goal:
      'SlotsRenderer adds a ✓/✗ after each typed gap only on Check ' +
      '(app/components/lesson-player/practice/SlotsRenderer.tsx:270-272), so the sentence reflows: ' +
      'in lesson 5 "(walk) on" moved to the next line. Reserving the space up front, as e0f81b7 did ' +
      'for True/False rows, would put visible gaps into the unanswered sentence, so this needs a ' +
      'design choice. The "Gap N:" label and its "Why?" also sit on different baselines.',
    acceptance: [
      'Each typed item\'s line breaks are identical before and after Check, at 1440 and 360, on lesson 5\'s typed items (measured, not eyeballed).',
      'The unanswered sentence has no extra space after a gap that reads as part of the sentence.',
      '"Gap N:" and "Why?" share a baseline.',
      'The drag-input slots variant behaves the same, or the card records why it differs.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-014',
    title: 'Lesson page does not repeat the lesson title under the band',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2650,
    dependsOn: [],
    goal:
      'Every Future Imperfect lesson opens with a level-1 heading equal to its title, so the page shows ' +
      '"True or false?" in the band and again directly under it. A level-1 heading is also a chapter ' +
      'since AUTH-017 (docs/decisions/0128), so the rule must be narrow.',
    acceptance: [
      'On the public lesson page, a first block that is a level-1 heading whose text equals the lesson title (trimmed, case-insensitive) is not rendered; any other first heading still is.',
      'The admin preview hides it the same way, since the preview is the learner\'s view; the lesson document and the editor outline are unchanged.',
      'The rule is a pure function in lib/ under vitest; an RTL test shows the duplicate gone and a differing first heading kept.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'SHELL-023',
    title: 'No sideways shift between pages with and without a scrollbar',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2660,
    dependsOn: [],
    goal:
      'With classic 15px scrollbars (Windows), a page with no vertical scrollbar (lesson 8\'s paid ' +
      'notice, /login, /my, the 404) is 15px wider than one with, so centred content moves 7-8px ' +
      'between pages: the lesson band text sat at x=384 on lesson 8 and x=377 on lesson 1 at 1440. ' +
      'The usual fix, `scrollbar-gutter: stable`, leaves an empty 15px strip beside the full-bleed ' +
      'gradient bands on short pages.',
    acceptance: [
      'Before implementation the owner chooses: the gutter (with the strip beside bands), an alternative, or accepting the shift. Stop and ask.',
      'If fixed: the wordmark\'s x is identical on lesson 8 and lesson 1 at 1440 in Edge on Windows, and on /, a course page and /my (measured).',
      'Overlay scrollbars and phones unchanged: at 360px the page still has no horizontal scroll.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'ANON-017',
    title: 'Sign-in from the English surface looks like the English surface',
    milestone: 'M4',
    epic: 'ANON',
    type: 'task',
    rank: 2670,
    dependsOn: [],
    goal:
      '"Already have an account? Sign in" on a finished lesson opens /login?next=<lesson>, which renders ' +
      'the Colloquiz quiz-app screen (AuthLeftPanel in app/(colloquiz)/(auth)/AuthScreen.tsx): "Your ' +
      'advertisement won\'t be here / However, you can try out some quizzes", Mathematics/Physics/CS ' +
      'chips, tab title "Colloquiz", and nothing about the lesson or saving progress. A learner from a ' +
      'reel meets a different product at the moment of conversion. The password field\'s "••••••••" ' +
      'placeholder also reads as a pre-filled password.',
    acceptance: [
      '/login and /signup with a `next` on the English surface (/, /courses/..., /my, /invite/..., /runs/...) show an English-surface panel: the Alliengll wordmark, no subject chips, no "advertisement" copy, and a line saying the learner\'s progress will be saved.',
      'With no such `next`, or an /app `next`, the Colloquiz screen is unchanged.',
      'The password field has no dot placeholder on either variant.',
      'Sign-in still returns to `next` (ANON-016\'s paths unchanged), verified by signing in from a finished lesson.',
      '`npm run budget` printed: /login within its 380 KB budget, English routes unchanged.',
      'Copy language: stop and ask (lesson chrome is English; the course page follows the EN/RU choice).',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PROG-004',
    title: 'What counts as an attempted lesson (theory-only, partial, the label)',
    // Moved from M4 (owner, 2026-10-15, docs/decisions/0141 Decision 14):
    // homework's "done" (TCH-005) uses this definition.
    milestone: 'M3',
    epic: 'PROG',
    type: 'decision',
    rank: 2523,
    dependsOn: [],
    goal:
      'Signed-in run on Future Imperfect, 2026-10-12. (1) Lessons 4 and 7 have no exercises, so they ' +
      'never produce an attempt: after lesson 4 was read to the end the course page still counted ' +
      '"4 из 8" without it, and completion ("every lesson attempted", docs/handoff.md) is unreachable ' +
      'for this course. (2) Lesson 5 showed "Лучший: 75%" and counted as attempted after 2 of its 25 ' +
      'exercises, because a lesson score covers answered blocks only ' +
      '(lib/lessonPlayer/session.ts:30-35). (3) The course hero labels the count "пройдено уроков" ' +
      '(completed), which overstates "attempted".',
    acceptance: [
      'Options for theory-only lessons, with evidence: counted on reaching the end, a "Mark as read" control, a self-check counting, or excluded from the total.',
      'Options for partial attempts: keep best-of-answered, show "in progress N of M" until every exercise is answered, or score over the whole lesson (docs/handoff.md, "Item types": the denominator is constant).',
      'Options for the label, RU and EN ("пройдено" vs "начато" or another word).',
      'Each option states what changes in SQL (the course progress read path) versus TypeScript, and what an already-recorded attempt becomes.',
      'The owner decides; the decision is written to docs/decisions/.',
    ],
  },
  {
    key: 'PROG-006',
    title: 'Implement the complete-lesson rule (0143)',
    milestone: 'M3',
    epic: 'PROG',
    type: 'task',
    rank: 2524,
    dependsOn: ['PROG-004'],
    goal:
      'PROG-004 decided what counts (docs/decisions/0143): a lesson with exercises is complete when ' +
      'every exercise has been answered at least once, on any version the learner played; a lesson ' +
      'with none is complete when the learner has a lesson_opens row (056). An in-progress lesson ' +
      'counts toward no "N of M", average or homework done, and shows "N из M заданий" with no score.',
    acceptance: [
      'Before writing the migration, confirm with the owner that 056 is applied to the hosted project (probe PostgREST or ask; do not assume).',
      'One migration re-emitting get_course_attempt_summary (050), learner_roster (063), the learner detail (064) and course_stats (065) from their latest bodies with the 0143 rule; the exercise count comes from the played version\'s own document, not lessons.published_item_count. Written, not applied; migration-number and re-emitted-body print rule (section header).',
      'Full protocol on seeded data: a lesson answered in full on a superseded version stays complete after a republish; a partial lesson is excluded; a zero-exercise lesson with and without an open row; an anonymous-migrated attempt with no open row still completes; positive controls printed, no check passes on an empty result.',
      'Copy: RU stays "пройдено уроков"; EN becomes "lessons completed" in app/(english)/courses/[courseSlug]/courseCopy.ts (lines 78, 122) and app/(english)/my/myCopy.ts (lines 47, 70); a new in-progress tile string "N из M заданий" (EN/RU per the surface). Copy language: stop and ask if the EN wording of the tile is not given.',
      'Course page and /my show the in-progress tile without a score and exclude it from the two progress numbers; completeness comes from SQL, never recomputed in TypeScript. Usable at 360px; docs/ui-decisions.md entry; npm run budget printed for the touched English routes.',
    ],
  },
  {
    key: 'PROG-003',
    title: 'Resume where the learner left off',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 2690,
    dependsOn: ['PROG-004', 'PROG-006'],
    goal:
      'After five lessons the course page CTA still read "Начать первый бесплатный урок" and opened ' +
      'lesson 1: the CTA is always the first open lesson ' +
      '(app/(english)/courses/[courseSlug]/page.tsx:120-131). /my\'s course card has no continue ' +
      'action, and an anonymous visitor\'s course page ignores the attempts in their browser (no ✓, ' +
      'same CTA). Depends on PROG-004: "the next unattempted lesson" would otherwise stop for good on ' +
      'theory-only lesson 4.',
    acceptance: [
      'Once any lesson of the course is attempted, the course-page CTA reads "Continue: <title>" / "Продолжить: <title>" and opens the first open lesson not yet attempted (as PROG-004 defines it), or the last opened lesson when all are attempted.',
      '/my\'s course card carries the same action.',
      'An anonymous visitor gets the same CTA and the per-row ✓ from the local attempt store, without a layout shift.',
      'A cohort learner\'s scheduled lessons are never the target.',
      '`npm run budget` printed for the course page and /my, within budget.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-015',
    title: 'Show the right answer on a wrong sub-part',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2700,
    dependsOn: [],
    goal:
      'A wrong True/False row, matching pair, typed gap or ordering position shows ✗ and "Why?" but not ' +
      'the right answer, so the learner opens "Why?" and infers it. Multiple choice already marks the ' +
      'correct option, and the sort renderer shows "Correct: <bucket>" (docs/decisions/0060).',
    acceptance: [
      'A wrong matching pair shows "Correct: <right side>" under the placed answer, in the sort renderer\'s style.',
      'A wrong typed or dragged gap shows an accepted answer next to the learner\'s.',
      'A wrong ordering row shows its correct position.',
      'A wrong True/False row marks the correct choice.',
      'Copy is English lesson chrome in lib/alliengll/copy.ts; no new tokens.',
      'An RTL test per renderer covers the wrong state; `npm run budget` printed for a lesson route, within budget.',
      'Recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-016',
    title: 'Answer review names its exercise and row',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2710,
    dependsOn: [],
    goal:
      'The completion card\'s "Answer review" lists bare explanations ("Invented. It sounds plausible, ' +
      'but…") with no pointer to the exercise or row they explain; on a long lesson the learner cannot ' +
      'map them back.',
    acceptance: [
      'Each entry is headed by its exercise number and sub-part ("Exercise 1 · 6", "Exercise 9 · Gap 2") and shows the statement or prompt it explains, cut to one line.',
      'Entries keep document order, and correct sub-parts stay out (docs/decisions/0058 Decision 2 unchanged).',
      'Each entry links to its exercise card on the page.',
      'An RTL test on LessonCompletion; recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-017',
    title: 'Desktop matching: rows and bank side by side',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2720,
    dependsOn: [],
    goal:
      'Desktop is the main platform (owner, 2026-10-12). The matching bank sits under the rows and ' +
      'sticks to the viewport bottom (docs/decisions/0039 Decision 5), so on a 900px screen it covers ' +
      'rows while the learner works (up to 220px with three lines of chips). docs/decisions/0055 ' +
      'rejected a side-by-side layout because phone traffic saw no benefit; that premise does not hold ' +
      'on desktop.',
    acceptance: [
      'At `lg` and up, rows sit left and the bank right, the bank sticky below the progress strip; no row or chip is covered at any scroll position (measured at 1440×900 on lessons 2, 3 and 6).',
      'Below `lg` the stacked layout is unchanged.',
      'The card records whether practice blocks get a wider band at `lg` than the 672px reading column (0043, 0079 Decision 11), and why.',
      'Tap-to-fill and drag both still work; the RTL tests pass, extended for the new layout.',
      'A decision doc supersedes 0055\'s side-by-side rejection; docs/ui-decisions.md updated.',
    ],
  },
  {
    key: 'PAY-001',
    title: 'A gated lesson tells the learner how to get in',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 2730,
    dependsOn: [],
    goal:
      'Lesson 8 of Future Imperfect (access "entitled") shows only "This lesson opens when you buy the ' +
      'course." and "Back to course": no price, no way in, no link. Its course-page row has no cue at ' +
      'all, while the other seven say "Бесплатно". docs/decisions/0079 Decision 8 deferred a buy CTA ' +
      'to M3; M3 then moved paid access outside the app for cohorts (docs/handoff.md, "Payments"), ' +
      'which leaves a self-paced paid lesson a dead end.',
    acceptance: [
      'A course can carry an author-set "how to get access" link; reuse how_to_join_url if it fits, otherwise a new column is a schema change, so stop and ask.',
      'The paid notice shows that link as its primary action when set, and today\'s copy alone when not.',
      'The course page marks a lesson the visitor cannot open (paid or sign-in), not only the free ones; an all-free course page is unchanged.',
      'The cue reads the same SQL access state the lesson page uses; nothing about access is decided in TypeScript.',
      '`npm run budget` printed for the course page; recorded in docs/ui-decisions.md.',
    ],
  },
  {
    key: 'PLAY-018',
    title: 'True/False buttons say which statement they answer',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 2740,
    dependsOn: [],
    goal:
      'Each True/False row\'s buttons are named only "True" and "False" (aria-pressed), so a screen ' +
      'reader hears "True, toggle button" eight times with no statement ' +
      '(app/components/lesson-player/practice/SelectionGridRenderer.tsx).',
    acceptance: [
      'Each row is a group labelled by its statement, or each button\'s accessible name includes the row number and statement.',
      'An RTL test finds a button by an accessible name that includes its statement.',
      'No visual change.',
    ],
  },
  // Other teachers on manual seats (owner, 2026-10-15, docs/decisions/0141):
  // the house-first features (M3) opened to teachers other than the partner.
  {
    key: 'OPS-025',
    title: 'Teacher terms and data roles (gates the first external teacher)',
    milestone: 'M4',
    epic: 'OPS',
    type: 'decision',
    rank: 2750,
    dependsOn: ['OPS-024'],
    goal:
      'An external teacher brings their own students and sees their answers (docs/decisions/0141 ' +
      'Decisions 1, 6 and 19). Whether a teacher is a separate controller or the platform their ' +
      'processor, and what a teacher agrees to, is not covered by the live legal text.',
    acceptance: [
      'Options with evidence: the platform as sole controller with teachers as its authorised users; the teacher as controller and the platform as processor (a DPA); joint control.',
      'For each: what the teacher signs, what the privacy policy tells a linked student, what changes in 0141 Decisions 6 and 7, and what account export and deletion must then do.',
      'Whether a teacher may contact students outside the app, and what the platform does on a complaint about a teacher.',
      'Output: a decision file, draft teacher terms for the owner, and the docs/handoff.md delta. No external teacher is onboarded before the owner decides.',
    ],
  },
  {
    key: 'TCH-007',
    title: 'Author seats and /studio/authors',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2760,
    dependsOn: [],
    goal:
      'An admin adds, extends and freezes teachers on manual seats; a seat is what lets a non-admin ' +
      'create courses (docs/decisions/0141 Decisions 1, 2 and 18).',
    acceptance: [
      'A migration: seats (user, kind house or teacher, public name, expires_at nullable, notes, granted_by, created_at) with admin-only writes through SECURITY DEFINER RPCs; create_course (067, re-emitted) requires an active seat or admin; every existing course_editors holder is backfilled as an open-ended teacher seat (count printed). Written, not applied; print rule.',
      '/studio/authors, admin-only (Studio\'s 404 otherwise), with a nav entry for admins: one row per seat with kind, public name, expiry state (active, expires in N days, lapsed), courses and linked-student counts; add by email; edit name and notes; extend; freeze now (expiry set to now). The owner marks the house seat on the page, not in a migration.',
      'Full protocol: a non-admin cannot read or change seats; a user without a seat cannot create a course; positive controls printed. Usable at 360px; docs/ui-decisions.md entry.',
    ],
    notes: 'Do not add an external teacher on production before OPS-025 is decided.',
  },
  {
    key: 'TCH-008',
    title: 'A lapsed seat freezes the teacher\'s Studio',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2770,
    dependsOn: ['TCH-007'],
    goal:
      'When a seat\'s expiry passes, the teacher can read but not change anything, and nobody loses ' +
      'access (docs/decisions/0141 Decision 4).',
    acceptance: [
      'One SQL predicate (active seat or admin) on every Studio write path: lesson and course edits, publish, runs, calls, invites, grants, homework, groups, events, join-link rotation. Re-emitted bodies per the print rule; written, not applied.',
      'Unchanged by a lapse: published courses, entitlements, enrolments, links, the teacher\'s reads, and replies in existing conversations and to voice recordings. A student cannot start a new conversation with a lapsed teacher.',
      'Studio shows a read-only banner with the expiry date; write controls are disabled with the reason.',
      'Full protocol: every write path refused for a lapsed seat, with a positive control by the same teacher after renewal; a learner\'s lesson access before and after the lapse, printed. The anonymous-path rows re-run if a lesson policy is touched.',
    ],
  },
  {
    key: 'TCH-009',
    title: 'A teacher grants a linked student access to their course',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2780,
    dependsOn: ['TCH-007', 'TCH-001'],
    goal:
      'A self-paced paid course is opened by its teacher for a student who paid them, through ' +
      'course_entitlements (source grant). The entitlement function is unchanged (docs/decisions/0141 ' +
      'Decision 5).',
    acceptance: [
      'A SECURITY DEFINER RPC grants or revokes a course_entitlements grant on a course the caller edits, for a live linked student only. Written, not applied; print rule.',
      'Studio: Grant and Revoke per course on a linked student\'s page, and the grantees per course. The entitlement SQL function and RLS are untouched (diff printed).',
      'Full protocol: another teacher\'s course and an unlinked user are refused; a granted student opens an entitled lesson and a revoked one does not; the anonymous-path rows re-run. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-010',
    title: 'Listed courses: the catalogue shows promoted courses only',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2790,
    dependsOn: ['TCH-007'],
    goal:
      'A teacher\'s course opens by its link but stays out of the public catalogue until an admin ' +
      'promotes it (docs/decisions/0141 Decision 1).',
    acceptance: [
      'A migration: courses.listed (default false), backfilled true for every course published when it is applied (counts printed before and after); an admin-only RPC sets it. Written, not applied; print rule.',
      'The landing catalogue, the hero CTA\'s course and the catalogue read listed courses only; an unlisted published course still opens by its URL.',
      'Homework (TCH-005) offers the teacher\'s own courses and listed courses only.',
      'An admin toggle on /studio/authors and in the course editor. `npm run budget` before and after for /; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'TCH-011',
    title: '"By <name>" on a teacher\'s course page',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2800,
    dependsOn: ['TCH-007'],
    goal: 'A non-house teacher\'s course says whose it is (docs/decisions/0141 Decision 20).',
    acceptance: [
      'The course hero shows "By <public name>" / "Автор: <public name>" from the seat of the course\'s author_id (set by create_course, 067); a house course or a course without an author shows nothing. Read through SQL.',
      'The catalogue card is unchanged. `npm run budget` before and after for a course page; usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  // Telegram pings for the teacher features: at the bottom of M4 with the
  // reminders (docs/decisions/0141 Decisions 17 and 21).
  {
    key: 'TCH-012',
    title: 'Telegram ping: a new message or reply',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2910,
    dependsOn: ['COH-010', 'TCH-004'],
    goal:
      'A message (TCH-004) reaches the other side through the bot, for anyone who linked it (COH-010). ' +
      'A Studio user can link the bot too.',
    acceptance: [
      '"Get messages in Telegram" in Studio links a teacher\'s chat through the COH-010 table and webhook.',
      'A new message pings the recipient once, in the language saved at link time, with a link to the conversation, after the post succeeds; a send failure never fails the post; at most one ping per conversation per hour while unread (sent log).',
      'Wording in a pure lib/ module under vitest, EN and RU. Live: a message to a linked test account arrives on production (printed).',
    ],
  },
  {
    key: 'TCH-013',
    title: 'Telegram ping: new homework and due tomorrow',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2911,
    dependsOn: ['COH-012', 'TCH-005'],
    goal: 'Homework (TCH-005) reaches a linked student through the bot.',
    acceptance: [
      'Assigning homework pings each linked, not-stopped target student once (sent log per assignment and student), after the assignment is saved.',
      'The daily cron (COH-012) sends one "due tomorrow" ping per not-done homework due in the next 24 hours, in the student\'s saved time zone; done homework sends nothing.',
      'Printed on seeded data: one ping per student across two cron runs; a done or unlinked student gets none.',
    ],
  },
  {
    key: 'TCH-014',
    title: 'Offer the Telegram reminders panel to a learner with a teacher link',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 2912,
    dependsOn: ['TCH-012', 'TCH-013'],
    goal:
      'The panel on /my is shown to an enrolee only (app/(english)/my/page.tsx, hasEnrolment; 0173 Decision 3), so a student ' +
      'whose only tie is a teacher link can never link the bot and gets no message or homework pings. 0177 and 0199 both flagged it.',
    acceptance: [
      '/my shows the Telegram reminders panel to a signed-in learner with an active teacher link, a teacher conversation or homework assigned to them, as well as to an enrolee; a learner with none of these still does not see it.',
      'The panel text tells such a learner what the bot sends them (homework, teacher messages) and does not mention weeks or calls they do not have.',
      'Printed on the local stack: the panel is present for a linked student with no enrolment and absent for a signed-in user with no enrolment, link, conversation or homework; /my measured at 360px (`npm run viewport360`) in both states.',
    ],
    notes: 'Docs: docs/decisions/0177 "Not done here", 0199 "Not done here". Reuses create_telegram_link_token, which 0173 Decision 3 left open to any signed-in user.',
  },
  {
    key: 'OPS-029',
    title: 'Legal wording for Telegram homework and teacher-message pings',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 2913,
    dependsOn: ['TCH-012', 'TCH-013'],
    goal:
      'The privacy policy and subprocessors.md describe the Telegram bot as messaging a user "about a course you joined". ' +
      'Teacher-message pings (0177) and homework pings (0199) are a new purpose and, for teachers, a new audience. ' +
      'Legal copy is reviewed text and was deliberately not edited by either card.',
    acceptance: [
      'Drafts for docs/release/legal/privacy-policy.md (the Telegram reminders data row, the Art. 6 row, section 5 "a fixed sentence and a link, never the text of your message or anyone\'s name", retention) and the Telegram row of subprocessors.md, covering homework from a teacher and messages from a teacher or student; proposed wording is in docs/decisions/0177 and 0199 Decision 12.',
      'Material-change handling per docs/decisions/0095: version bump and whether the in-app notice of Terms §10 is needed (none before launch).',
      'The owner reviews and publishes; nothing under docs/release/legal/ changes without that.',
    ],
  },
  // AI voice feedback on every course and the "Alina Cher" redesign of the English learner
  // surface (owner, 2026-10-17, docs/decisions/0156). Ranked above the Telegram reminders.
  {
    key: 'VOICE-009',
    title: 'AssemblyAI and Claude measured on real takes',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2805,
    dependsOn: [],
    goal:
      'Before anything is built on them, measure the two providers 0156 Decision 4 chose: ' +
      'AssemblyAI for speech-to-text, which must keep the fillers and false starts ("I go, I went") ' +
      'that the analysis highlights, and claude-sonnet-5-5 for the analysis.',
    acceptance: [
      'AssemblyAI on owner takes of 60, 180 and 600 s, recorded in webm, ogg and mp4, through its EU endpoint if one exists. Printed for each: whether the fillers and false starts survive, time to transcript, cost, and that a DELETE removes the transcript (a GET afterwards returns 404).',
      'claude-sonnet-5-5 on at least 5 bench-style transcripts with a draft instruction and Zod structured output (messages.parse). Printed: latency, input, output and cache-read tokens, cost per analysis, and the share of highlight quotes found verbatim in the transcript.',
      'The Vercel function duration limit for work started with after(), cited from Vercel\'s docs and measured on a preview deployment, against the slowest take above.',
      'Output: a decision file with the figures, a recommended cap on analysed length if 600 s takes do not fit, and whether a webhook is needed. If AssemblyAI drops the disfluencies, stop and return to the owner (0156 "Revisit when").',
    ],
    notes: 'Owner recordings only; no learner audio. The owner approves the API spend before the runs.',
  },
  {
    key: 'OPS-026',
    title: 'Legal revision: AI feedback and recordings on free courses',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 2810,
    dependsOn: ['VOICE-009'],
    goal:
      'The live privacy policy says no personal data reaches an AI system (§12), that recordings are ' +
      'collected only in cohort courses and that free-lesson practice never leaves the device; ' +
      'subprocessors.md lists Anthropic as not a subprocessor. 0156 makes all of that untrue, so the ' +
      'text changes before the feature goes live (0156 Decision 16).',
    acceptance: [
      'Drafts for docs/release/legal/privacy-policy.md: self-paced uploads by signed-in learners; transcription and AI analysis; retention (6 months after sending for self-paced, run end + 6 months for cohort; Day 1 quotes carried into the final analysis); that course authors hear and read free-course takes; §12 rewritten; terms-of-service.md where it describes voice review.',
      'subprocessors.md: an AssemblyAI row and Anthropic moved into the processor list, each with the data sent, the processing location, the transfer basis and its DPA (confirmed, not assumed). Whether either provider trains on submitted data, and how it is turned off, is cited from its terms.',
      'Material change per docs/decisions/0095: version bump, the in-app notice, and an "AI feedback" label on every analysis (EU AI Act Art. 50). Why GDPR Art. 22 does not apply is stated.',
      'The owner reviews and publishes. Until then VOICE_ANALYSIS_MODE stays off in production (printed from the Vercel env list).',
    ],
    notes: 'Merged into OPS-027 on 2026-10-23. Drafts written (0184), live since 2026-10-21, corrected as privacy 1.8 and subprocessors 1.5.',
  },
  {
    key: 'VIS-003',
    title: 'Type and colour candidates for the Alina Cher look',
    milestone: 'M4',
    epic: 'VIS',
    type: 'decision',
    rank: 2815,
    dependsOn: [],
    goal:
      'The redesign (0156 Decisions 12 and 13) needs a heavy display font and a handwritten accent font, ' +
      'both with Cyrillic, and a violet. The screenshots are the only source, so the owner picks from ' +
      'rendered candidates rather than from names.',
    acceptance: [
      'A temporary page at app/(studio)/studio/dev/type/page.tsx (Studio-only) renders the hero headline in RU and EN in 3-4 display fonts and the tagline in 3 handwritten fonts (all with Cyrillic; candidates such as Unbounded, Dela Gothic One, Rubik 800 / Caveat, Neucha, Bad Script), with the yellow marker, the hand-drawn oval, the grid paper and 2-3 violets.',
      'Screenshots at 360 and 1440, light and dark. Printed: each font\'s woff2 size for the latin + cyrillic subsets, and each violet\'s contrast against white and against the paper background.',
      'Options laid out; the owner picks. The page is deleted by SHELL-026.',
    ],
    notes:
      'The owner\'s own illustrations (docs/design/alina-cher/, 2026-10-17) use violet #5B3FD9 and ink ' +
      '#1E1A3A; both are among the candidates.',
  },
  {
    key: 'VOICE-010',
    title: 'Signed-in learners send voice takes on self-paced courses',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2820,
    dependsOn: [],
    goal:
      'Today only a cohort enrolee can send a take (060 submit_voice_recording, 0110 Decision 2), and ' +
      'the Storage policy needs an entitlement, so a free-course learner cannot upload at all. 0156 ' +
      'Decisions 2, 3 and 7 open sending to any signed-in learner who can open the lesson.',
    acceptance: [
      'Migration 084: voice_submissions.enrolment_id becomes nullable, with a partial unique index on (user_id, lesson_id, block_id) WHERE enrolment_id IS NULL; no existing row changes. Re-emitted: submit_voice_recording (a self-paced slot when no enrolment opens the lesson), save_voice_feedback (refuses a self-paced take) and voice_purge_due (a self-paced take is due 6 months after submitted_at). The Storage INSERT policy adds a published course with an open lesson the caller may open. Written, not applied; print rule.',
      'lib/voice/taskContext.ts gives send mode to a signed-in learner on an open lesson when VOICE_ANALYSIS_MODE is not off; anonymous stays practice. Vitest.',
      'Full protocol: anonymous, signed-in, granted, enrolled and editor callers across anyone, signed_in and entitled lessons, positive controls printed. A seeded self-paced take is absent from review_queue and the Studio inbox. voice_purge_due lists a self-paced take at 6 months and not a day earlier (printed). The anonymous-path rows re-run.',
    ],
    notes: 'Not applied to hosted before OPS-026 is published: once 084 is there, a hand-made client could upload whatever the env flag says.',
  },
  {
    key: 'VOICE-011',
    title: 'Voice analyses: table, send ledger and caps',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2825,
    dependsOn: ['VOICE-010'],
    goal:
      'Store one analysis per current take, count sends across replaces, and enforce 0156 Decision 6: ' +
      'self-paced 3 analysed sends per task, cohort unlimited sends with the first 3 analysed, 10 ' +
      'analyses per learner per day, and a hidden analysis gives its send back.',
    acceptance: [
      'Migration 085: voice_analyses (one row per take, ON DELETE CASCADE from voice_submissions; status, transcript, result JSONB, instruction, baseline take, prompt_version, model, usage, lease, hidden_at/hidden_by) and voice_analysis_sends (a ledger that outlives replaced takes; uncounted when hidden or failed on our side). A BEFORE INSERT trigger in the 026/038 shape raises PT429 on the caps. delete_my_account re-emitted from 082\'s body. Written, not applied; print rule.',
      'A self-paced 4th send is refused before anything is replaced; a cohort 4th send is accepted and gets no analysis row; the 11th analysis in 24 h is refused with the next free time; after a hide, a send is accepted again; a late result for a replaced take writes nothing (all printed).',
      'RLS: the owner reads their own non-hidden rows; an editor reads rows on courses they edit; no app role writes. hide_voice_analysis needs can_edit_course and _studio_can_write (083). Full protocol with positive controls beside every denial.',
    ],
  },
  {
    key: 'AUTH-020',
    title: 'Expressions to listen for, on the voice task',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 2830,
    dependsOn: [],
    goal:
      'The analysis looks for the lesson\'s chunks, so the author lists them on the voice task ' +
      '(0156 Decision 8), one per line as on the bench.',
    acceptance: [
      'VoiceTaskBlockSchema (lib/lessons/taskBlocks.ts) gains an optional listenFor: string[] (at most 12 items, 1-60 characters each, unique after trimming). Every existing lesson document still parses (vitest over the authored course files).',
      'VoiceTaskForm.tsx edits the list; a new after task starts with a copy of the before task\'s list. Publish, import-lesson, validate-course-file and the plain-text export carry the field.',
      'Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'VOICE-012',
    title: 'Transcribe, analyse and store a take',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2835,
    dependsOn: ['VOICE-009', 'VOICE-011', 'AUTH-020'],
    goal:
      'A sent take becomes a stored analysis without a person in the loop (0156 Decisions 1, 4 and 5): ' +
      'AssemblyAI transcript, then claude-sonnet-5-5 with structured output, validated before storing.',
    acceptance: [
      'Pure modules under lib/voice/analysis/ (mode, result schema, span validation, request building) under vitest: a highlight not found verbatim is dropped, overlaps are resolved, every count is computed from the kept highlights, and a quote containing markup stays plain text.',
      'assemblyai.ts (fetch; no new npm dependency) and claude.ts (lazy client; model from VOICE_ANALYSIS_MODEL, default claude-sonnet-5-5; messages.parse with a Zod output format; the instruction as a cached system block; the server-side refusal fallback; a refusal or max_tokens ends the job failed and uncounted). The submit route starts the work in after() under a lease; a status route re-claims an expired lease; the daily cron fails rows stuck over 24 h.',
      'Local run with real keys: a take reaches done; a step killed mid-way recovers on the next status poll; paused uploads and creates no analysis; the transcript is deleted at AssemblyAI after it is stored. Printed: neither provider\'s payload carries a user id, name or email.',
    ],
  },
  {
    key: 'VOICE-013',
    title: 'The first and final instructions, version 1',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2840,
    dependsOn: ['VOICE-012'],
    goal:
      'Draft the two instructions the bench used (0156 Decision 10): "first" sets a goal, "final" ' +
      'compares with the stored first analysis and its goal. English output (Decision 5).',
    acceptance: [
      'Versioned instruction files (first.v1, final.v1); a changed instruction is a new file, and each stored analysis records its version. Learner speech is passed as data, never as instructions.',
      'Routing under vitest: an after task gets final; every other task gets first; the goal card only for before; a final with no stored baseline runs as first.',
      '8 owner transcripts run through both; the outputs are posted on the issue for the owner\'s sign-off before the card closes.',
    ],
  },
  {
    key: 'SHELL-025',
    title: 'Rename the English surface to Alina Cher',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2845,
    dependsOn: [],
    goal: 'The English surface is called "Alina Cher", tagline "английский с умом" (0156 Decision 11, superseding 0137).',
    acceptance: [
      'lib/alliengll/copy.ts siteName and wordmark, the title template and og:site_name in app/(english)/layout.tsx, courses/ogImageCard.tsx, footerCopy.ts and the English auth panel in AuthScreen.tsx read Alina Cher. Internal module names and the Telegram bot username stay.',
      '`rg Alliengll` over app/ and lib/ prints only module paths and the allowed leftovers, listed. A share card fetched and decoded shows the new wordmark. A decision file supersedes 0137 for the name.',
      '`npm run budget` before and after for /.',
    ],
  },
  {
    key: 'SHELL-026',
    title: 'Alina Cher foundation: violet, tokens and fonts',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2850,
    dependsOn: ['VIS-003'],
    goal:
      'The shared base every redesign card builds on (0156 Decisions 12 and 13), with the fonts and ' +
      'violet the owner picked in VIS-003.',
    acceptance: [
      'A surface class on the English root layout overrides --brand* with the violet, light and dark; it also works on a wrapper element outside that layout (the auth panel). New tokens in app/globals.css :root and .dark: highlight yellow, ink, grid line, offset shadow. Colloquiz and Studio stay indigo (screenshots); the hex-literal check passes; .design-sync/tw-input.css regenerated.',
      'The chosen fonts load through next/font with the cyrillic subset; the accent font is not preloaded. The marker, the oval and the grid paper are server-rendered CSS/SVG, no client JS. The VIS-003 page is deleted.',
      '`npm run budget` before and after for every English route; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'VOICE-014',
    title: 'The learner\'s voice feedback view',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2855,
    dependsOn: ['VOICE-012', 'SHELL-026'],
    goal:
      'The learner sees the bench\'s right-hand side under their recording, in the new look (0156 ' +
      'Decisions 1, 5 and 8).',
    acceptance: [
      'Inside the voice-task card, labelled "AI feedback": the highlighted transcript with a tap-to-explain on each highlight, the count cards, lesson chunks in your speech, main error, how it sounds, what worked, and the goal (first) or goal reached, then -> now, stat deltas, next step and a collapsed Day 1 feedback (final).',
      'Every state: analysing (polling that backs off and pauses in a hidden tab), failed, withdrawn, paused, the per-task and daily limits, and on a cohort course "AI limit reached; your teacher will still answer". A "Try to use" list on every task except a before task.',
      'A lazy chunk. An RTL test shows markup inside a quote rendered as text. `npm run budget` before and after for the free lesson, a cohort lesson and a self-paced voice lesson. Usable at 360px in every state; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'VOICE-015',
    title: 'Studio: analysed takes, and Hide',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2860,
    dependsOn: ['VOICE-014'],
    goal:
      'The author sees every analysed take on her courses with its audio, self-paced ones included, and ' +
      'can withdraw a wrong analysis (0156 Decision 9).',
    acceptance: [
      '/studio/voice lists analysed takes on the courses the caller edits (course, lesson, learner, sent, status), filterable by course; the detail shows signed audio and the learner\'s renderer, read-only.',
      'Hide asks for confirmation; the learner then sees "Feedback withdrawn - send again" and the send is given back. Disabled under a lapsed seat (083).',
      'The cohort review card shows the analysis beside the written-feedback box; the queue, the inbox and the published-feedback lock are unchanged, and a seeded self-paced take never appears in them. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'VOICE-016',
    title: 'Voice analyses in export, erasure and the purge',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2865,
    dependsOn: ['VOICE-011', 'VOICE-012'],
    goal: 'Transcripts and analyses follow the audio (0156 Decision 7).',
    acceptance: [
      'lib/accountExport.ts includes the learner\'s transcripts and analyses, hidden ones too, through an own-rows SECURITY DEFINER function. Vitest.',
      'The purge removes audio, transcript and analysis together, 6 months after sending for self-paced and 6 months after the run for cohort; ledger rows older than 6 months are deleted.',
      'Full protocol on a seeded account: erasure leaves no analysis or ledger row; counts printed before and after.',
    ],
  },
  {
    key: 'VOICE-017',
    title: 'The interim instruction: feedback at the end of a free lesson',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2866,
    dependsOn: ['VOICE-013', 'VOICE-014'],
    goal: 'A learner records at the start (the course\'s before task) and at the end of the free first lesson. The end take gets a third instruction, interim: what changed in this lesson, in the learner\'s own words, plus up to two links from their gaps to later lessons that practise them. The model gives evidence only; the offer is the page\'s (VOICE-018). Decisions: docs/decisions/0229.',
    acceptance: [
      'A voice task can take the slot interim. Publish refuses a second interim in a course, and an interim placed before the course\'s before task (in an earlier lesson, or earlier in the same lesson). The cohort before/after screen is unchanged (test).',
      'Migration 111 lets voice_analyses.instruction be interim; its verify script prints PASS on the local stack with a positive control. Not applied to hosted by a session.',
      'prompts/voice-analysis/interim-v1.md matches the text in 0229 byte for byte; instructions.ts has interim: v1; the instruction tests pin the shared phrases, every tag name, and one identical Never-list across first, final and interim.',
      'An interim take is analysed with interim, with or without a before take. The user message carries <course_outline>, built from the course\'s later published lessons (the number the course page shows, title, description, voice-task expressions), capped, every part through promptSafeText, and no user id (request test).',
      'The validator stores each course link with its lesson id, and drops a link whose lesson is not in the outline, whose quote is not in the transcript, that shares words with another link, or beyond the second (tests).',
      'The learner view, /my and Studio render an interim analysis: then→now, the goal check, the next step, and the course links to their lessons. No offer, price or button. Measured at 360px; ui-decisions entry.',
      'A real-key bench run (≤ $1) on the owner\'s takes with a fixture outline: no refusals; every link\'s lesson is in the outline; 0 hits for will|you\'ll|buy|price|access|offer|discount in learner-facing strings; the injection control is clean. The owner signs off on the outputs.',
    ],
  },
  {
    key: 'VOICE-018',
    title: 'The free lesson\'s offer next to the interim feedback',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 2867,
    dependsOn: ['VOICE-017'],
    goal: 'The page, not the model, makes the offer (0229 Decision 5). Show it next to an interim analysis\'s course links, and invite an anonymous visitor to sign in on the before task of an anyone lesson (0229 Decision 2).',
    acceptance: [
      'The offer shows next to the course links only when the entitlement function says the learner has no access; never decided client-side.',
      'Its copy is EN and RU, and its target is the course\'s existing how-to-join path; a price appears only if the course data holds one.',
      'An anonymous visitor on an anyone lesson\'s before task sees a sign-in invitation where Send would be, and returns to the same task after signing in.',
      'Visual decision recorded in docs/ui-decisions.md; every new state measured at 360px.',
    ],
  },
  {
    key: 'OPS-041',
    title: 'Legal text: the course outline sent with an interim analysis',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 2868,
    dependsOn: ['VOICE-017'],
    goal: 'Privacy §5 and the Anthropic row in subprocessors list exactly what Anthropic receives. An interim analysis also sends an outline of the course\'s later lessons: course content, not personal data, but the list must stay complete.',
    acceptance: [
      'Privacy §5\'s Anthropic bullet and the subprocessors Anthropic row name, for a recording at the end of a free lesson, the first recording\'s transcript, goal and main error, and an outline of the later lessons (titles, descriptions, the expressions their tasks listen for). Versions raised, §13 history line added.',
      'Owner: published before any interim task is created in production.',
    ],
  },
  {
    key: 'OPS-027',
    title: 'AI voice feedback goes live (legal text and switch-on)',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 2870,
    dependsOn: ['VOICE-013', 'VOICE-014', 'VOICE-015', 'VOICE-016'],
    goal: 'Turn the feature on in production once the legal revision is published (0156 Decision 16).',
    acceptance: [
      'Privacy 1.8 and Subprocessors 1.5 (0184, review of 2026-10-23) are deployed to production. Terms stay 1.3 (095 applied 2026-10-21).',
      'Owner, before the mode is on: the AssemblyAI and Anthropic accounts whose keys production uses are under the providers\' standard terms, with the date recorded in 0184; spend limits are set at both; the number of real production accounts is printed, and if there are any, each one is told of privacy 1.8 before the switch (by email, or in the app for Telegram-only accounts, which have no email).',
      'The owner sets the production env and prints it from the Vercel env list: ASSEMBLYAI_API_KEY, ANTHROPIC_API_KEY, VOICE_ANALYSIS_MODEL and CRON_SECRET, with VOICE_ANALYSIS_MODE printed as off (or unset) before the switch. An env change takes effect only on a new deployment.',
      'On production, printed: a Telegram account deleted beforehand (in-app erasure, then the auth user) signs up fresh, opens the test course and sends a voice take that reaches done; the AssemblyAI record reads "Deleted by user." and no staged copy is left (the first hosted run of 0187\'s staging path). Paused and the second slot type are not run on production (owner, 2026-10-23): paused ran locally (0187 C), and the slot type only picks which before take an after take is compared with (loadBaseline, lib/voice/analysis/server.ts).',
    ],
    notes: 'Absorbs OPS-026 (0184). Lines 2 to 4 are the owner\'s: production env, provider dashboards and deploys are not a session\'s. Line 4 relaxed by the owner on 2026-10-23 (0184 "Go-live").',
  },
  {
    key: 'SHELL-027',
    title: 'The Alina Cher landing',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2875,
    dependsOn: ['SHELL-025', 'SHELL-026'],
    goal:
      'The landing from the owner\'s screenshots (0156 Decision 14), with the parts below the hero ' +
      'designed here.',
    acceptance: [
      'Header: wordmark and tagline, Courses (#catalogue), the EN/RU toggle (0080), Log in or the account chip. Hero: the headline with the marker and the oval, the subtitle, "Start for free" through firstFreeLesson() (0070 Decision 2), "All courses", the bio line with Alina\'s photo (under public/images), the social row (https://www.instagram.com/alliengll/, https://www.youtube.com/@AlinaCherBlog), the comic panel and the "10-15 minutes a day" sticker. No About me and no reviews.',
      'HeroDemo is removed; decoration stays server-rendered (0078). The catalogue, how-it-works (record, feedback, compare, with no AI promise before OPS-027) and the closing CTA restyled; the EN and RU copy is in landingCopy.ts, pending the owner\'s review.',
      '`npm run budget` before and after for /, at or under 180 KB. Usable at 360px; docs/ui-decisions.md entry.',
    ],
    notes:
      'Assets arrived 2026-10-17 in docs/design/alina-cher/ (see the README there): dino-big.svg and ' +
      'dino-small.svg (their hex colours become tokens or currentColor if inlined under app/), and ' +
      'alina-photo.png (1080x1920 original; crop a small square copy into public/images/).',
  },
  {
    key: 'SHELL-031',
    title: 'Landing wording from the owner\'s screenshots',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2877,
    dependsOn: ['SHELL-027'],
    goal:
      'The landing hero reads exactly as the owner\'s mockups (docs/design/alina-cher/owner-landing-hero-*.png), ' +
      'in EN and RU, replacing SHELL-027\'s placeholder copy.',
    acceptance: [
      'Headline, subtitle, bio, the social row\'s label, the comic panel, the sticker and the line under the comic read word for word as the screenshots, EN and RU; the marker is on "больше"/"more" and the oval on "сказать"/"say" (not on the tagline). The eyebrow and the "no account" line are removed. Instagram and YouTube links carry their icons.',
      'The Russian copy on the landing addresses the learner as "ты" throughout; the catalogue, how-it-works and closing sections keep their wording otherwise. "About me" and "Student reviews" stay out (0156 Decision 14); the Day 1 / Day 7 card stays SHELL-030.',
      '`npm run budget` before and after for /, at or under 180 KB. Usable at 360px, EN and RU; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'SHELL-032',
    title: 'Landing: the square comic panel; the old headline removed',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2878,
    dependsOn: ['SHELL-031'],
    goal:
      'The comic panel is the owner\'s square four-quarter block (docs/design/alina-cher/owner-landing-hero-*.png), ' +
      'and "Английский без напряжения" is gone from the whole surface (owner, 2026-10-17).',
    acceptance: [
      'The comic panel is one square framed block of four quarters, as in the screenshots: the big dinosaur top left on the light violet cell, "английский в моей голове" / "English in my head" top right, the small dinosaur with its "ээ...мм" / "uhh... um" bubble and the dashed line bottom left, "английский, когда говорю" / "English I speak" bottom right; the offset shadow and the round "10–15" sticker overlapping its top right corner. Server-rendered, tokens only, no client JS.',
      '`rg "без напряжения" app lib` prints nothing. The share cards (/, invite, course and lesson fallbacks) and the English meta description use the SHELL-031 headline and subtitle instead of alliengllCopy.landing.heroTitle / heroSubtitle; a share card fetched and decoded shows it.',
      'The account menu keeps "Вы вошли как" / "Вы вошли в аккаунт": accountCopy.ts is unchanged (owner, 2026-10-17), recorded in the decision file.',
      '`npm run budget` before and after for /, at or under 180 KB. Usable at 360px, EN and RU, light and dark; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'SHELL-028',
    title: 'Course page and lesson chrome in the Alina Cher look',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2880,
    dependsOn: ['SHELL-026'],
    goal: 'The reel path from the landing to a lesson reads as one product (0156 Decision 13).',
    acceptance: [
      'The course hero, the lesson list, LessonBand, LessonProgressStrip and LessonCompletion restyled with the SHELL-026 tokens. Nothing about access, scoring or the one-tap path changes.',
      '`npm run budget` before and after for the course page and the free lesson. Usable at 360px in each state; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'PROG-007',
    title: '/my and the before/after screen in the Alina Cher look',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 2885,
    dependsOn: ['SHELL-026', 'VOICE-014'],
    goal: 'The learner\'s own pages carry the new look and the AI feedback (0156 Decisions 3 and 13).',
    acceptance: [
      '/my and /runs/[runId] restyled. /my lists the learner\'s analysed takes with a link to each lesson; /runs shows the final analysis beside the author\'s final comment.',
      '`npm run budget` before and after for /my and /runs (signed in). Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'SHELL-033',
    title: 'The rest of the learner pages in the Alina Cher look: messages, settings, invite, join',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2886,
    dependsOn: ['PROG-007'],
    goal:
      '/my and /runs are on the grid paper (PROG-007, docs/decisions/0191); five pages a learner reaches from them still carry the gradient band (0156 Decision 13).',
    acceptance: [
      '/my/messages, /my/messages/[teacherId], /my/settings, /invite/[token] and /join/[token] take the paper look with the tokens and classes PROG-007 used (BandTopBar and AccountMenu tone="paper", PAPER_CARD_CLASS / PAPER_PANEL_CLASS, SectionHeading display). Nothing about access, messaging, settings or claiming changes.',
      'GradientBackdrop, GRADIENT_BAND_CLASS, GLASS_PILL_CLASS and WHITE_CTA_CLASS are deleted if nothing uses them any more, or the decision file names what still does.',
      '`npm run budget` before and after for /my/messages, /my/settings, /invite and /join. Usable at 360px in each state (signed in and out, the in-app-browser notice, the delete dialog, a thread with an attachment); docs/ui-decisions.md entry.',
    ],
    notes:
      'Proposed by PROG-007 (docs/decisions/0191, "Not done"). 0166 named these pages as that card\'s, ' +
      'but its acceptance line named only /my and /runs.',
  },
  {
    key: 'SHELL-034',
    title: 'The calendar, feed and Telegram reminder panels on the paper look',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2887,
    dependsOn: ['PROG-007'],
    goal:
      'On /my the calendar, the "Subscribe in your calendar" card and the "Reminders in Telegram" card keep the plain bordered frame between paper-framed sections (PROG-007, 0191).',
    acceptance: [
      'CalendarView, CalendarFeedPanel and TelegramRemindersPanel take a paper variant (a prop, default unchanged) used by /my; Studio\'s calendar, messages and course pages are unchanged (screenshots of both).',
      'Month grid, agenda, chips and every state of the two panels (no link, link shown once, replace confirm, pending, on, turned off, error line) are readable in light and dark and keep their behaviour.',
      '`npm run budget` before and after for /my and /courses/coh005-fixture (the reminders card also renders there). Usable at 360px in each state; docs/ui-decisions.md entry.',
    ],
    notes:
      'Proposed by PROG-007 (docs/decisions/0191, "Not done"). These components are shared with Studio, ' +
      'which stays indigo and unframed, so the change is a variant, not a restyle in place.',
  },
  {
    key: 'SHELL-035',
    title: 'Remove the unused band tone from BandTopBar, AccountMenu and LanguageToggle',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2888,
    dependsOn: ['SHELL-033'],
    goal:
      'Every English-surface caller passes tone="paper" since SHELL-033, so the white-on-gradient tone is dead code kept alive by default props (0192 Decision 6).',
    acceptance: [
      'BandTopBar, AccountMenu and LanguageToggle have no `band` branch: the paper look is the only one, the `tone` prop is gone or has no default that selects dead code, and every caller is updated. `rg` for `tone="paper"` and for the band-only class strings (`text-white`, `ring-white`, `bg-white/10` in those three files) shows what remains and why.',
      '`npm run check && npm test` exit 0 (AccountMenu.test.tsx updated, not deleted). `npm run budget` before and after for /, a course page, a lesson, /my and /invite. Usable at 360px with the account menu open on /, a course page and /my; docs/ui-decisions.md entry.',
    ],
    notes:
      'Proposed by SHELL-033 (docs/decisions/0192, Decision 6). A signature change, not a restyle: no page should ' +
      'look different, so screenshots before and after are the evidence for "no visual change".',
  },
  {
    key: 'SHELL-029',
    title: 'The English sign-in panel in the Alina Cher look',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2890,
    dependsOn: ['SHELL-026'],
    goal: 'A learner arriving at /login from the English surface sees the same product (0156 Decision 13).',
    acceptance: [
      'EnglishAuthPanel takes the surface class locally; the Colloquiz panel and form keep indigo (screenshots of both).',
      '`npm run budget` before and after for /login. Usable at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'SHELL-030',
    title: 'Landing: the Day 1 / Day 7 audio card',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 2895,
    dependsOn: ['SHELL-027'],
    goal: 'The clickable before/after card from the screenshots, with the owner\'s clips (0156 Decision 14).',
    acceptance: [
      'Two short clips from the owner under public/, played through native audio elements with play controls that work by keyboard; the waveform is server-rendered.',
      'Whose voice it is and that they agreed to its use is recorded in the decision file.',
      '`npm run budget` before and after for /, at or under 180 KB. Usable at 360px; docs/ui-decisions.md entry.',
    ],
    notes: 'Waits on the owner\'s clips; the owner moves it to Hold until they arrive.',
  },
  {
    key: 'VIS-004',
    title: 'Landing: the sticker digits roll, the start button sparks (React Bits Counter and ClickSpark)',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 2896,
    dependsOn: [],
    goal:
      'Option 1 of the React Bits study, chosen by the owner on 2026-10-18 (draft: https://claude.ai/artifact/7eYyjZAc9WBL6M3wm3em94#v1): ' +
      'the "10–15" sticker digits roll, and "Начать бесплатно" / "Start for free" throws violet sparks when pressed. ' +
      'This is the first React Bits code in the repo, so the card also settles how it is vendored.',
    acceptance: [
      'Vendoring: Counter.tsx and ClickSpark.tsx come verbatim from github.com/DavidHDev/react-bits at commit 310fc737fadcaa149a4e06fb088fc95332dc8bfb (src/ts-tailwind/Components/Counter, src/ts-tailwind/Animations/ClickSpark). They go into one vendored folder with the upstream LICENSE (MIT + Commons Clause, © David Haz) beside them. The decision file records the folder, the commit, how ESLint and the hex-literal guard treat the folder (the ui/** and figma/** precedent), and that no colour default of a vendored file is ever used: every colour is passed in from a token.',
      'Sticker: the figure is two Counters, 10 and 15, with the en dash between them, in the display face. fontSize is 18px below 640px and 22px from 640px; fontWeight 800; duration 1.1s and 1.3s; stagger 0.08; intro on. The server-rendered, pre-hydration markup already reads 10–15 (no 0, no empty box, no flash). The roll plays once, when the sticker is half in view. A screen reader reads "10–15" once, with the unit. Measured boxes show the digits inside the 88px / 112px circle at 360, 390, 768, 1024 and 1440, in EN and RU.',
      'Sparks: both "Start for free" buttons (the hero and the closing card) are wrapped in ClickSpark. sparkColor is --brand-text, read at runtime (the violet in light, the light violet in dark); sparkCount 10, sparkRadius 34, sparkSize 12, duration 520ms. The wrapper changes nothing else: the same box, focus ring, offset shadow, hover lift, press and href, and navigation is not delayed. Recorded: how long the sparks stay visible before the lesson page replaces the landing, for a mouse press and for a tap. ClickSpark fires on pointerdown for a mouse and on click for touch.',
      'prefers-reduced-motion: no roll, and the sparks in the components’ own reduced form. Both are checked in a browser with the setting on.',
      '`npm run budget` before and after for / (expect about +7 KB gzip; / may exceed 180 until OPS-028, and every other route is unchanged). `npm run check && npm test` pass. Usable at 360px, in EN and RU, light and dark. A docs/ui-decisions.md entry, and the decision file notes that the sticker is no longer server-only (SHELL-027 / 0165 Decision 9).',
    ],
    notes:
      'Counter’s intro spins every digit a full turn and lands on the same value, so the final digits can be server-rendered. ' +
      'The draft ran the JS-CSS variant from the same commit; the TS-TW variant must look and move the same. The budget raise is OPS-028.',
  },
  {
    key: 'VIS-005',
    title: 'Landing: living grid paper on computers (React Bits ShapeGrid, patched)',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 2897,
    dependsOn: ['VIS-004'],
    goal:
      'On a computer, the grid paper behind the whole landing drifts slowly, lights up under the cursor, and ripples about eight cells out from a click on empty paper, exactly as in the draft (owner, 2026-10-18). ' +
      'Phones keep the still CSS grid and never download the code.',
    acceptance: [
      'ShapeGrid.tsx comes from the same pinned commit (src/ts-tailwind/Backgrounds/ShapeGrid), vendored as VIS-004 decided, with exactly two patches, listed in a header comment and in the decision file. `cascadeReach?: number` is the ripple radius in cells; when set, it replaces the full-screen reach. `ignoreSelector?: string`: a pointermove over a match counts as the pointer leaving (no glow), and a pointerdown over a match starts no ripple. A diff against upstream, pasted in the evidence, contains nothing else.',
      'Settings, verbatim from the draft: shape square, cellSize 25 (the .grid-paper cell), lineWidth 1, direction diagonal, speed 0.18, fillOpacity 0.14, trail 0.5, glow 0.12, radius 1.4, fade 0, clickCascade on, cascadeReach 8, intro off, transparent background. lineColor is a new token, --grid-line-live (#e6e4f0 light, #2c2844 dark, in :root and .dark). hoverColor is --brand-text. Both are read from the CSS at mount and again when the colour scheme changes.',
      'Placement: one fixed, viewport-sized layer behind the landing, never a document-height canvas, and it paints --paper itself. On a computer the landing wrapper is transparent, so the layer shows in the side gutters and down to the bottom; content scrolls over it, and the footer keeps its own ground. The layer has pointer-events: none. An elementFromPoint check shows every control is still clickable: Courses, the EN/RU toggle, Log in or the account chip, both CTAs, All courses, Instagram, YouTube and each course card.',
      'Quiet zones: ignoreSelector covers a, button, input, select, textarea, label, summary, [role=button], [role=tab] and [data-paper-quiet]; data-paper-quiet is set on the comic block and the closing card. Hovering Courses or Log in lights nothing under them. Pressing either CTA or All courses sparks (VIS-004) but starts no ripple. A click on empty paper ripples about 8 cells and no further. A screenshot of each of the three.',
      'Gate: the layer renders only when `(min-width: 1024px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)` matches. It is loaded with next/dynamic (ssr: false) only then, and added or removed live if the match changes. Proof that a phone never downloads it: a cold load of / at 390×844 with isMobile and hasTouch lists its script chunks and none contains ShapeGrid; the same load at 1440×900 does contain it.',
      'Hand-over: the CSS grid stays until the canvas has drawn its first frame, then hands over with no frame that shows both grids or neither. How is described, with a before/after screenshot pair. In dark mode the canvas follows the .dark tokens.',
      'Cost on the owner’s machine (Edge, real GPU), from a Performance trace of 10s idle and 10s of mouse movement at 1440×900: the main-thread share of the ShapeGrid frame callback, and that drawing pauses while the tab is hidden. `npm run budget` before and after for / (expect about +5 KB gzip on top of VIS-004). `npm run check && npm test` pass. A docs/ui-decisions.md entry.',
    ],
    notes:
      'In the draft the whole-screen layer was 2880×1800 device px, against 2848×1534 for a hero-only band (about 18% more). With speed > 0 it never pauses while the tab is visible. ' +
      'If the trace is too heavy, speed 0 stops the drift and the grid then redraws only when the cursor moves; that is the owner’s call.',
  },
  {
    key: 'OPS-028',
    title: 'Raise the cold-load budget for / for the landing motion, and measure / on a phone',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 2898,
    dependsOn: ['VIS-004', 'VIS-005'],
    goal:
      'The owner approved raising the budget for / for VIS-004 and VIS-005 (2026-10-18). scripts/budget.ts says a budget is re-derived from a real run, never guessed, ' +
      'so the new figure comes from the measurement after both cards. The phone path, where most visitors arrive, gets its own measured budget.',
    acceptance: [
      'After VIS-005, `npm run budget` prints the KB for /. budgetKB becomes that figure plus the 0057/0059 precedent headroom (about 4.5%), rounded up to a whole KB. The comment above the entry records 180 → the new figure, the measured KB, the reason (owner, 2026-10-18, VIS-004 and VIS-005) and this card.',
      '/ is also measured in a phone context (390×844, isMobile, hasTouch) as a second entry with its own budgetKB, derived the same way. A later change that ships the grid to phones then fails the guard.',
      'guardForbiddenSignatures stays on for both entries, and both pass.',
      'The full `npm run budget` output, every route, before and after, is pasted. A decision file explains the raise.',
    ],
  },
  {
    key: 'CNT-017',
    title: 'Future Imperfect content and production data fixes',
    epic: 'CNT',
    type: 'task',
    rank: 3040,
    dependsOn: [],
    goal:
      'Content and data problems found in the desktop UX run on colloquiz.app, 2026-10-12. Each is an ' +
      'edit in Studio by the author or owner; a session never writes to the hosted database.',
    acceptance: [
      'The "AUTH-003/005 smoke test" course is unpublished on production: the catalogue lists only real courses, and the landing\'s "Start for free" opens a Future Imperfect lesson.',
      'Lesson 6 (Applied practice), exercise 1 "Sort into categories" is set to "Sort into groups" (presentation: "sort") and renders the bucket sorter.',
      'Lesson 1\'s self-check no longer names the invented items ("items 1, 4 and 7") where it can be read before Check.',
      'Reading passages and statement pairs in lesson 6 carry a label other than the default "Example", or use another block type.',
      'Lesson 5 (25 min, 25 exercises) is split, or the owner records why it stays above the 10-15 minute lesson rule (docs/handoff.md, "Course and lesson shape").',
    ],
    notes:
      'No milestone (the OPS-021 shape), so next-card never picks it. The landing hero features the ' +
      'OLDEST published course (app/(english)/page.tsx:36 takes courses[0]; lib/publicCatalogue.ts:46 ' +
      'orders by created_at), which is why a published test course became the reel entry point. ' +
      'Lesson 6\'s missing presentation is a HYPOTHESIS, unverified: it was published before the ' +
      'authored file carried presentation: "sort".',
  },
  {
    key: 'AUTH-021',
    title: 'Course import grant on author seats',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 3050,
    dependsOn: [],
    goal:
      'Only an author an admin has granted may import a course file (0203 Decision 1). The grant ' +
      'lives on the seat and lapses with it.',
    acceptance: [
      'Migration 102: author_seats.can_import BOOLEAN NOT NULL DEFAULT FALSE; set_author_seat_import(p_user, p_on) (is_admin, the 082 RPC shape); author_seats_list() returns can_import; _can_import(p_user) = is_admin OR (_author_seat_active AND can_import), REVOKEd from app roles; can_import_course() for the caller, granted to authenticated. Written, applied locally; print rule.',
      'Verify script, full protocol: a non-admin cannot set the grant; an admin can; a granted active seat, a granted lapsed seat, an ungranted active seat and an admin each give the expected can_import_course(), positive control beside every denial. Earlier verify scripts for re-emitted functions re-run and PASS.',
      '/studio/authors: a "Course import" switch on each seat card (ui/switch, the CourseListingPanel pattern) through a new "import" action in app/api/studio/authors/route.ts. Measured at 360px; docs/ui-decisions.md entry.',
    ],
  },
  {
    key: 'CNT-018',
    title: 'Course import pipeline: file to draft course',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 3060,
    dependsOn: ['AUTH-021'],
    goal:
      'A granted author\'s uploaded PDF, DOCX, Markdown or text file becomes a new draft course ' +
      'with no admin in the loop (0203 Decisions 2-6), drafted by claude-opus-5-5.',
    acceptance: [
      'Migration 103: course_imports (one row per import, status pending|planning|drafting|committing|done|failed, a lease, plan/lessons/qa/usage JSONB, prompt_version, model, course_id); a private course-imports bucket (32 MB; pdf, docx, markdown, text; <user_id>/... paths, insert needs _can_import); caps 3 per 24 h and 10 per 30 days as a BEFORE INSERT trigger raising PT429 (admins exempt); course_import_commit granted to service_role only, re-checking _can_import and _studio_can_write, creating the course (draft, author_id, course_editors), lessons with the file\'s slugs and lesson_versions with source = import, never publishing; delete_my_account re-emitted from its latest body. Written; print rule.',
      'Pure modules under lib/courseImport/ (formats, docx via mammoth, step machine, plan and lesson-response schemas, repair decision, mode) under vitest, including a DOCX fixture whose table survives conversion.',
      'claude.ts: model from COURSE_IMPORT_MODEL (default claude-opus-5-5), effort high, streaming, the file uploaded once to the Files API and deleted at the end, the server-side refusal fallback; a refusal or max_tokens fails the job; a lesson that fails LessonFileSchema/parseLessonDocument gets one repair turn. COURSE_IMPORT_MODE off|on. Usage stored per call. Prompts in prompts/course-import/*-v1.md, split from draft-lesson.md with its rules kept.',
      'Routes: signed upload URL, POST /api/studio/imports (after()), GET status that re-claims an expired lease; a daily cron fails rows stuck over 24 h and removes leftover objects. Local run with a real key (asked before spending): the Future Imperfect PDF reaches done (PDF only: DOCX left out of the run, owner 2026-10-24); a step killed mid-way recovers on the next poll; the bucket object and the Anthropic file are gone afterwards (all printed).',
      'Verify script, full protocol: no grant, a lapsed seat at create and at commit, a cap hit and commit as authenticated are each refused, with positive controls beside them; an account deletion removes the import rows.',
    ],
  },
  {
    key: 'CNT-019',
    title: 'Studio: import a course from a file',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 3070,
    dependsOn: ['CNT-018'],
    goal: 'The author starts an import, watches it and reviews its QA report in Studio (0203).',
    acceptance: [
      '/studio/courses shows "Import from file" when can_import_course() is true. /studio/imports/new: file picker stating formats and limits before it opens, title, slug (the New course dialog\'s slug-from-title and slug_taken handling), level, a line saying the file is sent to Anthropic to draft the course.',
      '/studio/imports/[id]: steps (Reading file, Planning, Lesson k of n, Saving) by polling, then the QA report (per-lesson notes, conversions flagged) and "Open course"; a failure shows its reason. /studio/imports lists past imports; an "Imports" nav entry for grant holders.',
      'Every state measured at 360px; docs/ui-decisions.md entry. Existing classes and tokens only.',
    ],
  },
  {
    key: 'OPS-030',
    title: 'Legal revision for course import, then go-live',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3080,
    dependsOn: ['CNT-018'],
    goal:
      'Anthropic would receive files uploaded by authors, a purpose subprocessors.md and the privacy ' +
      'policy do not list (0203 Decision 6). Production keeps COURSE_IMPORT_MODE=off until both say so.',
    acceptance: [
      'Drafts of docs/release/legal/subprocessors.md and privacy-policy.md naming the purpose (drafting a course from an author\'s uploaded file), what is sent and its retention, with changelog entries; the owner approves the text.',
      'After publication, the owner sets COURSE_IMPORT_MODE=on in production; one import on production reaches done (evidence in the card).',
    ],
  },
  // Studio onboarding for a teacher on a new seat (owner, 2026-10-24, docs/decisions/0206).
  {
    key: 'TCH-015',
    title: 'Studio: get-started checklist, Guide and welcome text',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 3090,
    dependsOn: [],
    goal:
      'A teacher on a new seat lands on /studio and sees only "Nothing needs your attention" (app/(studio)/studio/page.tsx), ' +
      'with no help anywhere in Studio. Shorten the time from a seat to a first course that is published and shared (0206 Decision 1).',
    acceptance: [
      '/studio shows a "Get started" checklist to an author-seat holder while the core steps are not all ticked: create a course, add a lesson, publish, invite students (a student link, a linked student or a claimed cohort invite); extras: cover and summary, lesson access levels (link only), assign homework; "Preview as a learner" is a link only (0206 Decisions 3-4). Ticks come from existing reads (listAuthoredCourses, getJoinLinkState, getLinkedStudents), and the course steps follow one named focus course.',
      'Once the core steps are ticked, the checklist collapses to "You\'re set up" with the remaining extras, and it is gone when they are done or when inbox items exist; it is hidden for a seatless admin or grantee and while the seat is lapsed. No stored dismissal, no schema change (0206 Decisions 5-6).',
      'lib/studioGuide/ holds the articles as typed data (slug, title, what it is for, numbered steps, tips, "Go there" path, visibility), rendered by one server component at /studio/guide and /studio/guide/[slug] with zero client JS. Path articles: Your first course, Create or import a course, Lessons and exercises, Preview, Access levels, Cover and summary, Publish, Your student link, Homework.',
      'Import articles show only with can_import_course(), admin articles only to admins (0206 Decision 8). A "Guide" entry is in the Studio sidebar, and every checklist step has a "How?" link to its article.',
      'A vitest checks that every "Go there" path matches a real app/(studio) route and that every checklist step names an existing article. CLAUDE.md gains the standing rule that a Studio flow change updates its article in the same commit.',
      '/studio/authors shows a ready-to-send welcome message with Copy after "Add seat" (0206 Decision 12).',
      'Printed on the local stack: the checklist for a seat holder who is fresh, part-way, core done and all done, with a lapsed seat, and for a seatless admin. Each new state measured at 360px (scrollWidth/innerWidth). docs/ui-decisions.md entry. No new npm dependency. Copy pending owner review at Verify.',
    ],
    notes: 'Docs: docs/decisions/0206. Reuse the inbox RowLink/EMPTY_BOX, StudioSidebar NavItem list, getCourseAccess/canEnterStudio (lib/courseAccess.ts), and the invite dialog\'s Copy field.',
  },
  {
    key: 'TCH-016',
    title: 'Studio Guide: articles for the remaining features',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 3091,
    dependsOn: ['TCH-015'],
    goal:
      'TCH-015 ships the Guide with the articles on the path to a first course. Every other Studio feature still has no ' +
      'plain-English instructions (0206 Decision 13).',
    acceptance: [
      'lib/studioGuide/ gains articles for: Voice tasks, Reviews and AI feedback, Groups, Messages and Telegram, Calendar and events, Course access, Learners and stats, Cohort runs, calls and invites, Your seat and what a lapse does, and the admin articles (Authors, catalogue listing, import grants), each gated per 0206 Decision 8.',
      'The TCH-015 vitest covers every new article (paths resolve, no orphan slugs) and passes.',
      '/studio/guide and each new article measured at 360px (scrollWidth/innerWidth). Copy pending owner review at Verify.',
    ],
    notes: 'Docs: docs/decisions/0206.',
  },
  // Costs: a usage ledger, a Studio dashboard and a sponsor report (owner, 2026-10-24, docs/decisions/0207).
  {
    key: 'OPS-031',
    title: 'A durable ledger of Claude and AssemblyAI usage',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3100,
    dependsOn: [],
    goal:
      'Provider usage lives only in voice_analyses.usage and course_imports.usage, which are deleted with a take or an ' +
      'account, and refused or cut-off calls are never recorded (0207 Context). Keep one row per provider call, with no ' +
      'personal data, so spend can be computed for any past month.',
    acceptance: [
      'Migration 104: provider_usage_events (provider, feature, model, step, token counts, audio_seconds, outcome; no user or take id), RLS on with no policies; record_provider_usage() for service_role only; admin_usage_summary(from, to) for admins only; an insert-only backfill from the usage still stored in voice_analyses and course_imports.',
      'Both pipelines record each provider call through an injected recordUsage dependency: success, a refusal or max_tokens with its usage, an unparsable answer with null tokens (0207 Decision 4). A failing ledger write is logged and never fails the pipeline. Covered by the pipelines\' vitest suites.',
      'supabase/verify/104 full protocol: positive control beside every denial, and the backfill count equals an independent count of the source rows on a non-empty seeded set. Applied locally and re-applied once; hosted only through the gate.',
    ],
    notes: 'Docs: docs/decisions/0207.',
  },
  {
    key: 'OPS-032',
    title: 'Studio: costs dashboard for admins',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3101,
    dependsOn: ['OPS-031'],
    goal: 'One admin-only page in Studio for what the project spends and what it has left (0207).',
    acceptance: [
      'Migration 105: manual_expenses (bills and credit top-ups, USD, reference) and resource_limits (plan limits and dated manual readings), admin-only RPCs; admin_resource_usage() measures database size and Storage per bucket.',
      'lib/costs: a dated price table, pricing of usage totals (an unknown model is unpriced, never $0), the month summary and the estimated credit left, all under vitest.',
      '/studio/costs (admin only, a "Costs" nav entry): the month\'s total, AI estimate, bills and credit left; spend by provider and feature; daily bars; resources against limits; expense and limit editing. Every state measured at 360px; docs/ui-decisions.md entry; a Studio Guide article for admins. Existing classes and tokens only.',
    ],
    notes: 'Docs: docs/decisions/0207.',
  },
  {
    key: 'OPS-033',
    title: 'Sponsor report: a PDF of expenses',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3102,
    dependsOn: ['OPS-032'],
    goal: 'An admin downloads a PDF of the project\'s expenses for a period, to show sponsors (0207 Decision 8).',
    acceptance: [
      'GET /api/studio/costs/report?from=&to= (admin only, no-store) returns a PDF built with @react-pdf/renderer from the same summary as the page: totals by month and category, every manual expense with its reference, the usage estimate with its method note, unpriced usage listed apart. No per-user rows.',
      'Cyrillic text renders (an embedded OFL font). The renderer reaches no English route (client-reference manifests) and npm run budget is unchanged on every English route.',
      '/studio/costs gains a "Sponsor report" card with a period and Download. The generated PDF is opened and its totals match the page.',
    ],
    notes: 'Docs: docs/decisions/0207. New npm dependency approved by the owner in the planning session.',
  },
  // Project review, 2026-11-02 (owner): learner enhancements first, then teacher ones.
  {
    key: 'PROG-008',
    title: 'Course complete: the finishing moment and what comes next',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3110,
    dependsOn: [],
    goal:
      'Finishing a course\'s last lesson shows only "Back to course" (app/components/lesson-player/LessonCompletion.tsx:111-116), ' +
      'and nothing in app/ or lib/ marks a course complete. docs/handoff.md: "Completion is the product", and revenue tracks ' +
      'new courses shipped, so a learner who has just finished one is the best prospect for the next. Give the finish a ' +
      'moment of its own and a way forward.',
    acceptance: [
      'A pure function in lib/ (vitest) decides "course complete" from what the page already has: the signed-in learner\'s server summary or the anonymous visitor\'s local stores, plus this session\'s answers. Covered: the last lesson done with an earlier one skipped (not complete), every open lesson done, theory-only lessons (complete when opened, 0143), a cohort learner\'s scheduled lessons (excluded until open). Per-lesson completion stays lesson_completion()\'s (0143); nothing here redefines it.',
      'When a lesson completes the course, the completion card reads "Course complete" with the two progress numbers (lessons N of N, average over completed lessons), never blended into one. The course page shows the same state in its hero.',
      'The completion card\'s "Next lesson" targets the first open lesson that is not complete (pickContinueLesson, lib/continueLesson.ts), not the next ordinal from getLessonNav: a learner who skipped lesson 2 and finished lesson 8 is sent to lesson 2, not told "Back to course".',
      'The course-complete state offers the next published, listed course (lib/publicCatalogue.ts; nothing when there is none) and a share link whose og:image is a course-complete card built on app/(english)/courses/ogImageCard.tsx. Whether the score appears on the share card is recorded in docs/decisions (default: no score).',
      'Every new state measured at 360px (npm run viewport360, scrollWidth/innerWidth printed); npm run budget before and after on the free lesson and the course page, each within its limit; a docs/ui-decisions.md entry.',
    ],
    notes: 'From the 2026-11-02 project review. Lesson chrome is English (0080 Decision 5); the course page follows the EN/RU choice.',
  },
  {
    key: 'PLAY-019',
    title: 'Resume a half-done lesson',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3120,
    dependsOn: [],
    goal:
      'docs/decisions/0143 counts an exercise as answered once it was answered in any attempt, but the player counts only ' +
      'the current visit (sessionProgress, lib/lessonPlayer/session.ts). A learner who answered 5 of 10 exercises, left and ' +
      'came back reads "10 exercises left" in the strip and the completion card, while the course page says "5 of 10 ' +
      'exercises". Make the player agree with the course page.',
    acceptance: [
      'A pure function in lib/lessonPlayer/ (vitest) returns the exercises the learner has already answered in this lesson: signed in, from the server by the same rule as lesson_completion() (0143); anonymous, from the local attempt store (attemptStore.ts). Covered: no earlier attempt, some answered, all answered, a republished lesson whose exercise changed (0143 Decision 3).',
      'The progress strip and the completion card count that set: the strip opens at 5/10, and the card turns to "Lesson complete" once the other 5 are answered in this visit.',
      'An exercise answered before shows a muted "Answered before" mark. Its inputs stay empty and answering it again works as today: answers are not restored, so 0088\'s option B stays declined. A decision file revisits 0088 for the answered set and says which score the completion card shows; it is never lower than the learner\'s best ("Display the best score, always", docs/handoff.md).',
      'Measured at 360px with a half-done lesson, signed in and anonymous (scrollWidth/innerWidth printed); npm run budget on the free lesson before and after, within its limit; a docs/ui-decisions.md entry.',
    ],
    notes:
      'From the 2026-11-02 project review. Assumption, not measured: in-app browsers (Instagram, Telegram) drop the page ' +
      'when the learner switches apps, which would make a half-done lesson common.',
  },
  {
    key: 'PROG-009',
    title: '/my: an "Up next" card',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3130,
    dependsOn: [],
    goal:
      '/my stacks up to eight sections in a fixed order (app/(english)/my/page.tsx:113-250), so an unread teacher reply or ' +
      'homework due tomorrow can sit below the calendar. Lead the page with the few things the learner should do now.',
    acceptance: [
      'A pure ranking in lib/ (vitest) over data /my already reads: an unread teacher reply, then the undone homework with the soonest due date, then the Continue lesson (PROG-003), then a call in the next 7 days. At most 3 rows; nothing when there is nothing to do. Ties and homework with no due date covered.',
      'The card sits at the top of /my in the paper look (existing surfaceClasses and tokens), EN/RU by the saved choice with no toggle. No new read: the page\'s Promise.all keeps its count.',
      'Measured at 360px with no items, each kind alone, all kinds, and in RU (scrollWidth/innerWidth printed); npm run budget /my before and after, within its limit; a docs/ui-decisions.md entry.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'TCH-017',
    title: 'Studio inbox: homework due and done',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 3140,
    dependsOn: [],
    goal:
      'The inbox (app/(studio)/studio/page.tsx:202-295) lists cohort recordings, questions, drafts and calls. A seat teacher ' +
      'with self-paced courses and homework sees only questions there, though the page says "across every course you ' +
      'edit". Assigning and then checking homework is the teacher\'s core loop (0141).',
    acceptance: [
      'The inbox gains a "Homework" section: assignments due in the next 7 days or past due with at least one recipient not done (course · lesson, "k of n not done", the due label, a link to the assignment on /studio/homework), and assignments everyone finished in the last 7 days. Built from teacher_homework_list and teacher_homework_progress (lib/homework/homeworkServer.ts); the grouping is a pure function in lib/studio/inbox.ts under vitest. If a needed field is missing from those RPCs, stop and ask before writing a migration.',
      'The "Nothing needs your attention" state and GetStarted\'s inboxHasItems count the new section. A past due date is never a destructive colour (0152). A lapsed seat still sees the section: reading is not frozen (0155).',
      'Measured at 360px with each row kind and with none (scrollWidth/innerWidth, document and main, printed); the "homework" Studio Guide article updated in the same commit if it describes the inbox; a docs/ui-decisions.md entry.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'TCH-018',
    title: 'Homework results by exercise',
    milestone: 'M4',
    epic: 'TCH',
    type: 'task',
    rank: 3150,
    dependsOn: [],
    goal:
      'A homework card on /studio/homework shows each student\'s Done, lessons done and best score. Per-exercise answers ' +
      'exist only on each learner\'s page (TCH-003), so "who missed exercise 4" takes one page visit per student. Show an ' +
      'assignment\'s results by exercise.',
    acceptance: [
      'An assignment gains a "Results" view: one row per linked recipient, one column per exercise of the assigned lesson (per lesson for a whole-course assignment), each cell the earned/possible of that student\'s best attempt or "—". A cell opens the student\'s answer rendered as TCH-003 renders it.',
      'Only students linked to the teacher, by the rule 078 (linked_student_answers) applies. If a new RPC is needed, it is a migration with a supabase/verify script: a positive control beside each denial (not linked, link ended, not the teacher\'s assignment), applied locally, and to hosted only through the hosted-apply gate.',
      'Measured at 360px: the grid in its own horizontal scroller with the student column sticky (the review queue\'s status table precedent), scrollWidth/innerWidth printed; the "homework" Studio Guide article updated; a docs/ui-decisions.md entry.',
    ],
    notes:
      'From the 2026-11-02 project review. The exposure is what TCH-003 already shows a linked teacher; the course stats\' ' +
      '5-learner threshold (0121) is for learners who are not linked.',
  },
  {
    key: 'AUTH-022',
    title: 'Duplicate a lesson or a course in Studio',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 3160,
    dependsOn: [],
    goal:
      'Studio has no way to copy a lesson or a course (grep finds none outside the importer), so a seat teacher who wants a ' +
      'variant for another level or group rebuilds it by hand.',
    acceptance: [
      'Migration NNN: duplicate_lesson(p_lesson) copies the lesson\'s current draft (its published content if it has no draft) into a new draft lesson in the same course; duplicate_course(p_course) copies the course and its lessons into an unpublished, unlisted draft course with the caller as editor. Both are SECURITY DEFINER, check can_edit_course, call _studio_can_write (0155), pick a free slug, and copy no attempts, opens, runs, invites, enrolments, grants, homework or voice submissions.',
      'Lesson images: the course delete route purges the whole <course_id>/ prefix of the lesson-images bucket (app/api/admin/courses/[id]/route.ts), so a copy that points at the original\'s objects loses them when the original is deleted. The copy gets its own objects, or another fix recorded in docs/decisions, proven by deleting the original on the local stack and loading the copy.',
      'supabase/verify script, full protocol: a positive control beside each denial (not an editor, lapsed seat); a copied course is neither listed nor published; nothing learner-side is copied. Applied locally and re-applied once; hosted only through the hosted-apply gate.',
      '"Duplicate" on a lesson row of the course editor and on the course editor itself, inside WriteArea (disabled on a frozen seat), landing on the copy with a toast. The Studio Guide article for the flow updated in the same commit (lib/studioGuide/articles.test.ts passes). Measured at 360px with the confirm open; a docs/ui-decisions.md entry.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  // M5, tech debt from the 2026-11-02 project review. Nothing here changes what a learner or teacher sees,
  // except where a card says so and records it.
  {
    key: 'OPS-034',
    title: 'Remove populate-tmp.mjs from the repo root',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3200,
    dependsOn: [],
    goal:
      'populate-tmp.mjs is tracked and referenced nowhere. It reads SUPABASE_SERVICE_ROLE_KEY from .env.local, creates ' +
      'users with the hardcoded password "Test123456!" on whatever project .env.local points at (which can be hosted), ' +
      'never cleans up, and writes to the dormant tutor tables (tutor_invites, assignments). A stray run against hosted ' +
      'leaves real accounts with a known password.',
    acceptance: [
      'The file is deleted; rg "populate-tmp" over the repo prints 0 hits.',
      'With the owner\'s go-ahead, a read-only hosted count of auth users whose email is like lc-smoke-%@example.com is in the evidence comment. Removing any found is the owner\'s call, not this card\'s.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'SHELL-036',
    title: 'Studio: cache getCourseAccess() and run the layout\'s reads together',
    milestone: 'M5',
    epic: 'SHELL',
    type: 'task',
    rank: 3210,
    dependsOn: [],
    goal:
      'getCourseAccess() (lib/courseAccess.ts:37) is not wrapped in cache(), and the Studio layout and 18 other Studio ' +
      'files call it, so a Studio page load runs the profile read, then the course_editors and has_author_seat reads, ' +
      'twice. The layout then awaits the waiting rows, the teacher threads and the write state one after another ' +
      '(app/(studio)/studio/layout.tsx:21-43), and the inbox awaits the write state, canImportCourse() and the checklist in ' +
      'sequence (app/(studio)/studio/page.tsx:173-178).',
    acceptance: [
      'getCourseAccess is wrapped in React cache(), like getStudioWriteState and canImportCourse. The layout starts its reads after the access check in one Promise.all, each keeping its fail-soft behaviour (a failed badge read hides the badge, not the page). The inbox starts the write state and canImportCourse together.',
      'The Supabase requests one Studio navigation makes (/studio and a course editor, as an admin and as a seat holder) are counted before and after, from the local stack\'s API logs or a request counter, and both counts are printed in the evidence. Any latency gain is a hypothesis until measured.',
      'npm run check and npm test exit 0; /studio and the course editor render unchanged at 360px (scrollWidth/innerWidth printed).',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'SHELL-037',
    title: 'English pages: start independent reads together, one fail-soft helper',
    milestone: 'M5',
    epic: 'SHELL',
    type: 'task',
    rank: 3220,
    dependsOn: [],
    goal:
      'The lesson page awaits the lesson, nav, account, all of the learner\'s homework, the attempt summary and the voice ' +
      'context one after another (app/(english)/courses/[courseSlug]/[lessonSlug]/page.tsx:59-128). The course page awaits ' +
      'attempts and cohort, then Telegram, then the account, then the last-opened lesson ([courseSlug]/page.tsx:92-115). ' +
      '/my reads the account after its eight-way Promise.all (app/(english)/my/page.tsx:87) and carries five copy-pasted ' +
      'try/catch "courtesy" wrappers (my/page.tsx:259-324). <AccountMenu email={signedIn.email} username=… studio=… ' +
      'unread=…> is spelled out by hand at 11 call sites.',
    acceptance: [
      'On the lesson page, the course page and /my, every read that does not need another read\'s result starts in the same Promise.all. Behaviour is unchanged: an anonymous visitor pays for no read they skip today, and a failed courtesy read still leaves only its own section out.',
      'One fail-soft helper in lib/ (vitest: resolves, logs and falls back on a throw) replaces /my\'s five wrappers. AccountMenu takes the account object getSignedInAccount returns, and every call site passes it.',
      'Server render time measured before and after on a local production build (median of 10 loads each, printed) for the free lesson anonymous and signed in, the course page and /my. npm run budget unchanged on every route (printed before and after).',
    ],
    notes: 'From the 2026-11-02 project review. The reel-to-lesson path is a hard requirement (docs/handoff.md, "Performance boundary").',
  },
  {
    key: 'OPS-035',
    title: 'One UUID check and one Studio RPC relay',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3230,
    dependsOn: [],
    goal:
      'The UUID pattern is written out in 19 files across app/ and lib/; one copy is case-sensitive ' +
      '(lib/courseImport/formats.ts:50, no /i) where the others are not. isId is defined three times (app/api/studio/ ' +
      'authors, course-grants, teacher-groups), and the RPC relay with its error-to-status map twice ' +
      '(app/api/studio/teacher-groups, app/api/studio/homework).',
    acceptance: [
      'lib/ids.ts exports isUuid (vitest: lower and upper case, braces, empty string, non-string) and the pattern fragment the two composed regexes need (lib/voice/recording.ts, lib/voice/analysis/staging.ts). Every copy imports it; rg for the literal pattern finds only lib/ids.ts.',
      'The case-sensitive copy\'s callers are read first, and whether accepting upper case changes behaviour there is written in the evidence.',
      'One relay helper for the Studio JSON routes maps an RPC refusal to its status (not_found 404, forbidden or seat_lapsed 403, else 400; a transport error 500), under vitest. Both routes use it with their responses unchanged.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'AUTH-023',
    title: 'Studio button and pill classes in one module',
    milestone: 'M5',
    epic: 'AUTH',
    type: 'task',
    rank: 3240,
    dependsOn: [],
    goal:
      'PRIMARY_BUTTON, SECONDARY_BUTTON and ICON_BUTTON are copied into 11 Studio files plus ' +
      'app/(studio)/studio/costs/costsClasses.ts, and the copies have drifted: the PRIMARY_BUTTON in ' +
      'app/(studio)/studio/learners/StudentLinksPanel.tsx:31 has no disabled: styles. Hypothesis, unverified: under a ' +
      'frozen seat (WriteArea\'s disabled fieldset) that button does not dim like the others.',
    acceptance: [
      'One Studio class module (the app/(english)/surfaceClasses.ts precedent; costsClasses.ts folded in) defines each shared class once; every Studio copy imports it, and rg shows one definition of each.',
      'StudentLinksPanel\'s button checked in a browser under a lapsed seat before and after (computed opacity or a screenshot in the evidence). If it changes visually, a docs/ui-decisions.md line records it.',
      'Otherwise no visual change: /studio/learners, /studio/homework and /studio/authors measured at 360px (scrollWidth/innerWidth printed).',
    ],
    notes: 'From the 2026-11-02 project review. The English /my/settings buttons are a different set and stay out of scope.',
  },
  {
    key: 'PLAY-020',
    title: 'Lesson page clients: one props type and one frame',
    milestone: 'M5',
    epic: 'PLAY',
    type: 'task',
    rank: 3250,
    dependsOn: [],
    goal:
      'LessonPageClient and LinkedLessonPageClient list the same 12 props by hand, and the second carries "Keep the rest of ' +
      'this file in step with LessonPageClient". They have drifted once already: LinkedLessonPageClient had no grid-paper ' +
      'until 2026-10-24 (docs/ui-decisions.md, "Voice task: the sent take stays while recording again"). They are siblings ' +
      'on purpose (0153 "Budget"), so share the type and the frame, not the component.',
    acceptance: [
      'A shared props type and a shared frame (the grid-paper wrapper, the header and the progress strip) used by both clients; no prop is listed twice.',
      'npm run budget before and after on the free lesson and on a linked student\'s lesson, unchanged (printed); the Ask-the-teacher chunk still loads only for a linked student.',
      'Both lesson variants measured at 360px (scrollWidth/innerWidth printed); npm test passes.',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'AUTH-024',
    title: 'Split CourseDetailView and PracticeItemForm, one module per file',
    milestone: 'M5',
    epic: 'AUTH',
    type: 'task',
    rank: 3260,
    dependsOn: [],
    goal:
      'app/(studio)/studio/courses/[id]/CourseDetailView.tsx is 880 lines with 27 useState and four components (the ' +
      'editor, LessonsSection, EditLessonDialog, EditorsSection). .../lessons/[lessonId]/PracticeItemForm.tsx is 934 lines ' +
      'holding five per-type forms, while lib/items is one module per type. CLAUDE.md asks for one module per file.',
    acceptance: [
      'Each section of CourseDetailView and each per-type form of PracticeItemForm moves to its own file as a pure move: no behaviour, class or copy change (the diff shows moves and imports only).',
      'The editor test project passes unchanged; npm run check exits 0.',
      'The course editor and one form per item type measured at 360px before and after, with identical scrollWidth/innerWidth (printed).',
    ],
    notes: 'From the 2026-11-02 project review.',
  },
  {
    key: 'OPS-036',
    title: 'Typed Supabase client (spike)',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3270,
    dependsOn: [],
    goal:
      'The app has 181 .rpc("…") call sites over 105 migration files and no generated Database type (lib/supabase/*: ' +
      'none). RPC names and p_* parameters are unchecked strings, so a renamed parameter fails only at runtime, and results ' +
      'are cast by hand (as Record<string, unknown>[] in 14 places).',
    acceptance: [
      'Types generated from the local stack (npx supabase@2.120.0 gen types typescript --local) into lib/supabase/database.types.ts; the tsc error count with Database applied to the server, browser, anon and admin clients is printed.',
      'A decision file records the choice from that count: adopt everywhere, adopt for RPCs only, or drop; and, if adopted, how drift is caught (a check that regenerated types match the committed file).',
      'If adopted, npm run check and npm test exit 0 with the typed clients; if dropped, only the decision file is committed.',
    ],
    notes: 'From the 2026-11-02 project review. Counts from rg on 2026-11-02; re-derive them when the card starts.',
  },
  // Proposed in PROG-008's closing comment (#267), filed by the owner 2026-11-02.
  {
    key: 'PROG-010',
    title: 'Course complete in an anonymous visitor\'s course hero',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3170,
    dependsOn: ['PROG-008'],
    goal:
      'PROG-008 shows "Course complete" in the course page hero to a signed-in learner only (docs/decisions/0209 Decision 4). ' +
      'An anonymous visitor\'s progress is known only after hydration, from the local stores, and 0179 forbids local progress ' +
      'from moving the layout, so a visitor who finished every lesson sees the ordinary hero. Give them the finished state ' +
      'without a layout shift.',
    acceptance: [
      'A reserved-space design (0179) shows the visitor\'s finished state in the hero after hydration, decided by isCourseComplete (lib/courseCompletion.ts) over anonAttemptSummary; nothing re-derives completion.',
      'Layout shift measured 0 between a fresh and a finished anonymous load (the 0179 method), and the hero\'s height unchanged.',
      'Measured at 360px (scrollWidth/innerWidth printed) fresh and finished, EN and RU; npm run budget on the course page before and after, within its limit; a docs/ui-decisions.md entry.',
    ],
    notes: 'Proposed in #267 (PROG-008).',
  },
  {
    key: 'OPS-037',
    title: 'Local fixture covers that render in share cards',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3280,
    dependsOn: [],
    goal:
      'On the local stack every course\'s og:image fails: the fixture cover (lesson-images/fixture-cover.png) is not an ' +
      'image Satori can decode ("Unsupported image type: unknown" in the next start log, PROG-008 run, #267), so the course, ' +
      'lesson, invite and course-complete share cards cannot be checked locally without editing a cover by hand.',
    acceptance: [
      'scripts/seed-local-fixtures.ts uploads a real PNG cover; the reason the current object fails is recorded (re-derived, not assumed).',
      '/courses/future-imperfect/opengraph-image and /completed/future-imperfect/opengraph-image answer 200 image/png on the local stack (printed), with the cover drawn.',
    ],
    notes: 'Proposed in #267 (PROG-008).',
  },
  // Proposed in PLAY-019's closing comment (#268), filed by the owner 2026-11-02.
  {
    key: 'OPS-038',
    title: 'Trace the free lesson\'s +2.3 KB from PLAY-019',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3175,
    dependsOn: ['PLAY-019'],
    goal:
      'PLAY-019 (7951949, docs/decisions/0210 "Measured") moved /courses/future-imperfect/true-or-false from 257.0 to ' +
      '259.3 KB of its 260 KB budget, more than the code it added would suggest, and the cause was not traced. The free ' +
      'lesson is the reel entry point, so 0.7 KB of headroom blocks the next change to the player.',
    acceptance: [
      'A per-chunk comparison of npm run budget before and after 7951949 (same local stack, same env) names the chunks that grew and by how much (printed).',
      'The cause is recorded in a decision file: re-derived from the chunks, not assumed.',
      'The free lesson regains at least 2 KB of headroom (npm run budget printed), or the decision file says why that is not possible without a design change.',
    ],
    notes: 'Proposed in #268 (PLAY-019).',
  },
  {
    key: 'PLAY-021',
    title: 'Carry unchanged exercises across a republish',
    milestone: 'M5',
    epic: 'PLAY',
    type: 'task',
    rank: 3290,
    dependsOn: ['PLAY-019'],
    goal:
      'PLAY-019 counts only the played version\'s attempts (docs/decisions/0210 Decision 3): a learner cannot read superseded ' +
      'versions (lesson_versions RLS, 041), so the player cannot tell an unchanged exercise from a changed one. After a ' +
      'republish a half-done lesson restarts at 0 in the player while the course page still shows the older version\'s ' +
      'progress (0143 Decision 3).',
    acceptance: [
      'A SECURITY DEFINER read (migration, through the hosted-apply gate) returns, for the caller and the played version, the exercises answered on an earlier version of the same lesson whose block has the same id and an identical item; never another user\'s rows, never an item\'s content.',
      'The verify script seeds a republish with one unchanged and one changed exercise and prints the unchanged one returned and the changed one not, with a positive control beside every denial (anonymous, another user).',
      'The player counts those exercises in the strip and marks them "Answered before"; lib/lessonPlayer/answeredBefore.ts tests cover it.',
      'Measured at 360px with a republished half-done lesson (scrollWidth/innerWidth printed); npm run budget on the free lesson before and after, within its limit.',
    ],
    notes: 'Proposed in #268 (PLAY-019). Worth doing only if the partner republishes lessons learners are part-way through.',
  },
  // Owner, 2026-11-14, while planning MIG-001 (#294): Discord goes completely.
  {
    key: 'OPS-040',
    title: 'Remove the Discord feedback webhook',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3291,
    dependsOn: [],
    goal:
      'Discord sign-in is gone (docs/decisions/0221); the feedback webhook is the last Discord dependency. The owner ' +
      'removes it (2026-11-14), so Discord leaves the app, the environment and the subprocessor list.',
    acceptance: [
      'lib/feedbackNotify.ts\'s Discord sending, its call sites and its tests are removed; feedback is still stored and still listed for admins (shown with one submitted row on the local stack).',
      'FEEDBACK_DISCORD_WEBHOOK_URL is gone from .env.example, .env.local.example, docs/setup.md and every reader.',
      'subprocessors.md loses the Discord row, with a version bump and a change-log line; the privacy policy changes too if it names Discord. Removing a recipient is not material (0095; the 1.7 precedent). The legal diff is shown to the owner before commit.',
      '`rg -i discord` over tracked files is printed before (non-zero) and after; every remaining hit is explained (decision history, change logs).',
    ],
    notes:
      'After the push, the owner deletes the Vercel variable and then the webhook in Discord, in that order. ' +
      'The Discord message is the only way the owner learns that new feedback arrived: app/api/feedback/route.ts calls ' +
      'notifyNewFeedback from after(), nothing else (no in-app notification, no sidebar badge on /app/admin/feedback, ' +
      'no email: the app sends none, subprocessors.md "Resend" row). After this card, new feedback is seen only by ' +
      'opening /app/admin/feedback. A replacement, if any, is the owner\'s call and a separate card. ' +
      'MIG-001 inventories Discord as "removed by OPS-040, owner 2026-11-14; not recreated".',
  },
  // Proposed in AUTH-022's closing comment (#272), filed by the owner 2026-11-02.
  {
    key: 'SHELL-038',
    title: 'Course editor: a long unbroken title must not widen Studio at 360px',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 3295,
    dependsOn: [],
    goal:
      'AUTH-022 measured the course editor at 360px (docs/ui-decisions.md, "Studio: Duplicate a lesson or a course"): with a ' +
      '64-character unbroken course title the page\'s own scroller (main) reached 1028/360, because the h1 and the slug line ' +
      'have no break rule and the Publish button is pushed out with them. It was the same with the file stashed, so it is ' +
      'not from AUTH-022.',
    acceptance: [
      'The course editor\'s h1 and slug line break inside a long unbroken word, and the Publish / Unpublish button stays inside the page (class change only, existing tokens).',
      'Measured at 360px on a course with a 64-character unbroken title, with and without the Stats and Duplicate buttons wrapping: scrollWidth/innerWidth and main scrollWidth/clientWidth printed, main not wider than its box from the title and slug (the 389/360 from long lesson-row titles measured in AUTH-022 is either fixed here or named with its source).',
      'A docs/ui-decisions.md entry.',
    ],
    notes: 'Proposed in #272 (AUTH-022).',
  },
  {
    key: 'ANON-019',
    title: 'Remove Discord sign-in from the codebase (the owner disabled the provider in Supabase)',
    milestone: 'M4',
    epic: 'ANON',
    type: 'task',
    rank: 3296,
    dependsOn: [],
    goal:
      'The owner disabled the Discord provider in the hosted Supabase project on 2026-11-05, so every Discord button the app still shows now ends in a provider error. ' +
      'Remove Discord sign-in from every screen that offers or lists it, and from the code, copy and docs that describe it. ' +
      'The Discord feedback webhook (lib/feedbackNotify.ts, FEEDBACK_DISCORD_WEBHOOK_URL, the webhook row in subprocessors.md) is a different thing and stays.',
    acceptance: [
      'Probe first. A read-only select on hosted: how many auth.identities rows have provider = discord, and how many of those users have no other identity. Print the command and ASK before running it. Both numbers go in the evidence. A user with only a Discord identity has been unable to sign in since the provider was disabled: if there is any, report the count and propose a card (for example, writing to them, or testing whether "Forgot password?" with their Discord email restores access, which is a hypothesis until tested). Do not touch those accounts in this card.',
      'Gone from every screen: the Discord button on /login and /signup (both entries), the Discord button in the lesson’s RegistrationOffer, and the Discord row in both sign-in-method lists (ProvidersSection on /app/settings; SignInMethods and OAUTH_PROVIDERS on /my/settings). Where Google shared a two-column row with Discord, Google now takes the full width, under Telegram’s row (0139’s order stays). lib/inAppBrowser.ts still hides Telegram and Google where it did.',
      'Gone from the code: "discord" leaves the OAuthProvider type in lib/authRedirect.ts (tsc then finds every caller), DiscordIcon leaves app/components/ProviderIcons.tsx, alliengllCopy.signupOffer.oauthDiscord goes, and comments that name Discord as a sign-in option are updated. ProviderIcons.tsx’s entry in scripts/hex-literal-baseline.json is lowered by hand to its new count (a reviewed reduction, not --update-baseline). rg -i discord over app/ and lib/ finds only the feedback webhook.',
      'Copy: every list of providers drops Discord, in EN and RU: the sign-up consent note ("Signing up with Telegram, Google or Discord also confirms…"), the lesson’s in-app-browser note (alliengllCopy) and the /my/settings in-app-browser note (settingsCopy, both languages). Each string is printed before and after. Tests that asserted Discord (AuthScreen.test.tsx, RegistrationOffer.test.tsx, lib/authRedirect.test.ts, lib/inAppBrowser.test.ts) are updated to the new set, not deleted.',
      'Docs: docs/setup.md, and a docs/ui-decisions.md entry. Legal: privacy-policy.md §3.1 ("your Google / Discord account") and the Discord OAuth row in subprocessors.md (the webhook row stays), each with the version bump, date and change-log entry its maintainer note requires. The legal diff is shown to the owner at the plan checkpoint, before it is committed. If OPS-029’s drafts (0201) are still unpublished, they move up one version; record that in 0201, as OPS-030 did. A decision file records the removal and the probe.',
      'Measured at 360 and 1280, light: /login and /signup in both entries, a lesson’s RegistrationOffer, /app/settings and /my/settings; scrollWidth/innerWidth printed. `npm run check && npm test`.',
    ],
    notes:
      'supabase/config.toml has no [auth.external.discord] section (only the commented list of providers), so the local stack needs no change. ' +
      'Historical docs (docs/release/definition-of-ready-1.0.md, docs/release/handoff/*, earlier decision files) keep their mentions: they record what was true then. ' +
      'A user with a Discord identity linked beside another method keeps it in auth.identities; the settings lists just stop showing it.',
  },
  {
    key: 'VIS-006',
    title: 'The sign-in screens in the landing’s paper look (log in, sign up, forgot password, check your email, set a new password)',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 3297,
    dependsOn: ['ANON-019'],
    goal:
      'The sign-in screens take the landing’s look (SHELL-027, 0165): grid paper, ink outlines with the hard offset shadow, the Unbounded heading with the yellow marker, the Caveat accent. ' +
      'A learner who arrives from the English surface (isEnglishSurfaceEntry, 0135) gets it on /login, /signup, the "Forgot password?" form and the "Check your email" view. ' +
      '/reset-password ("Set a new password" and "Link expired") gets it for everyone, Colloquiz users included: the page cannot tell which entry a user came from, and Colloquiz now sits behind a footer link (owner, 2026-11-05). ' +
      'This is the "Revisit when" item of 0169. Plain /login and /signup (the Colloquiz entry) stay exactly as they are.',
    acceptance: [
      'Scope: AuthScreen when isEnglishSurfaceEntry(redirectTo) is true, in all four views (log in, sign up, "Forgot password?", and "Check your email" after a sign-up and after a reset request), and ResetPasswordScreen in both its states, for everyone. Plain /login and /signup (the Colloquiz entry with AuthLeftPanel) and the (auth) error boundary are untouched: screenshots of plain /login at 1280 and 360, before and after, are identical. No string changes; the screens stay English (ANON-017).',
      'One behaviour path, one frame: in AuthScreen, state, handlers, redirects, the funnel source (0085), the bfcache reset and the history.replaceState calls are not duplicated or forked, and the two looks differ only in classes and in the English wrappers. The paper frame is one new component in app/(colloquiz)/(auth)/, used by AuthScreen’s English entry and by ResetPasswordScreen. It holds the grid paper, the header, the centred card column and the wrapper classes (surface-alina, bodyFont and the two display font variables, font-sans). Field keeps today’s look by default and gets the paper look through a prop. AuthLeftPanel stays, for plain /login only. Where a class string matches one in app/(english)/surfaceClasses.ts (OFFSET_CTA_CLASS, OUTLINE_CTA_CLASS, PAPER_PANEL_CLASS), it is imported, not copied, so the landing and the sign-in screens change together. AuthScreen.test.tsx passes with no assertion edited (ANON-019’s edits aside).',
      'Layout: EnglishAuthPanel (the violet gradient panel) is deleted. The whole screen is the still grid paper (.grid-paper; no LivePaper, no ClickSpark). At the top is the left half of the landing header: "Alina Cher" in the display face as a link to /, and the tagline in the accent face in --brand-text, with LandingHeader’s sizes, inside LESSON_HEADER_COLUMN_CLASS with the landing’s top padding. That way the wordmark stays in the same place when a learner taps the landing’s "Log in". The header replaces the mobile-only logo chips (AuthScreen’s "Alina Cher", ResetPasswordScreen’s "Colloquiz") at every width. Below it, centred, is one form card in PAPER_PANEL_CLASS (about max-w-md, generous padding). Under the card, in log in and sign up only, ANON-017’s line "Sign in to save your progress and pick up where you left off." appears in the accent face with the Brain icon, styled like the comic panel’s note.',
      'Inside the card. Heading: font-display, extrabold, tight tracking, with its last word on the marker (Marker from AlinaMarks): Welcome back, Create account, Reset password, Check your email, Set a new password, Link expired. The heading’s accessible text is unchanged. OAuth buttons (Telegram, Google): the OUTLINE_CTA_CLASS treatment (2px ink outline, card fill), with the same icons and the same disabled behaviour. The "or" divider: dashed lines in border-ink/40. Inputs: 2px ink outline, rounded-xl, card fill. On focus, a 3px hard offset shadow in --brand-text replaces the soft ring; its contrast against the card is printed for both themes and is at least 3:1. Sign In, Create Account, Send reset link, Update password and every "Back to sign in": OFFSET_CTA_CLASS at full width; when disabled they neither lift nor press. "Forgot password?", the Sign up / Sign in switch, "Try again", Terms and Privacy Policy use the landing’s "All courses" link style. Notice and error boxes keep their tokens. "Check your email": the gradient chip becomes a round sticker in the hero sticker’s style (bg-highlight, border-2 border-highlight-foreground, shadow-offset, rotate-6), with the Mail icon in highlight-foreground. No new colour and no hex: tokens only, and the hex-literal guard passes.',
      '/reset-password’s "Back to sign in" goes to /login?error=recovery_expired&next=/ instead of /login?error=recovery_expired, so the sign-in screen it opens keeps the paper look. Nobody’s destination changes: / is where a sign-in without next already lands (authDest) and where the password update sends everyone (router.push("/")). A check shows /login with both params renders the expired message in the paper look.',
      'Autofill: Chromium paints an autofilled field pale yellow (visible in the owner’s screenshot), and beside the marker that reads as a highlight. In the paper look an autofilled input keeps the card fill and the foreground text, in light and dark, and keeps its focus look. Inputs on plain /login are untouched. Checked in Edge with a saved login.',
      'Fonts: the Unbounded 800 and Caveat 600 definitions move out of app/(english)/layout.tsx into one shared definitions file, following app/bodyFont.ts (0219 Decision 4). That layout and the paper frame both import them, and their options do not change. AuthScreen.test.tsx mocks the new module the way it mocks @/app/bodyFont. Preloads from .next/server/next-font-manifest.json, by route group, before and after, in the same table as 0219: the English routes, Studio and /app are unchanged, and only /login, /signup and /reset-password may gain Unbounded. If Unbounded reaches the preloads of any other route, stop and report with the table; do not change cssChunking (0219 Decision 6). The network log shows Caveat requested on /login?next=/ and /reset-password, and not on plain /login.',
      'TAGLINE moves from app/(english)/landingCopy.ts to lib/alliengll/copy.ts (landingCopy’s header forbids importing it outside the landing), and LandingHeader imports it from there. It stays one string, Russian in both languages (0156 Decision 11).',
      'Measured, light and dark, at 360 and 1280: the four AuthScreen views on the English entry, and /reset-password in both states (the form needs a session, so sign in as a local fixture learner; "Link expired" is the state without one). scrollWidth/innerWidth is 1 everywhere. At 360×640 the sign-up view scrolls, the header and "Create Account" are both reachable (0139), and the card’s offset shadow is not clipped. Screenshots are looked at in the scratchpad, not committed, and described in the evidence. `npm run budget` before and after (/login), and `npm run check && npm test`. A decision file (next free number) that closes 0169’s "Revisit when" and holds the preload table, and a docs/ui-decisions.md entry.',
    ],
    notes:
      'Known gap, not absorbed: an expired recovery link opened from the email goes through app/auth/confirm/route.ts. That route redirects to /login?error=recovery_expired without next (it skips next for "/reset-password"), so this one path still opens the plain look. Changing it is redirect code with its own route tests; propose a card if it matters. ' +
      'The alternative to the centred card was a two-column layout (a hero-like left column beside the card); the owner can ask for it at the plan checkpoint. ' +
      'The living paper and the sparks are left off on purpose: a form screen stays calm, and sparks would celebrate a press before the sign-in has succeeded.',
  },
  // Proposed in OPS-035's closing comment (#276), filed by the owner 2026-11-06.
  {
    key: 'OPS-039',
    title: 'staging.ts namesNoUser: the dot before the extension matches any character',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3298,
    dependsOn: [],
    goal:
      'lib/voice/analysis/staging.ts namesNoUser builds its check with new RegExp over a template literal that ends in a single backslash, a dot and (webm|ogg|m4a). ' +
      'Inside a template literal a single backslash before a dot is just a dot, so the pattern "." matches any character. ' +
      'namesNoUser therefore accepts a staged name such as "<uuid>/<uuid>Xwebm". Found while OPS-035 moved the UUID pattern; left unchanged there so that card stayed a pure move.',
    acceptance: [
      'Reproduce first: a vitest case that fails today, with a staged name whose separator before the extension is not a dot, printed red.',
      'The dot is escaped (a doubled backslash in the template literal, or String.raw), the case passes, and every existing staging test still passes.',
      'Read the callers of namesNoUser and say in the evidence whether any real staged name (stagedObjectName always writes a dot) was ever rejected or accepted wrongly: the bug only ever loosens the check.',
    ],
    notes: 'Proposed in #276 (OPS-035). Small: no migration, no UI.',
  },
  // Writing tasks, decided by the owner 2026-11-10 (docs/decisions/0225).
  {
    key: 'WRITE-001',
    title: 'Writing task block: editor and practice mode',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3300,
    dependsOn: [],
    goal:
      'An author adds a writing task to a lesson: a prompt and a free text answer where Enter starts a new line, with a tick ' +
      'for whether answers go to the teacher (docs/decisions/0225 Decisions 5 and 6). This card builds the block, the editor ' +
      'and the learner\'s practice mode, with the draft kept in the browser (0225 Decision 3). Sending is WRITE-002. No migration.',
    acceptance: [
      'lib/lessons/taskBlocks.ts gains WritingTaskBlockSchema, a strict { id, kind: "task", type: "writing", prompt: MultilineInlineContentSchema, sendToTeacher: boolean } with sendToTeacher required and no default, added to TaskBlockSchema and TASK_BLOCK_TYPES; WRITING_ANSWER_MAX_CHARS = 4000 is exported. Tests: sendToTeacher missing is refused, an extra field is refused, a prompt with line breaks parses; lib/lessons/plainText.ts renders it.',
      'Every place that assumed a task is a voice task narrows on type, found by tsc and by rg for kind === "task" and \'task\' in app/ and lib/: at least LessonPlayer.tsx (task switch), BlockList.tsx (label, preview, form), the publish route\'s before/after check, and the lesson page\'s hasVoiceTask, which must not load the voice context for a lesson whose only task is a writing task. The list of sites is in the evidence.',
      'Studio\'s lesson editor: "Writing task" in the Add block menu beside "Voice task"; WritingTaskForm with the multiline prompt (InlineField, "Press Enter to start a new line.") and a "Send answers to the teacher" switch with one muted line saying who receives them (0225 Decision 1) and that until sending is built learners practise. The block row reads the friendly label and the prompt. A round trip through parseLessonDocument is tested. The Studio Guide gains a "Writing tasks" article in the same commit (lib/studioGuide/articles.test.ts passes).',
      'Lesson player: a writing-task card in PRACTICE_CARD_CLASS with a "Writing task" pill (not "Exercise N of M", not counted in the strip, the score or completion; tests pin it), the prompt in whitespace-pre-line, a textarea that grows with its text, maxLength 4000 and an N / 4000 counter, and "Practice: your answer stays on this device." Strings in lib/alliengll/writingCopy.ts (English lesson chrome), not copy.ts. The card is a next/dynamic chunk loaded only by a lesson that has a writing task.',
      'The draft is kept in localStorage per lesson and block (key named in the decision file), read after mount so the server HTML is unchanged, written debounced and on pagehide, every access in try/catch, falling back to memory when storage throws or is blocked (vitest: a throwing backend, a blocked property, a corrupt value). The Studio preview keeps it in memory only. Checked in a browser: a reload keeps the text, and the network log shows no request carrying it.',
      'Seed fixtures gain a lesson with a ticked and an unticked writing task. Measured at 360px (scrollWidth/innerWidth printed): the editor with the form open, the player card empty and with a 4000-character draft, and the Studio preview. npm run budget before and after on the free lesson (258.0 of 260 KB when this card was written) and applied-practice, within their limits; if the loader stub tips the free lesson over, one lazy task chunk for both task types (0225 "Revisit when"). A docs/ui-decisions.md entry.',
    ],
    notes:
      'self_check stays the importer\'s mapping for open writing in a PDF (0225 Decision 6). No "Ask the teacher" link on the ' +
      'writing card (Decision 11). Design notes for the whole epic are in 0225.',
  },
  {
    key: 'WRITE-002',
    title: 'Send a written answer: storage, send and lock (migration)',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3310,
    dependsOn: ['WRITE-001'],
    goal:
      'On a ticked writing task, a cohort enrolee sends the answer to the course\'s authors and a linked student to their ' +
      'teacher; everyone else practises (docs/decisions/0225 Decisions 1, 7 and 8). The learner may edit and resend until the ' +
      'teacher publishes feedback, then the answer locks (Decision 2). The feedback shows under the answer on the lesson.',
    acceptance: [
      'Print rule first: the latest migration and the latest delete_my_account body (rg -l "FUNCTION delete_my_account" supabase/migrations | sort | tail -1), printed. Migration NNN creates writing_submissions (one current answer per (enrolment, lesson, block), and per (user, lesson, block) where enrolment is NULL; body CHECK char_length <= 4000 and a non-whitespace character) and writing_feedback (the voice_feedback shape, body checked by _feedback_content_valid, publish one-way). RLS on, REVOKE ALL, SELECT for authenticated: the owner reads their own answers and only published feedback; teachers have no table policy.',
      'One function decides the route, _writing_route(user, lesson): the lesson open for the caller, the enrolment that opens it first (cohort), else no route for an enrolee whose enrolment does not open it, else linked when a live link satisfies _ask_teacher_allowed. One predicate decides who reads and answers, _writing_can_review: can_edit_course on the cohort route, _teacher_readable_lessons at read time on the linked route, no seat-freeze clause. The page\'s read (writing_task_state) and submit_writing_answer both call _writing_route.',
      'submit_writing_answer(lesson, block, body) checks, in order: signed in; a published version whose block is type writing with sendToTeacher true; the body; the lesson open; a route; then locks the slot and returns locked when feedback is published, else updates in place (same id, a draft feedback stays attached) or inserts. save_writing_feedback refuses a caller _writing_can_review rejects with the same code as an unknown id. writing_review_queue(course, status) returns waiting / draft / answered rows the caller may review, with learner_contact_label. course_delete_blockers gains written_answers; delete_my_account (re-emitted from its latest body, the diff printed) deletes both tables.',
      'supabase/verify script, full protocol, a positive control beside every denial: grants; each error code and the 4000/4001 boundary; the cohort route, the linked route through an edited course, a course assignment and a single-lesson assignment (another lesson refused), a frozen teacher with and without a conversation, an enrolee also linked (files as cohort), an enrolee whose week has not opened, a revoked enrolment; resend keeps the id and the draft, published feedback locks; a republish with the tick off refuses new sends; the reviewer sees the answer before another teacher is shown to see 0; an ended link removes it from the queue and refuses saving; a lapsed seat can still save; account deletion removes both routes; the blocker list. _writing_can_review is added to supabase/verify/083\'s list. Applied locally and re-applied once; the new script and every earlier script for a re-emitted function or touched table print PASS.',
      'The lesson page reads writing_task_state only for a signed-in visitor on a lesson with a ticked task, in the existing Promise.all, failing soft to practice mode. /api/writing/submissions validates and normalises the body (CRLF to LF, trim, the cap; vitest) and maps each refusal to a status. The card\'s states: Send, Sending, "Sent. Waiting for feedback.", unsent changes with Send again, locked with the feedback in the learner\'s bg-brand-subtle box (FeedbackContentView), refused falling back to practice, and retry; a successful send clears the draft. Component tests for each state.',
      'Measured at 360px in each send state (scrollWidth/innerWidth printed); npm run budget before and after on both lesson routes, within limits; a docs/ui-decisions.md entry. Hosted only through the hosted-apply gate, and only after WRITE-004\'s privacy revision is published (0225 Decision 14).',
    ],
    notes:
      'The app code may ship before the migration reaches hosted: every writing read fails soft. The future AI check attaches ' +
      'to submit_writing_answer\'s JSONB response and a writing_analyses table (0225 Decision 13); none of it is built here.',
  },
  {
    key: 'WRITE-003',
    title: 'Studio Reviews: a Written answers tab, the inbox and the badge',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3320,
    dependsOn: ['WRITE-002'],
    goal:
      'A teacher reads the written answers sent to them and writes feedback in Studio. The "Recordings" nav entry becomes ' +
      '"Reviews" with tabs Recordings | Written answers | AI feedback, and the inbox and the badge count both kinds ' +
      '(docs/decisions/0225 Decision 4, superseding the nav label in 0208).',
    acceptance: [
      'RecordingsTabs becomes a three-tab Reviews strip on /studio/reviews, /studio/writing and /studio/voice; the nav entry reads "Reviews", stays active on all three, links to the voice queue while a recording waits, else to written answers while one waits, else to AI feedback, and its badge sums both waiting counts. The choice is one pure function under vitest, including a failed (null) count.',
      '/studio/writing: Course and Status filters (URL-driven, the review queue\'s filter row), then one card per answer from writing_review_queue: the learner, course · lesson (and run on the cohort route), the sent and edited times, the prompt, the answer as text (whitespace-pre-wrap, break-words, never HTML), an "Edited after your draft" note where it applies, and the existing FeedbackEditor posting to a new feedback route. A failed read shows a message, not an error page.',
      'The inbox\'s "Waiting for feedback" gains written-answer rows (per course, linking to the filtered tab) from one cached read shared with the badge, failing soft. A lapsed seat can still answer (0155 Decision 5).',
      'The Studio Guide\'s reviews article updated (lib/studioGuide/articles.test.ts passes). Measured at 360px: the tabs, /studio/writing empty and with waiting, draft and answered cards, the sidebar open with the badge, and the inbox with writing rows (scrollWidth/innerWidth and main printed). A docs/ui-decisions.md entry that supersedes the Recordings line of 0208\'s.',
    ],
    notes: 'Writing drafts in the inbox\'s "Unpublished drafts" are a separate proposal in 0225.',
  },
  {
    key: 'WRITE-004',
    title: 'Privacy revision for written answers',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3330,
    dependsOn: ['WRITE-001'],
    goal:
      'A written answer sent to a teacher, and the teacher\'s feedback on it, are a new data category, which docs/decisions/0095 ' +
      'counts as material, and a practice draft now stays in the browser. The privacy policy says so before migration ' +
      'WRITE-002 is applied to hosted (0225 Decision 14).',
    acceptance: [
      'privacy-policy.md: a written-answers row in the data table; the browser draft beside the existing on-device lines; the legal basis for the cohort and the teacher-link routes; the teacher section (a linked teacher reads answers sent to them until the link ends); export and erasure; a retention row (until the account is closed, then deleted outright); the version bump, date and change-log entry its maintainer note requires. subprocessors.md unchanged unless a provider is added (none is).',
      'The legal diff is shown to the owner at the plan checkpoint, before it is committed (the ANON-019 precedent). If earlier legal drafts are still unpublished, the version numbers move as 0201 records.',
      'Whether the change needs an in-app notice under 0095 is written in the evidence; adding one is the owner\'s call.',
    ],
    notes: 'Docs only. The owner publishes by pushing; the hosted apply of WRITE-002\'s migration waits for that.',
  },
  {
    key: 'WRITE-005',
    title: 'Written answers on /my and in the account export',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3340,
    dependsOn: ['WRITE-002', 'WRITE-004'],
    goal:
      'A learner finds a teacher\'s feedback on a written answer in /my\'s Feedback section, beside voice feedback, and the ' +
      'account export includes their written answers (0225 Decisions 10 and 14).',
    acceptance: [
      '/my\'s Feedback lists published writing feedback with the course · lesson, the local date and an "Open lesson" link, newest first with the voice items, through the existing fail-soft helper; EN and RU strings with the saved choice. lib/learnerHome.ts tests cover the new kind.',
      'The account export gains a written-answers section: each answer, where it was sent (cohort or teacher, never the teacher\'s private data), and only published feedback (lib/accountExport.ts under vitest).',
      'Pushed only after the migration is applied to hosted: the export route fails as a whole on one failed read (app/api/account/export/route.ts). The push order is stated in the evidence.',
      'Measured at 360px: /my with a writing feedback card, EN and RU (scrollWidth/innerWidth printed); npm run budget on /my before and after, within its limit.',
    ],
    notes: 'A Telegram ping when writing feedback is published is a separate proposal in 0225 (COH-011 knows voice and final only).',
  },
  // Owner, 2026-12-12: an AI check on writing tasks instead of the model answer (docs/decisions/0313).
  {
    key: 'WRITE-006',
    title: 'AI check on writing: decision, privacy policy 1.17 and subprocessors 1.10',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3341,
    dependsOn: ['WRITE-005'],
    goal:
      'Record the owner\'s decisions on an AI check for writing tasks (docs/decisions/0313) and revise the privacy policy and ' +
      'the subprocessor list before anything stores or sends a checked text (0225 Decision 13, 0095).',
    acceptance: [
      'docs/decisions/0313 records who gets the check, one per task, every writing task, the hidden model answer, feedback not grading, the storage deviation from 0225 Decision 13, the switch and the Terms question. docs/handoff.md updated in the same commit.',
      'privacy-policy.md 1.17 covers sections 3 to 5, 7 to 9 and 12 and its changes line; subprocessors.md 1.10 widens the Anthropic row. Both state what Anthropic receives, to be confirmed against lib/writing/analysis/request.ts when WRITE-008 is built.',
    ],
    notes: 'Material change (0095): published before migration 129 reaches hosted and before WRITING_ANALYSIS_MODE is on.',
  },
  {
    key: 'WRITE-007',
    title: 'AI check on writing: storage, allowance and caps (migration 129)',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3342,
    dependsOn: ['WRITE-006'],
    goal:
      'One writing_checks row per AI check: the exact text analysed, its status and result. SQL decides who may check, one ' +
      'check per task (a failed one may be retried) and a daily cap (docs/decisions/0313 Decisions 1, 2 and 6).',
    acceptance: [
      'Print rule first (latest migration, latest delete_my_account body). Migration 129 creates writing_checks (body CHECK 1..4000 with a non-whitespace character; status pending|analysing|done|failed; a partial unique index on (user, lesson, block) where status is not failed), writing_ai_allowance(user), request_writing_check(lesson, block, body) returning JSONB, and service-role claim, finish and fail with a lease. RLS: the owner reads their own rows through a column grant that leaves out usage, failure and lease_until; no app-role writes. provider_usage_events.feature gains writing_analysis. delete_my_account re-emitted from its latest body, the diff printed.',
      'request_writing_check refuses, each with its own code: not signed in, no allowance, a block that is not a writing task in the published version, a bad body, a lesson the caller cannot open (_lesson_access_at), already_checked, and the daily cap of 10 in a rolling 24 hours.',
      'supabase/verify/129 under the full protocol with a positive control beside every denial; applied locally and re-applied once; every earlier verify script for a re-emitted function or touched table prints PASS. Hosted only through the gate, after WRITE-006 is published.',
    ],
  },
  {
    key: 'WRITE-008',
    title: 'AI check on writing: the pipeline and its routes',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3343,
    dependsOn: ['WRITE-007'],
    goal:
      'A learner\'s check runs one Claude call in the route\'s after() and the card polls its status, following the voice ' +
      'pipeline (docs/decisions/0313 Decisions 7 to 9).',
    acceptance: [
      'lib/writing/analysis: mode (WRITING_ANALYSIS_MODE, off unless on), the model-output and stored schemas, the user message (no personal data; the course level, the lesson, the task prompt, the expressions and the text), quote validation against the analysed text, a pure pipeline over injected deps that records usage on every paid call, failures included, and the status read. Each under vitest.',
      'The voice wrapper\'s Claude call is shared with the schema passed in; the voice tests pass unchanged. Prompt prompts/writing-analysis/check-v1.md.',
      'POST /api/writing/checks and GET /api/writing/checks/[id] (which restarts a stalled run). A real check on the local stack for an A2 and a B2 course, with its provider_usage_events row, is in the evidence.',
    ],
  },
  {
    key: 'WRITE-009',
    title: 'AI check on writing: the account export',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3344,
    dependsOn: ['WRITE-007'],
    goal: 'The account export includes the texts a learner checked with AI and their feedback (privacy policy 1.17, section 8).',
    acceptance: [
      'The export gains writing checks (the text, the course and lesson, the status, the feedback, the model and instruction version, the dates; never usage or failure detail), with a format version bump, under vitest.',
      'Pushed only after migration 129 is applied to hosted: the export route fails as a whole on one failed read.',
    ],
  },
  {
    key: 'WRITE-010',
    title: 'AI check on writing: the learner card, and the model answer hidden',
    milestone: 'M4',
    epic: 'WRITE',
    type: 'task',
    rank: 3345,
    dependsOn: ['WRITE-008'],
    goal:
      'A signed-in learner presses "Check with AI" on any writing task and gets the feedback on the card; a visitor is asked ' +
      'to sign in; while the check is on, the self_check example after a writing task is not shown (docs/decisions/0313 ' +
      'Decisions 3, 4 and 8).',
    acceptance: [
      'The card\'s states: the button (disabled while empty), checking, the result, failed with Try again, already checked (a reload shows the stored check), the daily cap, the visitor line with a sign-in link back to the lesson, and the check beside Send and the teacher\'s feedback on a ticked task. Component tests for each.',
      'The hide rule is a pure function under vitest; the player applies it only while WRITING_ANALYSIS_MODE is on, in the lesson and the Studio preview.',
      'Measured at 360px in every state (scrollWidth/innerWidth printed); npm run budget:local before and after on the lesson routes, within limits; a docs/ui-decisions.md entry with the index regenerated.',
    ],
  },
  // Owner, 2026-12-14: proposed in docs/decisions/0314 ("Not in scope"), after migration 130 let a
  // course's editors read finished AI writing checks (Reviews › AI · writing).
  {
    key: 'WRITE-011',
    title: "Written answers: the learner's AI check beside their answer",
    milestone: 'M5',
    epic: 'WRITE',
    type: 'task',
    rank: 3346,
    dependsOn: [],
    goal:
      "On Reviews › Written answers, an author answering a learner's text sees the AI feedback that learner already got on the same task, so " +
      'their written feedback does not contradict or repeat it, the way a cohort recording card shows the voice analysis (0190). Read through ' +
      "migration 130's editor policy (finished checks made after its cutoff, on courses the caller edits); no migration and no privacy change " +
      '(policy 1.18 already names course authors).',
    acceptance: [
      "Each card on /studio/writing whose learner has a finished check on the same task (same learner, lesson and writing block) shows it in a collapsed `<details>` (\"AI feedback\", the voice analysis's place on the recording card: beside the feedback editor at `lg`, under it below), with WritingCheckResult read only; one batched read per page under the caller's session, scoped to the cards' courses; a failed read costs the disclosure, never the queue.",
      'When the checked text differs from the answer on the card (the learner edited after checking), the disclosure says so in one muted line and shows the checked text, never marks on the current answer.',
      'Nothing is shown, and nothing hints at a check, to a reader who cannot read it under RLS: a linked teacher who does not edit the course, or a check made before the cutoff. The row matching (learner, lesson, block, status done) is a pure function under vitest, with a positive control beside each non-match.',
      "Measured at 360px with the disclosure closed and open (a long unbroken word in the checked text), and at 1280px; a docs/ui-decisions.md entry with the index regenerated; the Guide's Reviews and Writing tasks articles say where the check appears; `npm run check && npm test` exit 0.",
    ],
    notes: 'Linked teachers reading checks is a separate card: it changes who reads (policy 1.18 section 5 says a teacher who does not edit the course does not see checks). Inbox, badge and the publish lock are unchanged: a check needs no action.',
  },
  // Owner, 2026-11-20 (author feedback): step 3 of the Studio authoring fixes, split out of the
  // ad hoc session that shipped the visible radio and optional explanations (docs/decisions/0230).
  {
    key: 'AUTH-025',
    title: 'Studio: a rich-text editor with line breaks in every field (replaces "+ Add run")',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 3350,
    dependsOn: [],
    goal:
      'Authors find the list of "runs" confusing: each run is a separate input with Em / EN / A / B buttons, and "+ Add run" splits text into segments ' +
      '(docs/decisions/0033 Decision 3, chosen because a range-selecting editor needs a new npm dependency). They also want Enter to start a new line ' +
      'everywhere they type, not only in voice and writing prompts (0224, 0225). The owner chose a real rich-text editor (2026-11-20), which approves ' +
      'the dependency. The stored shape does not change: still InlineRun[] = {text, marks?}, a line break is a line feed inside text (0224 Option A), so no ' +
      'migration and no SQL change.',
    acceptance: [
      'Schema: InlineContentSchema allows newlines (lib/lessons/inline.ts); heading text stays single-line (a heading is a chapter title, dropTitleHeading compares it). MultilineInlineContentSchema becomes an alias, so 0224 Decision 2\'s parse trap is gone. Plain-string practice fields allow newlines: selection prompt and options, grid statements, ordering elements, matching text sides, the slots prompt, explanations and the fallback; slots accepted answers stay single-line. Unit tests for both sides of each change.',
      'Player: InlineContentView renders a line feed as a line break, which covers every theory block and caption, and a small helper does the same for plain-string practice text (options, statements, ordering rows, matching sides, explanations, slots sentence segments around ___). The existing whitespace-pre-line places keep working.',
      'Editor: one rich-text field per inline field (Tiptap or an equivalent, exact pinned versions, only Document/Paragraph/Text/HardBreak/undo plus four custom marks emphasis, english, mark_a, mark_b; mark_a and mark_b exclude each other). Enter inserts a line break; Em / EN / A / B apply to the selection and show their active state; paste keeps plain text and only those marks. It replaces InlineEditor everywhere (BlockForm fields, list items, table cells, captions, voice and writing prompts); "+ Add run" and the multiline prop are gone. Plain-string practice inputs become auto-growing textareas.',
      'Pure converters runsToDoc / docToRuns in lib/ (merge adjacent same-mark runs, hard break <-> a line feed, an empty field stays [{text:""}] so validation behaves as today), with round-trip tests, including every lesson document in the local stack.',
      'Bundle: no client-reference manifest of an English route mentions the editor package; `npm run budget` before and after, every English route unchanged.',
      'Docs: a decision superseding 0033 Decision 3 and 0224 Decisions 1 and 4; the Studio Guide articles that mention runs updated (lib/studioGuide/articles.ts); the import and draft prompts say line breaks are allowed (bump the import prompt version if it is versioned); a docs/ui-decisions.md entry.',
      'Measured at 360px and 1280px (`npm run viewport360` plus a browser for the open forms): the lesson editor with a theory block and each exercise form open, and the lesson page with a multi-line paragraph, a multi-line option and a voice prompt. In a browser: two lines with Em on one word, saved, reloaded, shown the same in the editor and in the player.',
    ],
    notes: 'Split from the 2026-11-20 ad hoc fixes (commits "Studio: make the multiple-choice correct radio visible" and "Explanations are optional").',
  },
  // Owner, 2026-11-21: two of the three cards proposed in AUTH-025's evidence comment (#323).
  // The third (true-or-false over its JS budget) was declined for now.
  {
    key: 'PLAY-022',
    title: 'Line breaks in the places that still draw text on one line',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3360,
    dependsOn: ['AUTH-025'],
    goal:
      'Since AUTH-025 (docs/decisions/0233) authors can put line breaks in prompts, options, statements, ordering elements, matching text and ' +
      'explanations, and the lesson player draws them. Some places still draw that text on one line and show a break as a space; 0233 "Known limits" ' +
      'lists them. Decide per place whether the break should show, and draw it where it should, so a learner and a teacher read what the author wrote.',
    acceptance: [
      'Each place is re-derived from the code (`rg` for the field it reads) and listed in the decision with what it draws today: at least "Correct: <option>" (WrongAnswerNotes, PLAY-015), the answer review line (LessonCompletion, `truncate`), Studio\'s answer text (TCH-003) and homework results (TCH-018), the ask-the-teacher attachment card\'s option list (TCH-006), and the course stats prompt (`plainText`, AUTH-014).',
      'Per place, a recorded choice: draw the break (LineBreaks), or keep one line (a truncated or clamped line stays one line on purpose); the reason goes in the decision.',
      'Where the break is drawn, a component test shows a two-line value rendering a `<br>`; where it is kept on one line, a test shows the line feed read as a space, not lost or joined without one.',
      'Measured at 360px (`npm run viewport360` with `--expect`, plus a browser for states behind a click) in every changed place, with a two-line value and a long unbroken word.',
      'A docs/ui-decisions.md entry and a decision file.',
    ],
    notes: 'Proposed in #323\'s evidence comment. Not a schema change: the stored text already holds the line feed.',
  },
  {
    key: 'OPS-042',
    title: 'Budget guard: make the signed-in routes measurable',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3370,
    dependsOn: [],
    goal:
      '`npm run budget` cannot measure its signed-in routes: on 2026-11-21 (AUTH-025, #323) `/my` (x2), `/runs/...f1a1`, `/my/messages`, `/my/settings` ' +
      'and `/courses/coh005-fixture` all printed "FAIL (sign-in as <fixture>@example.com: page.waitForURL: Timeout 15000ms exceeded.)" and ' +
      '`/runs/...f1a0` "FAIL (navigation returned 404)", on the run before the change and after it, so those budgets are not enforced at all. ' +
      'Hypothesis (unverified): the script starts `next start` with `.env.local`, which points at the hosted project, while those fixtures are seeded ' +
      'only on the local stack (scripts/seed-local-fixtures.ts). A second gap seen in the same session: the build stamp (`.next/budget-source-fingerprint`, ' +
      'OPS-017, docs/decisions/0089) hashes the `.env*` files, not the Supabase URL the build was actually made with, so a `next build` run with other ' +
      'env vars can be reused by the guard.',
    acceptance: [
      'The cause of each FAIL above is re-derived and printed (which project the server reads, whether each fixture user and run exists there), and the hypothesis in the goal is confirmed or replaced in the decision.',
      'There is one documented way to run the guard so that every route in ROUTES is measured (for example against the local stack with its seeded fixtures), and a run that way prints a KB figure for every signed-in route, with no sign-in timeout.',
      'A route whose fixture is missing fails fast with a message naming the fixture and the seed command, not after a 15 s timeout; shown by a run with one fixture removed (positive control: the same run with it present measures).',
      'The build stamp records the Supabase URL the build was made against, and the guard rebuilds when it differs from the URL it will serve; shown by a run after a build made with another URL.',
      'The budget\'s usage comment, the verify skill and the handoff line on budgets say how to run it; `npm run budget` output before and after is in the evidence.',
    ],
    notes: 'Proposed in #323\'s evidence comment. The true-or-false route being over its own budget (261.0 KB of 260 before AUTH-025) is a separate matter and is not part of this card.',
  },

  // Owner, 2026-11-21: from the review of AUTH-025's Tiptap field (chat).
  {
    key: 'AUTH-026',
    title: 'Studio rich-text field: undo, paste, shortcuts and first paint',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 3380,
    dependsOn: ['AUTH-025'],
    goal:
      'A review of AUTH-025 (2026-11-21) found two bugs in the Studio rich-text field and three gaps. Bugs: Ctrl+Z after removing a list item or table column, ' +
      'or after restoring a version, brings back the old text and saves it, because list items and table cells are keyed by index and the outside-value sync ' +
      'goes into the undo history; and a paste can show something other than what is stored (a heading shows a pasted line break but stores a space; a pasted ' +
      'blank line shows as two paragraphs and is stored as one line break). Gaps: no keyboard shortcuts for the marks; each field renders for one frame without ' +
      'its box when a block expands; every parent re-render calls setOptions on every open editor; field errors are not tied to the field for screen readers. ' +
      'The stored shape does not change. Decisions: docs/decisions/0234.',
    acceptance: [
      'Paste keeps the stored shape: the field\'s document is one paragraph; pasted paragraphs join with a line break (a space in a heading\'s field), a heading\'s pasted <br> becomes a space, and a pasted blank line stays two line breaks, as two typed Enters do. Five tests in richTextExtensions.test.ts, each also asserting that the editor\'s document equals runsToDoc of what the field stores; failing before the change and passing after (both runs printed).',
      'A value changed from outside a field is not undoable, and removing a list item, a table column or a table row removes that field\'s own editor (keys held only in the form, never stored). Tests in RichTextField.test.tsx (outside value; the author\'s own typing still undoes) and BlockForm.richText.test.tsx (list item, table column); failing before, passing after.',
      'Ctrl/Cmd+I toggles Em, also on a Russian keyboard layout; EN, A and B take the shortcuts recorded in 0234. Each button\'s tooltip names its shortcut for the platform (⌘ on macOS, Ctrl elsewhere) and the button carries aria-keyshortcuts. Tests in richTextExtensions.test.ts and RichTextField.test.tsx.',
      'A field and its text are in the DOM in the first commit after a block expands; a parent re-render with the same value does not call the editor\'s setOptions; a field with errors is aria-invalid and described by its error text, one without is neither. Tests in RichTextField.test.tsx.',
      'Studio only, as in 0233: rg shows no file under app/(english) or app/components/lesson-player importing RichTextField or richTextExtensions.',
      'docs/decisions/0234; a docs/ui-decisions.md entry (tooltips name their shortcut, no other visual change); the Studio Guide tip on Em / EN / A / B names the shortcuts. No new visual state, so no 360px run; the evidence says "Not measured: no new state".',
    ],
    notes: 'From the 2026-11-21 review of AUTH-025 (chat). Not here: whether A / B / EN marks should stop at the last letter (inclusive: false) is an author question.',
  },

  // ------------------------------------------------------------ notebook ---
  // The learner notebook, owner 2026-11-24 (docs/decisions/0235), scoped from
  // prompts/notebook-backlog.md. For every card: counts are printed, never typed;
  // a check over zero rows is a FAIL; a positive control sits beside every denial;
  // a card touching an English route prints npm run budget before and after, run
  // on the local stack through --url with the environment named (0235); no card
  // raises a budget; every new state is measured at 360px, EN and RU.
  {
    key: 'PROG-011',
    title: 'Notebook data model, copy rule and retention',
    milestone: 'M4',
    epic: 'PROG',
    type: 'decision',
    rank: 3390,
    dependsOn: [],
    goal:
      'Settle everything the notebook\'s schema and reads depend on before a migration is written. The bar (owner, 2026-11-24, docs/decisions/0235): a signed-in learner has one place, /my/notebook, that shows what they can say and what they have saved (phrases said out loud, fixes, phrases to try, their own notes, the latest AI summary and a short record of their study). The text outlives the 6-month audio purge, and a linked teacher reads the part that comes from lessons they can already read. This card lays out options with evidence; the owner picks.',
    acceptance: [
      'Tables: one entries table with a kind (said / fix / own) plus a summaries table, or another shape, with columns, length limits (phrase, note), indexes and the row count a heavy learner reaches. Copied rows reference voice_submissions ON DELETE CASCADE, and not voice_analyses: replacing a take deletes the voice_submissions row and the retention purge keeps it (096, 098), so one key gives both rules. The options say how an entry stays readable when its lesson is renamed, archived or unpublished, and what its course and lesson keys do when a draft course is deleted (course_delete_blockers).',
      'Copy: inside voice_analysis_finish (the only writer of status done, 096:293), an AFTER UPDATE trigger on voice_analyses, or the app pipeline. For each, what happens when the copy fails: the analysis must still reach done, and something must recover the missing copy. The owner\'s lean, to be argued with: voice_analysis_sweep re-runs the copy, idempotently, for done, non-hidden analyses with no copied summary. The option says how that does not bring back a summary or an entry the learner deleted (there are no tombstones), for example by a copied marker on the analysis row or by making summaries not deletable.',
      'A copy marks its analysis as copied in the same transaction (for example a copied_at column), and the one-time backfill sets the same mark. The recovery path copies only analyses never marked, so a learner\'s deletion is never undone. Shown on the local stack: delete a copied summary, run the recovery, it stays deleted; force a failed copy, run the recovery, the entries appear exactly once.',
      'Backfill: one step inside the migration, guarded so that re-applying the file copies nothing (the gate re-applies it), with its counts. Hiding an analysis removes its entries; there is no unhide today.',
      'Meanings settled: a started course; whether a phrase said in two takes is one row or two, and which of them the phrases number counts; whether a summary can be deleted; which enrolment\'s before take counts on a repeat run; what a before block id changed by a republish does.',
      'Teacher read path: one SECURITY DEFINER RPC over _teacher_readable_lessons (080:530, per lesson) or a policy, and why; whether _is_teacher is also required (079 checks it, 078 and 080 do not). Own notes are never returned.',
      'To try: the options include a SECURITY DEFINER function, callable by authenticated users, that returns ONLY a boolean for a course: its published lessons contain a before voice task (no list, no lesson ids, no content). True: To try shows nothing for that course until the learner\'s before take exists. False: it lists phrases from lessons readable under the learner\'s own session only. The card says whether the boolean itself leaks anything (a draft or unlisted course id, archived lessons); if it does, the fallback is: show a course\'s list only if its before task is readable and taken, or if every published lesson is readable and none has one. Cost per page load is printed.',
      '/my\'s AI feedback list (PROG-007, 0191) is laid out as an option for the owner: keep it, or drop it once the notebook\'s recording rows link to each lesson\'s full feedback and leave /my with the notebook link (the owner\'s lean, to be argued with). What each loses is written down, including hidden analyses, the 12-row limit and the mode off.',
      'The account export shape, the notebook text file\'s format, and the privacy delta text that OPS-043 publishes.',
      'Output: the decision file, the owner\'s picks, and the schema PROG-012 builds. No code and no migration in this card.',
    ],
    notes: 'Read docs/decisions/0235 first: it holds the settled inputs and the owner\'s rulings of 2026-11-24. This card does not re-open them.',
  },
  {
    key: 'OPS-043',
    title: 'Privacy policy: the notebook\'s retention and the teacher\'s view',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3400,
    dependsOn: ['PROG-011'],
    goal:
      'The policy must be true before copying starts in production: text copied from AI feedback outlives the recording, a linked teacher reads part of it, and own notes are a new category. Publishing this unblocks PROG-012\'s hosted apply (0235, assumed decision H).',
    acceptance: [
      'The notebook is its own category: what is copied from AI feedback (phrases with the learner\'s words, the fix, the summary with its next step or goal, the date, course and lesson), own notes, why, who sees it, how long it is kept (until the learner deletes it or the account; entries copied from a take are removed when the learner replaces it or the author hides its feedback, and only the retention purge leaves them behind; after the purge only the learner can remove them), export and erasure.',
      'Every passage the notebook changes is updated, found again by grep and not by these line numbers (they are of 1.12): 124, 254 (the scope sentence gains the notebook, and says own notes are never shown to a teacher), 285, 361-362, 389-392, 414-416 and section 13. The retention row still says the transcript and the full feedback go with the recording, and no longer says that quotes of a first recording always go with the later feedback, because a copied summary can contain one.',
      'The text matches what PROG-011 decided and the link statement PROG-020 ships (lib/teacherLinks.ts says a change to one is a change to both): the two EN/RU bullets are drafted here and quoted in the evidence. The wording is also true in the interval before PROG-020 ships, when no teacher sees the notebook yet.',
      'Version and date bump per 0083. Notice under 0095: none, because production has only test accounts (owner, 2026-11-24). The evidence says so, and asks the owner again if real accounts may exist by the time this ships.',
      'The full rendered diff is shown to the owner before commit (the ANON-019 precedent). Stop there.',
    ],
    notes: 'The in-app banner of 0095 does not exist (0184) and is not built here. Publishing this unblocks PROG-012\'s hosted apply.',
  },
  {
    key: 'PROG-012',
    title: 'Migration: notebook tables, copy on completion, hide and replace rules, backfill, export and deletion',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3410,
    dependsOn: ['PROG-011', 'OPS-043'],
    goal:
      'The notebook\'s storage, its one copy path and every read and delete rule, under the full protocol. It depends on OPS-043 so that the hosted apply cannot run before the policy is published.',
    acceptance: [
      'Print rule first: the latest migration and the latest delete_my_account body, printed. Tables as PROG-011 decided; RLS on; the learner reads their own rows. No client role can insert a copied kind; own notes are written, edited and deleted only through RPCs that use auth.uid(), and the RPC that deletes a copied entry is built here. A positive control beside every denial.',
      'Copy: on a seeded take, finishing its analysis creates the entries; running the finish path again leaves the counts unchanged (both counts printed). Parity: for seeded first, final, interim and no-slot results, the SQL copy equals what parseStoredAnalysis reads from the same rows; the no-slot result has neither goal nor next step (0156 Decision 10) and is still copied.',
      'Forced failure: with a malformed stored result the analysis still reaches done, the recovery PROG-011 chose is shown copying a missing entry afterwards, and an entry the learner deleted does not come back through it.',
      'Purge, replace and hide are three separate runs with counts before and after. voice_mark_removed on a seeded take: the analysis row is gone and its notebook rows remain. Replacing a take removes exactly its entries, including a capped cohort send that gets no analysis (0185). Hiding a seeded analysis removes exactly its entries. Control for each: an untouched take keeps everything.',
      'Teacher matrix, each cell printed: a lesson of a course the teacher edits; a whole-course assignment; a single assigned lesson (another lesson of that course refused); the assignment deleted; the link ended; an editor of the course who is not linked; a teacher linked to someone else; another learner; anon. Own notes are returned to no teacher.',
      'The account export contains the notebook (the format version bumps) and delete_my_account deletes the notebook rows by an explicit DELETE, re-emitted from its latest body: the profiles row survives, so CASCADE never fires. Full protocol on a seeded account.',
      'The backfill runs once inside the migration, only if the table did not exist when the transaction started, before any deletion UI exists; no tombstones. Local: done, non-hidden analyses before equals copied summaries after (both printed, neither zero). Re-apply test: delete an entry, re-apply the file, it stays deleted.',
      'Every earlier verify script for a function this migration re-emits or a table it touches is re-run and prints PASS; supabase/verify/NNN prints its PASS line.',
      'Hosted through the hosted-apply gate, only after OPS-043 is live. The same two backfill counts are printed on hosted; if they are 0 and 0 that is reported as nothing to copy, not as evidence. The hosted apply comes before the push of the export change, because one failed read fails the whole export (0225 Decision 14).',
    ],
    notes: 'The decision file says voice_analysis_finish is the only writer of status done. Not destructive: the backfill only inserts.',
  },
  {
    key: 'PROG-013',
    title: 'lib/notebook: the pure model behind the page',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3420,
    dependsOn: ['PROG-011'],
    goal:
      'Everything the page shows that can be decided without a database, as tested pure modules under lib/notebook, so the page only draws.',
    acceptance: [
      'Tabs (Phrases, Fixes, To try) and the course filter over a learner\'s entries, with counts per tab. Own notes and said phrases share Phrases and are told apart by kind; close comes from exact: false.',
      'To try: listen-for phrases of started courses minus phrases said in that course (trimmed, case-insensitive; typographic and straight apostrophes compare equal). Tests for both branches of PROG-011\'s boolean: a before task and no take (nothing shown), a before task and a take (list shown), no before task (list from readable lessons only), and an unreadable before lesson.',
      'The record is four numbers: lessons completed (from the learner\'s completion rows, not limited to published lessons), recordings sent (tasks recorded, not sends), phrases said out loud, notes saved. No courses finished, no days with English.',
      'A recording\'s kept-until date (self-paced from submitted_at, cohort from the run\'s ends_at, 094) and the audio-deleted-notes-kept state. The summary card\'s model for a first take (goal), a final or interim (next step) and a take with neither goal nor next step (0156 Decision 10).',
      'Empty states: each tab, the whole notebook, and a course filter that leaves a tab empty.',
      'npm test passes; one module per file; no Supabase or React import.',
    ],
    notes: 'If PROG-011 rejects the boolean, the To try tests follow the fallback it records.',
  },
  {
    key: 'PROG-014',
    title: '/my/notebook: the compact page and its empty state',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3430,
    dependsOn: ['PROG-012', 'PROG-013'],
    goal:
      'The page: Notebook / Блокнот at /my/notebook, signed-in only, guarded exactly like /my, in the owner\'s compact layout (one list under three tabs, course chips, the four numbers in one row under the summary card, recordings folded into one row).',
    acceptance: [
      'A Server Component under app/(english)/my/notebook/, following the saved EN/RU choice with no toggle of its own. proxy.ts gates everything under /my/; shown by a signed-out request going to /login?next=/my/notebook. MY_PAGE in lib/alliengll/surfaceLang.ts does not match /my/notebook today, so it is added with a test (html lang and footer follow the saved choice).',
      'Layout as 0235, not grouped by course. Tab and course filter are URL search params (?tab=&course=), both allow-listed, so they cost no client JS; recordings fold with a native details. The download icon in the top bar is PROG-019\'s and is absent until then.',
      'Summary card: the newest copied summary with its next step or goal, the state with neither, and the existing line that AI feedback can be wrong and is not a grade. Existing copies show with VOICE_ANALYSIS_MODE off (shown by a run with it off).',
      'Empty state: an invitation to study and one button, Choose a course, to /#catalogue. No starter-lesson logic.',
      'No SignedAudio on this page (0120 Decision 3 stands). A recording row links to its lesson (Listen in the lesson) where the lesson is readable, and shows kept-until, or audio deleted, notes kept.',
      'To try reads lists only under the learner\'s session, never the service role: a seeded unreadable lesson\'s phrases do not appear, and a readable one\'s do (positive control).',
      'A ROUTES entry for /my/notebook in scripts/budget.ts at 180 KB (the /my limit), signed in as a fixture seeded with entries in every tab; /my printed before and after.',
      'Composes from surfaceClasses.ts and existing tokens, no new colour, no Recharts; a docs/ui-decisions.md entry. 360px in every state (empty, each tab, a filter with an empty tab, recordings open, RU), scrollWidth/innerWidth printed with --expect.',
    ],
    notes: 'If the page does not fit 180 KB, stop and ask: no card raises a budget (owner, 2026-11-24).',
  },
  {
    key: 'PROG-016',
    title: 'Own notes on the notebook page: add, edit, delete',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3440,
    dependsOn: ['PROG-012', 'PROG-014'],
    goal:
      'The notebook page gets its write side, and the delete control the privacy policy promises for every entry. A note is private to the learner.',
    acceptance: [
      'Add a phrase with an optional note; edit and delete own notes; delete a copied entry (copied text is never editable), with a confirmation that names what goes. Every write goes through a PROG-012 RPC; PROG-011\'s limits are enforced there and shown in the form.',
      'Tested: empty phrase, over-length phrase and note, a Cyrillic note, a duplicate phrase (allowed or merged, as PROG-011 says), an entry that is not the caller\'s (refused; the caller\'s own is the control).',
      'Deleting a said phrase can put it back in To try; tested, so it is intended. A deleted entry stays deleted after PROG-011\'s copy recovery runs.',
      '360px for the form, its errors and the confirmation, EN and RU; the /my/notebook budget before and after; a docs/ui-decisions.md entry.',
    ],
    notes: 'Saving from inside a lesson is PROG-017\'s, not this card\'s.',
  },
  {
    key: 'PROG-015',
    title: 'Ways in: /my, the lesson\'s AI feedback, course complete',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3450,
    dependsOn: ['PROG-014'],
    goal:
      'A learner meets the notebook where they already are. /my\'s AI feedback list changes only as the owner\'s pick in PROG-011 says.',
    acceptance: [
      '/my links to the notebook at the top, under its header and not inside Up next (capped at three ranked rows, 0211). The AI feedback list is kept or removed exactly as picked in PROG-011; a removal has its own docs/ui-decisions.md entry.',
      'The lesson\'s link sits in VoiceAnalysisPanel\'s done branch (AnalysisResult is also drawn by Studio and /runs). It is measured on a signed-in voice lesson with a finished analysis, before and after: no route in scripts/budget.ts loads that chunk, so the free lesson\'s figure alone proves nothing. The free lesson is printed too.',
      'The course-complete card (CourseAwareCompletion, a lazy chunk) links to the notebook for a signed-in learner only; an anonymous finisher sees the card as it is today (both shown).',
      'The resend note (lib/alliengll/voiceCopy.ts, resendNote) also says that replacing a recording removes its notebook entries.',
      '360px for each changed state, EN and RU where the surface follows the saved choice; budgets for /my and the free lesson before and after; a docs/ui-decisions.md entry.',
    ],
    notes: 'No budget is raised here: a figure over a limit is a stop.',
  },
  {
    key: 'PROG-019',
    title: 'Downloads: a recording, and the notebook as a file',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3460,
    dependsOn: ['PROG-012', 'PROG-014'],
    goal:
      'The learner can keep their recordings and their notebook. Download is the notebook\'s only audio control.',
    acceptance: [
      'A recording downloads through a route handler that checks user_id = the caller BEFORE signing a URL with a readable download filename. Denials, each beside the owner succeeding: an editor of that course (who can sign the same object today), a linked teacher, another learner, anon. A purged take answers 410.',
      'The container format (webm, ogg or m4a, from content_type) is always stated beside the download button. docs/decisions/0097 left every phone, Safari and in-app cell not tested, so no device claim is made.',
      'The notebook downloads as one text file built on the server from the learner\'s own rows, in the format PROG-011 set, UTF-8 with Cyrillic intact. The formatter is a pure lib/ module under vitest, with a Cyrillic case and an entry of every kind.',
      'The download icon in the notebook\'s top bar; 360px for the changed states, EN and RU; the /my/notebook budget before and after; a docs/ui-decisions.md entry.',
    ],
    notes: 'No new dependency and no AI call.',
  },
  {
    key: 'PROG-020',
    title: 'Studio: a linked student\'s notebook',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3470,
    dependsOn: ['PROG-012', 'PROG-013', 'OPS-043'],
    goal:
      'A teacher linked to a learner reads that learner\'s notebook entries from the lessons they can already read, while the link holds, read-only, on /studio/learners/[userId].',
    acceptance: [
      'Reads through the path PROG-011 chose, over _teacher_readable_lessons, per lesson. PROG-012\'s teacher matrix is repeated in the UI with a positive control beside every denial: an author who is not linked sees nothing; a single assigned lesson shows that lesson\'s entries only; ending the link hides everything; own notes are never shown.',
      'The link statement (lib/teacherLinks.ts) gains an EN/RU bullet for notebook entries from lessons the teacher can read, and an EN/RU bullet for the written answers sent for those lessons, which privacy-policy.md section 5 already lists. A test asserts both in both languages. The cannot line stays true because own notes are excluded, and the published policy text matches (quoted in the evidence).',
      'The /my copy about teachers (teachersLead, leaveConfirm) is checked against the final statement and is still true; anything that is not is reported, not silently reworded.',
      'The Studio Guide article for the learner page is updated in the same commit (0206 Decision 11; lib/studioGuide/articles.test.ts passes). A docs/ui-decisions.md entry. 360px, document and main, with entries and without; the join and invite pages re-measured with the longer statement, EN and RU, and their budgets printed.',
    ],
    notes: 'Deploy after OPS-043 is live and PROG-012 is applied to hosted.',
  },
  {
    key: 'PROG-021',
    title: '/my teacher copy names written answers and the notebook',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3475,
    dependsOn: ['PROG-020'],
    goal:
      'Everything that tells a learner what a linked teacher sees names all of it. PROG-020 found teachersLead, leaveConfirm (app/(english)/my/myCopy.ts) and the link statement leave line (lib/teacherLinks.ts) still true but naming only answers and scores, while the statement and privacy-policy.md section 5 also list written answers and notebook entries (docs/decisions/0244).',
    acceptance: [
      'teachersLead, leaveConfirm and linkStatement.leave name answers, scores, written answers and notebook entries, in EN and RU; own notes stay named as never shown where the copy says what the teacher sees.',
      'A test asserts that each of the three, in both languages, names every kind of data the statement sees bullets list, so a future bullet without matching copy fails.',
      'The wording matches privacy-policy.md section 5 (quoted in the evidence); if it cannot without changing the policy, stop and report rather than edit the policy.',
      '360px on /my with a linked teacher (the Leave confirm open) and on /join, EN and RU; a docs/ui-decisions.md entry.',
    ],
    notes: 'Copy only. No migration and no new dependency.',
  },
  {
    key: 'PROG-017',
    title: 'Saving a phrase from inside a lesson (spike)',
    milestone: 'M4',
    epic: 'PROG',
    type: 'decision',
    rank: 3480,
    dependsOn: ['PROG-011'],
    goal:
      'How a learner saves a phrase with an optional note while reading any lesson, text-only courses included; the source course and lesson are recorded automatically. The options are tried on a throwaway branch and measured; the owner picks, and the build card follows from the pick. Nothing from the branch is merged.',
    acceptance: [
      'Options tried, each with its clashes with drag items and text inputs in the player named: a notebook button in the lesson\'s chrome that opens a sheet, filled from the current text selection when there is one; an action that appears over selected text; a save affordance on specific blocks (theory phrases, the fix in the AI feedback, an explanation), and whether it needs authoring; any other option found.',
      'Every option is measured loading on tap: what it adds to the free lesson\'s first load, printed, and what it adds on the tap. The free lesson printed 259.9 KB of 260 on the local stack (0235). No option raises a budget.',
      'Browser matrix (iOS Safari, Android Chrome, the Instagram and Telegram in-app browsers), run by the owner on real phones, with the branch made reachable by the owner (a push, or their own network): the session never pushes. A cell not run reads not tested, and the recommendation rests on no such cell.',
      'Signed-out learners: keeping a phrase until sign-in (PROG-018: a local store, a migration for the cross-browser case, an uploader) compared with hiding save for signed-out visitors, with the cost of each and what the learner loses.',
      'Output: options, evidence and a recommendation; the owner picks. The commit recording the pick adds the build card to backlog.mjs and puts it in PROG-018\'s dependsOn; if saving is hidden for signed-out visitors, PROG-018 is dropped.',
    ],
    notes: 'Ranked second to last on purpose: the first pickable card being a decision card returns `work on next` to chat.',
  },
  {
    key: 'OPS-045',
    title: 'Phone engines in Playwright: WebKit (iPhone) and Chromium (Pixel) at 360px against the local stack',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 3484,
    dependsOn: [],
    goal:
      'The owner has no iOS or Android test devices (docs/decisions/0246). Phone behaviour is checked in Playwright’s WebKit, the engine of iOS Safari and of every iOS in-app browser, and in Chromium, the engine of Android Chrome and of Android in-app browsers. Both run at 360px with touch, against a production build on the seeded local stack. ' +
      'A pass is evidence about the engines, not about a phone: real-device cells stay “not tested”.',
    acceptance: [
      'playwright.config.ts has two projects: webkit-iphone (devices["iPhone 13"]) and chromium-pixel (devices["Pixel 7"]). Each sets the viewport width to 360 and keeps the descriptor’s touch, mobile and user-agent settings, printed from the resolved config. Specs live in e2e/. vitest runs no file under e2e/ (printed), and npm run check type-checks and lints e2e/.',
      'npm run e2e builds and serves against the local stack with the same env and build stamp budget:local uses: shared code, extracted if it is inline in scripts/budget.ts, not copied. It can also run against an already-running server with --url. With the stack down, it stops and says how to start and seed it (0245 Decision 1).',
      'Signed-in specs use one storage state per fixture (prog002-learner, prog007-learner), made through the login form. A missing fixture fails fast with the form’s own message (0245 Decision 3).',
      'A smoke spec passes in both projects: the free lesson signed out and /my/notebook signed in, each with scrollWidth/innerWidth printed. Positive control, run once and then removed: a scratch element 400px wide makes the spec fail in both projects, with the width printed.',
      'Browsers are installed with npx playwright install (webkit, chromium) and never committed; docs/setup.md says how. A @playwright/test version change is allowed (owner, 2026-11-26): print package.json and package-lock.json before and after. CLAUDE.md’s “Exact commands” gains npm run e2e. A decision file.',
    ],
    notes:
      'Not CI: it runs on the owner’s machine, like budget:local. viewport360 and budget stay as they are; moving them onto this config would be a later card, if wanted. ' +
      'Not emulated: the on-screen keyboard, the toolbars and safe areas of Instagram’s and Telegram’s own browsers, and anything a real phone’s hardware changes.',
  },
  {
    key: 'PROG-022',
    title: 'Add a phrase from inside a lesson: the notebook button in the lesson strip (signed in)',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3488,
    dependsOn: ['PROG-017', 'OPS-045'],
    goal:
      'A signed-in learner adds a phrase, with an optional note, from any lesson (text-only lessons included) without leaving it. The note keeps its course and lesson (notebook_add_note, 112) and appears in the notebook under that course. ' +
      'Signed-out visitors see nothing new, and the anonymous free lesson grows only by the 29 B 0246 measured (docs/decisions/0246: the owner picked option A).',
    acceptance: [
      'The button: NotebookPen, a 44px target labelled “Add a phrase”, at the right end of LessonProgressStrip. It shows for signed-in learners only, through the mechanism 0246 measured (the signed-in lazy lesson client (LinkedLesson widened)). For a signed-in learner the strip also renders on a lesson with no exercises: the back link and the button, with no bar and no count. For a signed-out visitor the strip is exactly as it is today. Both lesson clients get the button through LessonFrame; the admin preview and the demo get none. A docs/ui-decisions.md entry.',
      'The dialog: the Radix Dialog from app/components/ui/dialog, in a chunk fetched on the first tap (the AskTeacher precedent, 0153). It is pinned to the top of the screen so an on-screen keyboard cannot cover it. It has Phrase (required), Note (optional), a read-only “From: <course> · <lesson>” line and Save. Limits, trim and counting come from lib/notebook/noteForm.ts, reused rather than copied; the server re-checks and the RPC decides. NoteForm is reused if it can take this action without a fork; if it can’t, the decision file says why. Strings are English (lesson chrome, 0080 D5), in a module that only the dialog’s chunk imports. Fields keep the 16px text the ui inputs use on phones.',
      'Saving: a Server Action calls notebook_add_note(phrase, note, lessonId) under the learner’s session, with no redirect and no reload. The lesson’s answers, drag positions and typed inline inputs stay as they were. On success the dialog closes and a role="status" line says the phrase was added, with a link to the notebook filtered to this course (lib/notebook/href.ts). Each refusal has its own message: an empty phrase, an over-length phrase or note, the 1,000-note cap (PT429, 0241 Decision 2), not_readable, and an expired session (with a sign-in link that returns to this lesson).',
      'Privacy unchanged: a note added from a lesson is an own row, which linked_student_notebook never returns (112:652). Point to the existing check that shows this for an own note in a lesson the teacher can read. If there is none, add that cell to supabase/verify/112_notebook.sql and print its PASS on the local stack.',
      'e2e tests (OPS-045) in both projects, at 360 with touch, signed in: add a phrase from the free lesson and from a lesson with no exercises, then find each note in /my/notebook under its course. If the seed has no lesson without exercises, add one to scripts/seed-local-fixtures.ts and print the change. Also test: the empty-phrase refusal; closing with the X and with Escape, with focus returning to the button; in applied-practice, a drag that completes after the dialog has been opened and closed; and a typed inline input that keeps its text across a save. Signed out, the free lesson has no button, with the signed-in run as the control. The evidence lists iOS Safari, Android Chrome, Instagram and Telegram as not tested. For the applied-practice drag, the evidence says which dnd-kit sensor each project actually drove (mouse, touch, keyboard). navigator.maxTouchPoints reads 0 in WebKit (0246). A path the harness can’t drive, such as the TouchSensor’s 200 ms hold in WebKit if that’s the case, is written as not tested, never as passed.',
      'Budgets: npm run budget:local before and after. The anonymous free lesson is printed in bytes and grows by no more than 29 B over its before figure (0246: 266,181 → 266,210 of 266,240 B). Any change to LessonFrame or LessonProgressStrip beyond 0246’s shape is measured in bytes, and anything over is a stop. Every other route is printed. The signed-in free lesson and the bytes fetched on the first tap are printed before and after, with 0246’s scratch measurement. No budget is raised: a figure over a limit is a stop.',
      'Measured at 360 in every new state (the strip with the button, a lesson without exercises, the dialog open, each refusal, the “added” status) with scrollWidth/innerWidth printed, and once at 1280. npm run check && npm test. A decision file.',
    ],
    notes:
      'Not built here, but possible later as more ways into the same dialog (0246): save chips under author-marked phrases (a new inline mark and a marking pass over the courses), and a pick mode (tap the first word and the last). Pre-filling from a text selection was left out because it cannot be shown to work without the phones. ' +
      'Signed-out saving was dropped with PROG-018 (0246).',
  },
  {
    key: 'PROG-023',
    title: 'Save a phrase by selecting it in a lesson: a Save bar under the strip (signed in)',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3490,
    dependsOn: ['PROG-022'],
    goal:
      'A signed-in learner selects a phrase anywhere in a lesson’s text and saves it to the notebook with one tap, without typing. The phrase keeps its course and lesson (notebook_add_note, 112) and appears in the notebook under that course. ' +
      'The strip button and its typed form stay as they are (docs/decisions/0253). Signed-out visitors see nothing new, and the anonymous free lesson’s first load does not change.',
    acceptance: [
      'The phrase: a pure lib/notebook/selectionPhrase.ts under vitest turns the selected text into the phrase to save, or says why not (empty, too long). It collapses whitespace and line breaks; extends a word cut at either end to the whole word, from the characters just outside the selection in its first and last text nodes; trims edge whitespace, quotes, brackets, dashes and bullets and a trailing full stop, comma, semicolon or colon, and keeps ? ! and …; counts and limits through lib/notebook/noteForm (reused, not copied: 200). Tested: a cut word at each end, a phrase in typographic quotes, a leading dash with a trailing full stop, a question that keeps its ?, don’t and well-known kept whole, a phrase across a line break, 200 and 201 characters, a selection with no letter, a Russian phrase and a mixed one.',
      'The watcher: one listener on the document’s selectionchange, mounted only for signed-in learners (next to NotebookStripButton, in SignedInLessonPageClient’s tree), at most one update per animation frame. A selection counts only when both its ends are inside the lesson (band and player) and neither is inside an input, textarea, select, contenteditable, a dnd-kit draggable or sortable ([aria-roledescription]), a dialog, the strip or the bar. Scoping the lesson costs the anonymous path 0 B (for example a display:contents wrapper in both branches of SignedInLessonPageClient): LessonFrame and LessonProgressStrip do not change. The phrase is taken when the selection changes and kept, so a save never depends on the highlight surviving the tap.',
      'The bar: directly under the lesson strip, full width, sticking with it, its content aligned to LESSON_READING_FRAME_CLASS, rendered from the strip’s action slot with LessonProgressStrip unchanged (if positioning against the strip’s sticky root does not work, the decision file says why and what changed, in bytes). States: hidden (no counting selection); ready, a 44px button reading Save “<phrase>”, the preview truncated to one line; too long, a line asking for up to 200 characters, with no button; saving, disabled; saved, “Saved to your notebook” (role="status") with Add a note, Undo, a link to the notebook on this course (lib/notebook/href.ts) and a close button; removed, after Undo; refused, one message per refusal (note_cap, not_readable, unauthenticated with a sign-in link back to this lesson, failed), worded as lessonNoteCopy’s. A collapsed selection hides ready and too long; saved, removed and refused stay until the close button, a new counting selection, or 8 s with neither focus nor pointer inside the bar. A docs/ui-decisions.md entry.',
      'Saving: one tap saves at once through a new lesson Server Action that calls notebook_add_note(phrase, null, lessonId) under the learner’s session and returns the new id; no redirect and no refresh, so the lesson’s answers, drag positions and typed inline inputs stay as they were. Undo calls notebook_delete_entry(id) (not_found counts as done). Add a note opens the existing lesson dialog in an edit mode (NoteForm with id and initial, with its own title and success line) whose action calls notebook_edit_note without refresh(). A phrase saved in this page view shows as saved if it is selected again, until it is undone, so a second tap never adds a second row. Each action answers unauthenticated itself, as addLessonNote does.',
      'Privacy unchanged: a saved selection is an own row, which linked_student_notebook never returns (112:652). Point to the check 0248 relied on; add none unless it is missing.',
      'e2e (OPS-045) in both projects, at 360 with touch, signed in, with the selection made from code by an e2e helper (a Range over given text, then addRange); the evidence says the long-press itself is not emulated. If WebKit does not fire selectionchange for a selection made this way, STOP and report. Tested: select a phrase in a theory block, tap Save, find it in /my/notebook under the course; a Russian phrase; a cut word saved whole, the preview showing it; 201 characters shows the too-long line; a selection inside a text input and inside a drag item shows no bar, with a theory selection in the same test as the control; collapsing the selection hides the ready bar while a saved bar stays; two taps make one row (count printed); Undo removes it; Add a note saves a note the notebook shows; a typed inline input keeps its text across a save; in chromium-pixel a touch drag still completes after the bar has shown and hidden (webkit-iphone: the KeyboardSensor, as in 0248). Signed out, no bar, with the signed-in run as the control. The evidence lists iOS Safari, Android Chrome, Instagram and Telegram as not tested.',
      'Budgets: npm run budget:local before and after; the anonymous free lesson’s bytes are unchanged (before and after printed in B) and every other route is printed. The signed-in free lesson before and after with 0248’s scratch measurement, and the bytes fetched by the first tap on Add a note. No budget is raised: a figure over a limit is a stop.',
      'Measured at 360 in every new state (ready, too long, saving, saved, removed, each refusal, the dialog in edit mode) with scrollWidth/innerWidth printed, and once at 1280. npm run check && npm test. A decision file.',
    ],
    notes:
      'Not built here: a chip next to the selection (0253’s alternative, if feedback asks for it), pre-filling the strip button’s dialog from a selection, and saving before sign-up. ' +
      'Copy is English (lesson chrome, 0080 D5), new, pending owner/partner review. The bar’s strings ship on the signed-in first load in a small module of their own; the edit mode’s strings stay in the dialog’s lazy chunk.',
  },
  {
    key: 'PROG-024',
    title: 'Save chip under the selection, replacing the bar under the strip; selection colour on the English surface',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3495,
    dependsOn: ['PROG-023'],
    goal:
      'The Save control appears under the learner’s selection, as browser extensions do, instead of in a bar under the lesson strip, which the owner saw lag on a phone with a selection near the top of the screen (owner, 2026-11-28, docs/decisions/0255). The old bar is removed, not fixed. ' +
      'Selected text on the English surface is drawn in the app’s light violet instead of the browser’s default blue. Everything else PROG-023 built (the phrase rule, the watcher, saving, Undo, Add a note, the single dialog owner) stays as it is.',
    acceptance: [
      'The old mechanism removed: nothing is drawn from the strip’s action slot but NotebookStripButton’s button, and LessonStrip.notebook.test.tsx asserts the button is the strip row’s last child again (PROG-022’s shape). LessonProgressStrip and LessonFrame do not change.',
      'The chip: placed under the end of the selection in page coordinates (rendered outside the lesson tree, positioned from the selection’s last client rect plus the scroll offset), so it moves with the text when the page scrolls, with no scroll listener. Recomputed on a selection change and on resize. A gap below the selection leaves room for the phone’s selection handle; the decision file gives the figure and says it is not checked against a real handle. Kept at least 16px inside the viewport at 360px; flipped above the selection when below would end past the bottom of the viewport. After a tap clears the highlight it stays where the selection was. It is still excluded from counting selections. States, refusals, the 8 s timer, the one dialog owner, focus return and the saved-phrase rule are PROG-023’s, unchanged.',
      'Selection colour: a ::selection rule scoped to the English surface (surface-alina), background --brand-subtle and text --brand-text, both existing tokens with .dark values; no new token or hex literal. The highlight’s height is not changed (it is the line box). Computed values printed in both engines, light and dark, with a screenshot of a selected line in each. iOS Safari, which may keep the system tint, is listed as not tested. Studio and Colloquiz keep the browser default.',
      'e2e (OPS-045) in both projects at 360 with touch, selection made from code (the long-press is not emulated): every PROG-023 case still passes against the chip; the chip’s top is within the stated gap under the selection’s bottom; inside the viewport for a selection at the left edge, at the right edge and on the last line above the viewport bottom (flipped above, measured); still attached to the same text after a scroll (offset unchanged, printed); signed out, no chip but the violet selection (the colour is CSS, for everyone), with the signed-in run as the control for the chip.',
      'Budgets: npm run budget:local before and after; the anonymous free lesson’s bytes unchanged (before and after in B, a change traced as in 0254) and every other route printed; the signed-in free lesson with 0254’s probe. No budget is raised: a figure over a limit is a stop.',
      'Measured at 360 in every chip state (ready, too long, saving, saved, removed, each refusal, flipped above) with scrollWidth/innerWidth printed, and once at 1280. A docs/ui-decisions.md entry superseding PROG-023’s Save bar entry. npm run check && npm test. A decision file.',
    ],
    notes:
      'Not fixed: the lag of the bar under the strip; it is removed (owner, 2026-11-28). Not built here: pre-filling the strip dialog from a selection, saving before sign-up. ' +
      'Hypothesis, unverified: the phones draw their own selection menu above the selection, which is why the chip goes below.',
  },

  // Found in PROG-011 (docs/decisions/0236, "Found on the way"), filed by the owner 2026-11-25.
  {
    key: 'OPS-044',
    title: 'Account export pages past the PostgREST row limit',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3500,
    dependsOn: [],
    goal:
      'app/api/account/export/route.ts reads each table with one select and no paging, and PostgREST stops at max_rows (1,000 in supabase/config.toml), so an account with more rows than that in one table may get a file that is cut without saying so. Hypothesis, not reproduced (docs/decisions/0236): the first step is to reproduce it.',
    acceptance: [
      'The hosted row limit is read (read-only) and printed beside the local one; every read in the export route, tables and RPCs that return rows, is listed with whether the limit can cut it.',
      'Reproduced on the local stack before the change: an account with more than 1,000 lesson_attempts exports fewer rows than count(*) prints (both figures). If it does not reproduce, the evidence says why and the card stops there.',
      'After the change the same account exports exactly count(*) rows, with no duplicate id, for every read that can be cut; an account under the limit exports the same rows as before (control). Paging has a stable order with a unique tiebreak, so rows sharing a timestamp are neither lost nor repeated (tested).',
      'A failed page fails the whole export, as a failed read does today (0225 Decision 14); no partial file is returned.',
      'The paging helper is a pure lib/ module under vitest: 0 rows, one page, exactly the limit, limit + 1, and a failing second page.',
    ],
    notes: 'RLS and the user_id filters are unchanged. PROG-012 reads the notebook as one JSONB value for the same reason (0236).',
  },
  {
    key: 'TCH-019',
    title: 'One teacher check for the linked-student readers',
    milestone: 'M5',
    epic: 'TCH',
    type: 'task',
    rank: 3510,
    dependsOn: [],
    goal:
      'The readers over _teacher_readable_lessons (080: linked_student_attempts, linked_student_lesson_scores, linked_student_assigned_lessons; 109:195: written answers) ask for an active link but not _is_teacher, while messages and ask-the-teacher (079, 081, 083) ask for both. A person who has lost every course and seat, with a link still active and an old assignment, can still call them (docs/decisions/0236).',
    acceptance: [
      'The gap is shown first on the local stack: a linked user with an assignment and no admin role, course or seat reads the student\'s answers for the assigned lesson (count printed, not zero).',
      'After the change the same user reads nothing from any of those readers, printed per reader. Controls, each reading the same rows as before: an editor, a teacher with an active seat, and a teacher with a lapsed seat (a lapsed seat still reads, 0155).',
      'The check is made in one place, or the evidence says why it cannot be. Every caller of _teacher_readable_lessons at that time, the notebook reader of PROG-012 included if it exists, is listed with the effect on it.',
      'What a student sees when their teacher stops being a teacher is checked, not assumed: their written answer still has a route or falls back to practice as 0225 says, and /my\'s teacher list is reported as it is.',
      'Print rule, full protocol, every earlier verify script for a re-emitted function re-run and PASS; hosted through the gate.',
    ],
    notes: 'PROG-012\'s own reader requires _is_teacher whichever card lands first (0236).',
  },
  {
    key: 'SHELL-039',
    title: 'Tabs across the personal area (Overview, Notebook, Messages, Settings); Sign out moves to Settings; Studio on /my',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 3520,
    dependsOn: [],
    goal:
      'Owner, 2026-11-27: the account circle will become a one-tap link to /my (SHELL-040), and its menu will go. Before it can, everything the menu holds needs another home, and the /my pages need to read as one place. ' +
      'This card adds one row of tabs to the /my pages, moves "Signed in as" and Sign out to the top of /my/settings, and gives editors a Studio row on /my. ' +
      'AccountMenu is not touched here, so for one card its items exist twice. That is expected.',
    acceptance: [
      'Tabs: one new Server Component, app/(english)/my/MyTabs.tsx, with zero client JS: a <nav> named "My learning" / "Кабинет" holding plain links, Overview (/my), Notebook (/my/notebook), Messages (/my/messages) and Settings (/my/settings). EN: Overview, Notebook, Messages, Settings. RU: Обзор, Блокнот, Сообщения, Настройки. The current page’s link has aria-current="page" and the active look. Strings live in a new copy module imported only by Server Components (accountCopy’s rule, 0079 "Budget"). It is rendered under BandTopBar, above the eyebrow, on /my, /my/notebook, /my/settings, /my/messages and /my/messages/[teacherId] (Messages current there).',
      'Look: composed from classes already in app/, tokens only, and the hex-literal guard passes. On /my/notebook the area row must read as a different level from the notebook’s own underline tabs and course chips (NotebookSections.tsx Tabs and Chips): the plan names the classes it reuses and why the three rows can’t be confused. A screenshot of /my/notebook at 360 and 1280 is looked at and described in the evidence.',
      'Messages tab: shown when the learner has at least one row in message_threads(\'student\') (a conversation or a linked teacher, the same set /my/messages lists), or unreadMessages > 0, and always on the Messages pages themselves. /my and /my/messages reuse the read they already make. /my/notebook and /my/settings add one failSoft read, and a failure hides the tab. With unread replies the tab reads "Messages (2)" / "Сообщения (2)" from getSignedInAccount’s unreadMessages. A learner with no teacher sees three tabs, and a linked learner four: both shown.',
      'Back links: the back link to /my is removed from /my/notebook, /my/settings and /my/messages, because Overview replaces it. /my keeps "All courses" and /my/messages/[teacherId] keeps its link to /my/messages. The notebook’s download icon stays. Strings that are no longer used are deleted, not left behind.',
      'Settings: a first section on /my/settings, above Appearance: "Signed in as <who>" with the menu’s own fallback (email, else @username, else "You are signed in"), and a Sign out button, the same plain form POST to /auth/sign-out with next="/". Strings in settingsCopy, EN and RU. The data section stays last and set apart (0181).',
      'Studio: an editor (getSignedInAccount’s isEditor) gets a Studio row card on /my right after the notebook card, in the same row-card classes with the PenTool icon, as a plain <a href="/studio"> (another root layout, 0109). A learner sees nothing new. Both are shown.',
      'Tests: a MyTabs test (current link, Messages hidden and shown, the unread count, both languages) and a test that /my/settings renders the sign-out form with next=/. Measured with npm run viewport360 at 360 for every /my page, EN and RU, as a learner with no teacher, a linked learner with an unread reply, and an editor. scrollWidth/innerWidth printed. The tab row fits at 360 in RU with four tabs and no horizontal scroll; if it does not, stop and report the widths. npm run budget:local before and after, every route printed, /my and /my/notebook named. npm run check && npm test. A decision file (next free number) and a docs/ui-decisions.md entry.',
    ],
    notes:
      'Defaults set in chat, open to change at the plan checkpoint: Studio as a row on /my rather than a tab (a tab that leaves the area for another root layout would read oddly, and a fifth tab may not fit at 360 in RU), and a conditional Messages tab (most hobby learners have no teacher). ' +
      'The landing "Welcome back" card (option D) was not chosen; do not build it.',
  },
  {
    key: 'SHELL-040',
    title: 'The account circle becomes the "My learning" / "Кабинет" pill: one tap to /my, no menu',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 3521,
    dependsOn: ['SHELL-039'],
    goal:
      'Owner, 2026-11-27 (option B in chat): the only way into /my was the account circle, then "My courses", two taps behind an unlabelled control. ' +
      'The circle becomes a pill, the initial plus a visible label (EN "My learning", RU "Кабинет"), that links straight to /my. The <details> card is deleted; SHELL-039 gave each of its items a new home.',
    acceptance: [
      'The pill: AccountMenu becomes a plain <a href="/my"> and is renamed (for example AccountPill.tsx); tsc finds every caller. It shows the initial circle (accountInitial; the person icon with no email or username) and the label, has a tap target of at least 44px and the focus ring, and uses tokens only. It stays a Server Component with zero client JS. The unread dot stays. Accessible name: the label, plus "Unread messages: N" when N > 0. title keeps "Signed in as <who>". On /my itself it carries aria-current="page". The <details>, its full-viewport ::before layer and the card are deleted, and accountCopy keeps only what the pill uses.',
      'Everywhere: every file `grep -rl AccountMenu app` prints (15 at 5b40815, comments included) renders or names the pill instead: the landing in both languages (the per-language pattern, 0086), the course page, the lesson page (English, 0080), the five /my pages, runs/[runId], join and invite. rg AccountMenu over app/ and lib/ then finds nothing.',
      '360px: no bar overflows. The label stays visible on the landing and on every /my page, EN and RU. Where a bar does not fit (expected, not yet measured: the course page with toggle and back link, and the lesson band with "Back to course"), BandTopBar decides in one place what yields: first the back link shrinks to its arrow (crowded’s existing behaviour, extended to the pill), and only if that is still not enough, the pill’s label below sm. The evidence lists, per page and language, what yielded, with scrollWidth/innerWidth.',
      'Copy, EN and RU, each string printed before and after: "My courses" / «Мои курсы» as the name of the place becomes the new label in lib/teacherLinks.ts (leave), join/joinCopy.ts (body and the "Go to My courses" CTA) and the Studio Guide (lib/studioGuide/articles.ts:189, so its test stays green). /my’s metaTitle and h1 become the label. The RU eyebrow «Личный кабинет» would then sit above «Кабинет»: the plan proposes keeping or changing it, and the owner decides at the checkpoint. A repo-wide rg for "My courses" and «Мои курсы» in app/ and lib/ is printed after, and every remaining hit is explained.',
      'Join and invite: "Not you? Sign out from the menu at the top…" (inviteCopy EN, joinCopy EN and RU, plus inviteCopy RU if it has one) is no longer true. The line keeps its sentence and gets an inline Sign out button: the same POST to /auth/sign-out with next set to the same join or invite path, so the learner comes back to it signed out and sees its sign-in CTA. A test covers the form’s next.',
      'Tests: AccountMenu.test.tsx is rewritten for the pill (href, label per language, the dot, the accessible name, aria-current on /my) and no menu assertion remains. A new Playwright spec in e2e/ runs on both phone engines (npm run e2e): signed in on a course page, one tap on the pill opens /my; the tabs reach Notebook and Settings; Sign out on Settings lands on / signed out, with "Log in" visible.',
      'Measured: npm run viewport360 on every page that renders the pill, in each language the page has, light, as a learner and as an editor, with and without an unread reply. scrollWidth/innerWidth printed. A dark-theme screenshot of the pill on the landing and the course page is looked at. npm run budget:local before and after, every route: the signed-out routes print unchanged. npm run check && npm test. A decision file (next free number) that supersedes the menu parts of 0086, 0109 Decision 4, 0120, 0151 and 0181 Decision 7, and a docs/ui-decisions.md entry.',
    ],
    notes:
      'Research the owner saw in chat: NN/g found hidden navigation cuts discoverability almost in half (nngroup.com/articles/hamburger-menus) and advises visible, labelled utilities in the top right (nngroup.com/articles/utility-navigation); Udemy and LinkedIn Learning put "My learning" in the always-visible top bar. ' +
      'Sign out moves from one tap away (menu) to two (pill, Settings tab, then the button); the owner accepted that on 2026-11-27.',
  },

  // ---------------------------------------------------------------- ONB ---
  // The onboarding quiz behind the landing's "Start for free" (docs/decisions/0257,
  // spec docs/onboarding-quiz.md), and the pricing decision its draft raises.
  {
    key: 'ONB-001',
    title: 'Onboarding quiz: the route table and its resolver (pure lib/, no UI)',
    milestone: 'M4',
    epic: 'ONB',
    type: 'task',
    rank: 3530,
    dependsOn: [],
    goal:
      'Owner, 2026-11-28 (docs/decisions/0257): the landing’s "Start for free" opens a short quiz that suggests one or two routes and the course to start with. Spec: docs/onboarding-quiz.md, from the partner’s draft. ' +
      'This card is the data and the logic only, as pure lib/onboarding/ modules under vitest; ONB-002 builds the pages on them. Nothing renders and nothing reads the database here.',
    acceptance: [
      'Data: lib/onboarding/routes.ts holds the spec as typed data: the goals in list order, the Q2 level map, the packages (key, level, courses in order as { slug, title }), the goal × level table (package; Q3 branch or default start; next step; also fits; the songs note) and the six branches, each answer’s start slug (3D with one column per level). No copy: answers are referred to by index, and the strings live with the pages (ONB-002). A table-driven test, transcribed from docs/onboarding-quiz.md, covers every goal × level cell and every branch answer → start slug, 3D at both levels.',
      'Slugs: every slug matches LESSON_SLUG_RE and is unique within its package. A slug with a file in authored/courses/ is that file’s name. Every other slug equals slugifyLessonTitle(title) (lib/lessonSlug.ts), so a course created in Studio under the spec’s title gets the slug the table expects. Tested. The test prints the slugs with no file (16 at 84a3753; re-derive).',
      'Flow: a pure function gives the next step for a partial set of answers (Q1, Q2, the Q3 of a named goal, or done) and the total question count for the progress line, as the spec’s Flow says: goals in Q1 list order, not tap order; a goal whose package is already in the result asks nothing; the total is 3 until the level is known. Tested: one goal with a Q3 and one without; two goals with two Q3s (4 questions); talk + natural at B1 and talk + work at A2, each asking one Q3; natural + talk at A2 asking 3A (list order); fun at B1 with another goal.',
      'Resolve: a pure function turns complete answers into the result. Per route: the package, the goal it came from, the start slug, the display order (start first, then package order), and the Q3 answer to quote or else the goal. Also: the work + A2 next step whenever work is among the goals at A2, even when p1 came from another goal; for fun, the songs showcase, the p4 also-fits line (dropped when p4 is already a route) and the songs note. Tested on all 12 single-goal cells and every item of the spec’s Special cases.',
      'URL: a pure codec turns answers into search params and back. Parsing is strict. Each of these resumes at the furthest valid step and never builds a result from partly valid input: an unknown goal; more than two goals or a repeated one; a level out of range; an answer for a goal not chosen, or for a branch the level does not ask; an index out of range; a missing answer the flow needs. A changed level drops the Q3 answers that no longer apply. Round-trip tested on every complete path (enumerate them and print the count), and on malformed input: encoded, empty, very long, duplicated keys.',
      'Playable: a pure function takes the resolved routes, a map slug → { live, title, level, firstOpenLessonSlug | null }, and the first catalogue course with an open lesson (or null). It returns, per course, a link (live) or Coming soon, plus each route’s start link: the first playable course in display order; else the "nothing playable" note and the first playable course of p1; else the catalogue course; else none. The songs note’s rule (no live A2 song course) is decided here too. Tested with the live state of 2026-11-28 (no-way and whats-the-word playable, tricky-pairs live with no lesson, songs-enjoy-the-silence playable, every other slug absent) for every single-goal cell, the output printed as a table.',
      'npm run check && npm test. No route, component or migration. An addition to docs/decisions/0257 only if the code had to decide something the spec leaves open.',
    ],
    notes:
      'Why pure: every rule of the quiz is a table lookup that a test can enumerate, which leaves the pages thin. ' +
      'Out of scope: the pages, copy and budgets (ONB-002); prices (PAY-002).',
  },
  {
    key: 'ONB-002',
    title: '"Start for free" opens the onboarding quiz at /start: the questions and the route result, EN and RU',
    milestone: 'M4',
    epic: 'ONB',
    type: 'task',
    rank: 3540,
    dependsOn: ['ONB-001'],
    goal:
      'Owner, 2026-11-28 (0257): both "Start for free" buttons on the landing open a quiz of two to four questions that ends on one or two routes, each with a course to start and a free lesson one tap away. ' +
      'Today both buttons scroll to the catalogue, like "All courses". page.tsx sends them to the oldest published course’s first open lesson; that course, Tricky Pairs, has no lessons yet, so heroHref falls back to #catalogue. ' +
      'Spec: docs/onboarding-quiz.md. No prices in this card (PAY-002).',
    acceptance: [
      'Route: the quiz lives at /start under app/(english)/. The plan confirms that the path is free and that proxy.ts lets it through signed in and out, citing the line. It follows the saved landing language (SURFACE_LANG_COOKIE, as /my does) with no toggle of its own. The strings, EN and RU exactly as in docs/onboarding-quiz.md, live in a copy module beside the route; any Client Component receives only the chosen language’s strings. A top bar in the /my pattern links back to /, with the AccountPill for a signed-in learner.',
      'Steps: Q1 (checkboxes, then Next), Q2 and each Q3, each with Back, the step label, the progress line from ONB-001 and the spec’s error lines. Default, open at the plan checkpoint: plain GET forms rendered by Server Components with zero client JS, so Back, a reload and an in-app browser that drops the tab all keep the answers, because they are in the URL. Single-choice answers advance on tap (her prototype selects, then Next), and the max-two check runs on the server with the picks kept. If the plan prefers a Client Component, it prints what it costs in bytes. Every step URL from ONB-001’s codec renders that step, and a malformed one renders the step to resume from. Nothing is written to the database, cookies or storage.',
      'Result: its own URL, which shows the same result after a reload or in another browser. One card per route: the route name and level tag; the "said" line; the courses in display order with the start badge on the start course, live courses linking to their course page and the rest marked Coming soon with no link; a Start for free button to the start lesson (ONB-001’s playable rule, with the note when the route has nothing playable); the next-step line; the songs showcase (live song courses linking to their pages) and its also-fits line. Below the cards: Start over (/start) and See all courses (/#catalogue). No price, no buy button, no sign-in ask. The live state is read on the server. The plan names the reads and prints the query count for a two-route result (8 courses). One read of the courses by slug is preferred over getPublicCourse per course, with course_lesson_states called only for the start candidates.',
      'Landing: the hero and closing "Start for free" link to /start. "All courses", the header Courses link, the course cards and every course and lesson URL are unchanged. page.tsx stops reading the featured course for heroHref; the reads it no longer needs go, and so does the prop if nothing else uses it. Its SHELL-010 comment is rewritten to say where the button goes and why (0257). closingTitle changes as the spec says, EN and RU, before and after printed.',
      'Look: composed from classes already in app/, tokens only; the hex-literal guard passes. Option rows are at least 44px, the focus ring is visible, and the picked state is not shown by colour alone. A docs/ui-decisions.md entry. Screenshots of Q1, a Q3 and a two-route result, at 360 and 1280 and in EN and RU, are looked at and described in the evidence. A styled pass, if wanted, is a VIS card.',
      'Tests: each step renders the right question and error lines for its URL. The result is tested for a playable route, a route with nothing playable (note and fallback), two routes, fun + B1 and work + A2. e2e (OPS-045) runs on both phone engines, anonymous: landing Start for free → Q1 → Q2 → Q3 → result → Start for free plays lesson 1; Back from the lesson shows the result again; three goals give the error with the picks kept; talk + work at A2 asks three questions; with the RU cookie the copy is Russian. The plan names which route-table slugs the local seed publishes and, if the states above need more, seeds them in scripts/seed-local-fixtures.ts.',
      'Measured: npm run viewport360 at 360 for every step, every error, and the result with one route, two routes, a route with nothing playable and the songs card, in EN and RU, with scrollWidth/innerWidth printed. npm run budget:local before and after: / and its phone row print unchanged or lower. /start and one result URL are added to scripts/budget.ts ROUTES with guardForbiddenSignatures, a desktop row and a phone row, each with a budget the plan proposes that is no higher than /’s own row (202 and 194 KB). Figures printed. npm run check && npm test. A decision file only if the work decides something 0257 does not.',
    ],
    notes:
      'Defaults set in chat (0257) and open at the plan checkpoint: GET forms rather than a Client Component; answers that advance on tap; Q1 list order for "first goal"; the work + A2 next step even when the package came from another goal. ' +
      'The landing-to-lesson path goes from 1 tap (as designed in 0070) to 5–8. The owner accepted that on 2026-11-28; the catalogue path is unchanged. ' +
      'Not here: prices and buying (PAY-002), recording quiz results (a proposed funnel-event card), Telegram reminders.',
  },
  {
    key: 'PAY-002',
    title: 'Decision: pricing for routes. What the quiz result sells, at what price, and how a learner pays',
    milestone: 'M4',
    epic: 'PAY',
    type: 'decision',
    rank: 3550,
    dependsOn: [],
    goal:
      'The partner’s quiz draft (2026-11-28; docs/onboarding-quiz.md, "Not in v1") sells the ROUTE: a bundle of three or four courses presented as the answer to the learner’s goal. A single course can still be bought alone, and lesson 1 of each course is free. ' +
      'Her ideas: the result shows the bundle price next to the price of its courses bought one by one; two routes get a cheaper combo; after a free lesson 1, a screen offers finishing this course (its price) or the whole route (highlighted). A learner who buys neither is offered sign-in to keep the recording and its analysis, the free lesson 1 of the next course in the route, one or two Telegram-bot reminders (one in the New Year sale), and an upgrade to the bundle at any time with credit for a course already bought. ' +
      'None of it can ship today: the schema has no price, the app takes no payment (Patreon outside the app, handoff "Payments"), and handoff lists "per-course, bundle or subscription" as open. Owner, 2026-11-28: no prices in the first quiz (ONB-002); this card decides what comes next.',
    acceptance: [
      'What is sold: per course only; per course plus route bundles; plus a two-route combo; a subscription. For each: the entitlement rows a purchase writes (a bundle means one course_entitlements row per course, 041), whether a buyer gets a course added to the route later, and what a refund revokes (handoff: a refund or chargeback revokes access).',
      'Where a price lives (a column or table, the route config, or the payment provider), and how the result and course pages show it without a provider call on the request path.',
      'How a learner pays now. Option one: an external page per route or course (Patreon, Tribute or another) plus a manual grant, with what the partner does per sale and what exists today to grant several courses at once (a grant RPC, or invite links like run_enrolments’). Option two: in-app checkout (the parked PAY drafts). The Russia-resident gap is stated for each.',
      'Upgrade with credit: whether each payment route can do it, and if payment happens outside the app, how the partner works out the credit and applies it.',
      'Currency and how prices are written ($ in the draft; € in the 2026-11-08 proposals’ ladder, one course €12–19).',
      'Reminders: what Telegram sign-in (0139) already allows a bot to do, and what sending one would need (consent, the bot, a card of its own).',
      'Output: the options with evidence and a recommendation, plus the follow-up cards each option implies, titled: prices and Buy route on the result; the combo; the after-lesson-1 screen; the next-course nudge; reminders; upgrade credit. The owner and the partner decide. No code.',
    ],
    notes: 'A decision card: it returns to chat (CLAUDE.md) and can be worked in a chat session instead.',
  },

  // ---------------------------------------------------------------- MIG ---
  // M6, separation from Colloquiz (docs/decisions/0226), reshaped by 0333
  // (owner, 2026-12-18): no move to a new organisation, repo, Supabase or
  // Vercel project. Two tracks on the existing stack: the domain switch
  // (MIG-002, MIG-014, MIG-021..024, MIG-026) and the quiz removal (MIG-003..
  // MIG-012, behind MIG-004, which the owner parks in Hold). MIG-013, 015..020
  // and 025 served only the move: dropped, kept here as the record. Conventions for every card here are in 0226 ("Conventions"): counts
  // are printed, a comparison over zero objects is a FAIL, hosted writes go
  // through the hosted-apply gate, English-route cards print npm run budget
  // before and after, secrets are never printed. An owner's gate is a card's
  // first acceptance line, because the board cannot block on it.
  {
    key: 'MIG-001',
    title: 'Ops inventory: everything that lives outside the repo',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4000,
    dependsOn: [],
    goal:
      'A clone of the repo plus a copy of the database does not carry the settings that make production work ' +
      '(docs/decisions/0226 facts 10 and 13). They are written down by name, so the new home can be checked against ' +
      'them (MIG-019).',
    acceptance: [
      'A new docs/ops/inventory.md lists every setting a clone of the repo plus a copy of the database would not carry. Supabase: auth providers (including custom:telegram and its client id, which keeps a Telegram user\'s identity, 0098), URL configuration, SMTP, email templates, rate limits, password and sign-up settings, bucket settings (public flag, size limit, MIME list), extensions, cron.job rows, the realtime publication, API settings, plan and region. Vercel: environment variable NAMES per environment, region, crons, Analytics and Speed Insights, domains, plan. BotFather, Google Cloud, Resend, Porkbun DNS, AssemblyAI, Anthropic, the Discord feedback webhook (Discord sign-in is gone, 0221), the GitHub project board.',
      'Each line states how it was read: a printed read-only probe (db query --linked, the Management API, vercel env ls), or "owner read from the dashboard on <date>" (checklist step Z4). No secret value appears: a Management API response that carries secrets (provider secrets, the SMTP password) is filtered to named non-secret keys before it is printed, never printed raw.',
      'Every email template in use is committed under supabase/templates/ with its config.toml entry, so the local stack uses it, and is shown to match hosted: printed where an API reads it, owner-attested with a date where none does.',
      'Environment names are reconciled against rg -o "process\\.env\\.[A-Z0-9_]+" app lib scripts proxy.ts next.config.ts | sort -u, printed; each name is marked production / local-only / quiz-only.',
    ],
    notes: 'Docs and template files only. This file is the input to MIG-019.',
  },
  {
    key: 'MIG-002',
    title: 'Product name, origin and contact address come from one module; a guard freezes new literals',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4010,
    dependsOn: [],
    goal:
      'Stage 2 changes the name, the domain and the contact address, which today are literals in several places ' +
      '(docs/decisions/0226 fact 17). One module carries them and a guard stops new literals, so the later change is ' +
      'configuration (MIG-014).',
    acceptance: [
      'lib/site.ts keeps SITE_NAME ("Colloquiz") with its value and its readers (the Colloquiz pages, the root metadata) until Stage 1 removes them, and gains a separate export for the English product\'s name, valued "Alina Cher" today (still a working name, 0226 settled input 6). That export replaces the literals in lib/alliengll/copy.ts, app/(english)/landingCopy.ts and app/api/calendar/[file]/route.ts, and feeds the ICS PRODID (lib/calendar/ics.ts:123). The origin and the contact address are exported from the same module and read from there by English, Studio and shared code (routes, Telegram texts, calendar, OG images).',
      'lib/site.ts stays dependency-free, since client code on / may import it (the copy.ts lesson, 0079): its imports printed, and npm run budget on / printed before and after.',
      'scripts/check-brand-literals.mjs, run by npm run check, fails when a file under app/(english), app/(studio), app/components or lib gains a literal Colloquiz or colloquiz.app. It works like check-hex-literals.mjs: a recorded per-file baseline that may only shrink. Quiz-only files and Studio\'s "Colloquiz admin" link are baselined, not migrated.',
      'Allow-list, each entry with a comment saying why: the ICS UID suffix @colloquiz.app (lib/calendar/ics.ts:77, assumed decision C), the legal Markdown files, test fixtures. PRODID is not on it.',
      'Printed: the literal count before and after for the English and Studio trees; the guard failing on a deliberately added literal (positive control), then passing once it is removed.',
      'No visible change, shown on both surfaces: the rendered <title> of / and of one /app page, before and after, printed; npm run viewport360 on / and one lesson.',
    ],
    notes:
      'PRODID names the program that wrote the file; its text changes from Colloquiz to the English name, which nobody ' +
      'sees, and event identity is the UID, which stays (0226 fact 17).',
  },
  {
    key: 'MIG-003',
    title: 'A backup that has been restored once',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4020,
    dependsOn: [],
    goal:
      'The project is on the Free plan with no managed backups, and storage objects are in no database backup on any ' +
      'plan (docs/decisions/0226 facts 11 and 18). Destructive Stage 1 work needs a backup that has been restored at ' +
      'least once.',
    acceptance: [
      'scripts/backup/ holds a documented, re-runnable procedure: a full dump of the hosted database (roles, schema, data, following Supabase\'s current documentation, re-read at write time) and a download of every object in every bucket. Read-only against hosted.',
      'Restored into the local stack, which wipes its fixtures (stated before the run). Printed, per table for every table in public, auth.users and auth.identities: rows in the dump (counted from the dump itself, one snapshot) vs rows restored. Any difference is a FAIL; so is a table list of length zero. A count queried live on hosted is not the reference: writes between the dump and the query (funnel_events, lesson_opens) would give a false FAIL or invite a tolerance.',
      'Printed, per bucket: object count and total bytes in the listing taken before the download vs downloaded. Objects added during the download are reported separately, not compared.',
      'Printed: elapsed time per step, and the size of the backup.',
      'docs/ops/backup.md states where a backup may live, that it is encrypted, and when it must be destroyed (it holds personal data; assumed decision F). The owner chooses the location (checklist step Z5). The restored local copy is destroyed after the check, and the evidence says so.',
    ],
    notes: 'Reused by MIG-010, MIG-011 and MIG-016.',
  },
  {
    key: 'MIG-004',
    title: 'Go for the quiz removal, and the fresh audit',
    milestone: 'M6',
    epic: 'MIG',
    type: 'decision',
    rank: 4030,
    dependsOn: [],
    goal:
      'The owner decides when the quiz product is removed (0333: archived sooner or later). This card records the go ' +
      'and re-audits the repo and hosted as they stand that day. No quiz-removal card starts on the strength of ' +
      'docs/decisions/0226 alone. The domain switch does not wait for this card.',
    acceptance: [
      'Owner\'s gate: the owner\'s go, with its date. Until then the card stays in Hold.',
      'Every route, route handler, lib module, component, script, skill, npm dependency, env name, doc and content file classified quiz / English / shared, with counts from printed output. app/api/admin/courses/** and the /app/admin/courses -> /studio 308 are English (0109 Decision 3).',
      'Every table, view, function, trigger, policy, cron job, bucket and profiles column classified the same way, from a read-only hosted probe; for each shared function, which quiz objects its latest body touches (delete_my_account, the export, handle_new_user at least; print rule).',
      'Features in the Colloquiz area used by English learners or authors, named one by one and each marked dies / moves: tutoring, assignments, groups, notifications, feedback, admin pages, and the profile fields name, city and picture (0181 Decision 2 keeps them off the English surface). If the profile fields move, this card proposes the card that moves them.',
      'Each of 0226\'s facts that bear on the quiz removal, and 0333: still true, or what changed.',
      'Output: a decision file, the list of differences from 0226 and 0333, and an amended card list for MIG-005 to MIG-012 for the owner to approve.',
    ],
    notes: 'The owner parks this card in Hold by hand; next-card.mjs never picks a Hold card.',
  },
  {
    key: 'MIG-005',
    title: 'Which accounts are quiz-only, how they are erased, and how the closure is announced (owner settles)',
    milestone: 'M6',
    epic: 'MIG',
    type: 'decision',
    rank: 4040,
    dependsOn: ['MIG-004'],
    goal:
      'Accounts with no English activity are notified, then erased at closure (docs/decisions/0226 settled input 5). ' +
      'What counts as English activity, how an account is erased and in which order relative to the schema drop, and ' +
      'the notice are the owner\'s to decide.',
    acceptance: [
      '"English activity" defined as a list of tables and conditions (lesson attempts, entitlements and enrolments, teacher links, seats, course editing, voice and writing submissions, messages, whatever MIG-004 found). One SQL query returns the quiz-only accounts.',
      'The query run on the local stack against seeded accounts of each kind (quiz-only, English-only, mixed, admin, one active after the notice) prints the expected class for each (positive control). Run read-only on hosted, it prints the quiz-only count, the kept count and count(auth.users), with quiz-only + kept = total. A quiz-only count printed alone is not evidence.',
      'Edge cases, each with a stated answer: admins, the bench account, test accounts, unconfirmed sign-ups, accounts created during the notice period, an account that is quiz-only on the day of the notice but opens a lesson before closing day (kept: the list is re-run on closing day).',
      'Erasure options with evidence, for the owner to choose. (A) One erasure body that takes a user id: delete_my_account becomes a call of it for auth.uid(), and the closure gets an owner-only entry point (one body, two entry points). (B) The reverse order: drop the quiz schema first (MIG-011), then hard-delete accounts that have no row left in any remaining table, so the database itself checks "quiz-only" and owns_groups goes with the groups table; says what happens to shared rows a quiz-only user wrote (feedback, notifications). Ruled out: minting sessions with the JWT secret. If B is chosen, the dependencies of MIG-010 and MIG-011 are reversed in backlog.mjs.',
      'Scale: the profile count printed that day (21 on 2026-11-12), and tooling proposed in proportion. The account-deletion protocol is not reduced.',
      'The notice: wording in English and Russian, the channels (in-app, email sent by the owner by hand, Telegram for linked users), the period (at least 14 days, Terms §10), and the export a quiz user gets.',
      'Output: a decision file, the query, and the legal text delta for MIG-007.',
    ],
  },
  {
    key: 'MIG-006',
    title: 'Sign-in and legal pages leave the Colloquiz route group',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4050,
    dependsOn: ['MIG-004'],
    goal:
      'Sign-in, sign-up, password reset and the legal pages live in app/(colloquiz) (docs/decisions/0226 fact 14) and ' +
      'must outlive Colloquiz. They move with their URLs unchanged.',
    acceptance: [
      'Sign-in, sign-up, password reset and the legal pages live outside app/(colloquiz), with their URLs unchanged. Post-sign-in destinations and proxy.ts no longer send anyone to /app.',
      'Printed: the route table from next build before and after (moved routes identical); rg "\\(colloquiz\\)" over app/(english), app/(studio), app/components and lib, its non-zero count before the move beside no match after; npm run budget before and after.',
      'Sign-in by email, Google and Telegram demonstrated on the local stack, plus the return-to-lesson path (ANON-016\'s protocol rows re-run).',
      'Every moved page measured at 360px (npm run viewport360), and a docs/ui-decisions.md entry if anything visible changes.',
    ],
    notes:
      'Narrowed in 0226: the profile fields (name, city, picture) are not this card. If MIG-004 rules that they move, ' +
      'MIG-004 proposes that card; this one does not grow.',
  },
  {
    key: 'MIG-007',
    title: 'Closure notice in the app, and the legal revision that announces it',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4060,
    dependsOn: ['MIG-005'],
    goal:
      'Quiz users are told the closing date at least 14 days ahead (Terms §10), in the app, with a way to take their ' +
      'data, and the legal text says what MIG-005 decided.',
    acceptance: [
      'A notice on the Colloquiz pages with the closing date and a link to the data export, in the wording MIG-005 decided. Measured at 360px.',
      'Terms and Privacy revised as MIG-005 decided, version bumped (0083, 0095 Decision 4), current_terms_version() re-emitted in a migration through the hosted-apply gate; scripts/check-terms-version.mjs passes.',
      'The legal diff is shown to the owner at the plan checkpoint, before it is committed (the ANON-019 precedent).',
      'The notice period starts when the notice is live, not at the push: a printed request to a production Colloquiz page showing the notice text and date, with its timestamp.',
    ],
    notes: 'The email is the owner\'s step (checklist C5).',
  },
  {
    key: 'MIG-008',
    title: 'Quiz routes and route handlers removed; /app redirects',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4070,
    dependsOn: ['MIG-006', 'MIG-007'],
    goal: 'Once the notice period is over, the quiz product\'s pages and route handlers are deleted and /app redirects.',
    acceptance: [
      'Owner\'s gate: the owner\'s word that MIG-007\'s notice period is over. The card stops here until it is given.',
      'Every quiz page and quiz route handler MIG-004 listed as "dies" is deleted. /app/** redirects to the page MIG-004 chose. app/api/admin/courses/** and the /app/admin/courses -> /studio 308 survive (0109 Decision 3), shown in the route table.',
      'Account deletion still works for a learner who owns a Colloquiz group with other members: until MIG-011 drops groups, delete_my_account can answer owns_groups, and the English settings page links that refusal to /app/groups/<id> (0181). Shown working on the local stack, or MIG-004 has ordered the group drop first.',
      'Printed: the git diff --stat summary line; the next build route table before and after; npm run check && npm test; npm run budget before and after (no English route grows); a request to three old /app URLs showing the redirect.',
      'No English or Studio test is deleted: the list of deleted test files is printed and each is quiz-only by MIG-004\'s classification.',
    ],
  },
  {
    key: 'MIG-009',
    title: 'Quiz-only modules, scripts, skills, content and dependencies removed',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4080,
    dependsOn: ['MIG-008'],
    goal: 'Nothing quiz-only is left in the repo, and the question bank, which is the owner\'s content, is kept outside it.',
    acceptance: [
      'FIRST: the question bank exported to a file outside the repo\'s tracked tree (approved questions with subject, subtopic, difficulty, options, answer, explanation); the exported count printed against a hosted read-only count, both non-zero. It is the owner\'s content and holds no personal data (checklist C10).',
      'Quiz-only lib/ modules, scripts, .claude skills, data/, authored/ question files and docs deleted or rewritten. Each npm dependency removed is shown to have zero imports by an rg printed after the code removal, beside the same rg printed before it with a non-zero count.',
      'docs/architecture.md, README.md, docs/setup.md, CLAUDE.md and docs/handoff.md describe one product. Deltas to handoff.md and CLAUDE.md are shown to the owner before commit.',
      'Printed: npm run check && npm test; next build; the env names now unused (checklist C13).',
    ],
  },
  {
    key: 'MIG-010',
    title: 'Quiz-only accounts erased',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4090,
    dependsOn: ['MIG-003', 'MIG-005', 'MIG-008'],
    goal: 'Accounts with no English activity are erased at closure, by the method and in the order MIG-005 decided.',
    acceptance: [
      'Owner\'s gate: the owner\'s word on the list MIG-005\'s query prints that day. Nothing is erased before it.',
      'The erasure goes through the path MIG-005 decided (one erasure body with two entry points, or the hard delete after MIG-011). No session is minted with the JWT secret.',
      'Full protocol on the local stack with seeded accounts: quiz-only, English-only, mixed, admin, one that became active after the notice. Only the quiz-only one is gone; every other row count is unchanged (printed before and after); its avatar object is gone from the bucket (listed before and after).',
      'On hosted: a fresh backup first (MIG-003); MIG-005\'s query re-run that day; the list shown to the owner; then counts of profiles, of auth.users and of avatar objects before and after, printed.',
    ],
    notes:
      'Destructive. Never under --no-approval. The order relative to MIG-011 may reverse if MIG-005 chooses the hard ' +
      'delete after the schema drop; dependsOn changes only then.',
  },
  {
    key: 'MIG-011',
    title: 'Migrations: quiz tables, functions, policies, columns and cron jobs dropped',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4100,
    dependsOn: ['MIG-003', 'MIG-009', 'MIG-010'],
    goal: 'The database holds no quiz object, and every English and shared object is untouched.',
    acceptance: [
      'Owner\'s gate: the owner\'s word, per destructive file, before each hosted apply (hosted-apply gate item 4).',
      'One migration per coherent group, each with a verify script. Functions that touched quiz objects are re-emitted from their latest bodies (print rule), not from memory. Column GRANTs on profiles are re-stated for the columns that remain (CLAUDE.md, standing rules).',
      'Local: db reset from zero passes; every earlier verify script for a re-emitted function or a remaining table prints PASS; account export and deletion get the full protocol again.',
      'Printed before and after, local and hosted: the list of tables, functions, policies, triggers, cron.job rows and publication tables. After: no object MIG-004 classified quiz remains, and every object classified English or shared is still there (count equality, non-zero).',
      'Hosted apply after a fresh backup (MIG-003), one file at a time.',
    ],
    notes: 'Destructive. May come before MIG-010 if MIG-005 chooses the hard delete after the schema drop.',
  },
  {
    key: 'MIG-012',
    title: 'Stage 1 exit',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4110,
    dependsOn: ['MIG-011'],
    goal:
      'The site runs English-only, and the legal text describes only that.',
    acceptance: [
      'Owner\'s gate: 14 days have passed since MIG-011 reached hosted, and the owner states that nothing was rolled back (checklist C14). The card closes only then.',
      'Printed: the route table, the hosted object inventory, npm run budget, bucket object counts (orphaned avatars swept with counts before and after, or the bucket handled as MIG-004 ruled for profile pictures), env names in use.',
      'Privacy Policy and Subprocessors no longer describe quiz data or the quiz-drafting row; version bump per 0083; whether notice is needed under 0095 is written in the evidence. The legal diff is shown to the owner before commit.',
    ],
  },
  {
    key: 'MIG-013',
    title: 'Stage 2 design (owner settles)',
    milestone: 'M6',
    epic: 'MIG',
    type: 'decision',
    rank: 4120,
    dependsOn: ['MIG-012'],
    goal:
      'How the English-only app moves to NEW-ORG and NEW-DOMAIN. The options may be drafted earlier; the decision ' +
      'waits for Stage 1\'s exit.',
    acceptance: [
      'The repo: transfer and rename (assumed decision E) or a new repo with the history pushed; what each does to issue numbers, to Closes #n references, to project board #2 (user-owned today) and to scripts/board/config.mjs.',
      'The database path: Supabase\'s documented dump and restore, re-read that day; how migration history is carried; what a dump does not carry (triggers on auth.users, storage policies, cron.job, the publication, extensions, grants); what the storage copy method does to storage.objects.owner.',
      'The Google OAuth client: keep it, or a new one under NEW-ORG, with the test that proves an existing Google user lands on the same account.',
      'Anonymous learners: accept the loss with a sign-in nudge during the notice period, or a hand-over page on the old domain; the cost of each.',
      'Calendar feeds subscribed on colloquiz.app: whether the calendar clients learners use follow the redirect (unverified; tested in MIG-020), and what is done if one does not.',
      'The freeze: assumed decision G confirmed or changed, and the mechanism picked for MIG-015 (default_transaction_read_only on the API roles is a candidate, unverified). Assumed decisions A, B, C, D and F confirmed or changed.',
      'Where rehearsals run, given the free-project limit (checklist Z7).',
      'Restated, not options: fact 9 (the same bot moves; the provider stays custom:telegram with the same client id); the old project\'s JWT secret is not carried, and since session cookies belong to a domain, everyone signs in again on NEW-DOMAIN whatever the secret is, recorded with Supabase\'s "Migrating auth users between projects" page as the source, re-read that day.',
      'Output: a decision file; final name, domain and operator recorded if the owner has them by then.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): Nothing moves to a new organisation, repo or project, so there is no Stage 2 to design. The points that still apply (Google client, anonymous learners, calendar feeds, sign-in once more) are carried by MIG-021.',
  },
  {
    key: 'MIG-014',
    title: 'One build runs on either domain and Supabase address by configuration alone',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4130,
    dependsOn: ['MIG-002'],
    goal:
      'The same commit serves colloquiz.app or NEW-DOMAIN under NEW-NAME, and the project\'s supabase.co address or a ' +
      'custom Supabase domain, chosen by configuration, with nothing else changed (0333).',
    acceptance: [
      'Name, origin, contact address, OG images, Telegram message links, email templates and the package name are driven by configuration or by one constant (lib/site.ts; NEXT_PUBLIC_SITE_URL, unset on Vercel today, docs/ops/inventory.md).',
      'next.config.ts allows images, img-src, media-src and connect-src for the host in NEXT_PUBLIC_SUPABASE_URL AND for the project\'s own supabase.co host, so saved lesson images and avatars that carry the supabase.co address keep loading when the client uses a custom Supabase domain (MIG-026). Shown with a build whose NEXT_PUBLIC_SUPABASE_URL is a second host: an existing lesson image still loads.',
      'Printed: two builds of the same commit with the old values compare equal after normalising the build id and hashed asset names (the control); then a build with the old values whose rendered /, a lesson page and a Telegram message fixture equal, under the same normalisation, those from before the change.',
      'Printed: a build with NEW-NAME and NEW-DOMAIN values, in whose output rg -i "colloquiz" over the English routes finds only the allow-listed UID constant, beside the non-zero count over the old-value build.',
      'npm run budget unchanged.',
    ],
  },
  {
    key: 'MIG-015',
    title: 'Maintenance switch and write freeze',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4140,
    dependsOn: ['MIG-013'],
    goal:
      'Moving day is a short announced freeze (assumed decision A). During it the whole site shows the maintenance ' +
      'page, anonymous lessons included (assumed decision G, confirmed or changed by MIG-013), and nothing writes.',
    acceptance: [
      'One switch puts the site into maintenance, by the mechanism MIG-013 picked: a short page in English and Russian on every route (anonymous lessons included, unless MIG-013 changed G), every write path refused, every cron route a no-op.',
      'The freeze proven at the database, under the full protocol (the switch touches every write path): with the switch on, a write sent straight to PostgREST with a real session token is refused, and so is a storage upload; printed next to the same two requests succeeding with the switch off (positive control).',
      'A lesson tab already open when the freeze starts has its writes refused and shows a readable message; shown on the local stack.',
      'What happens to a sign-up that slips through the owner\'s dashboard step (checklist D4) is stated.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): No data moves, so moving day needs no write freeze: the domain switch keeps one database and serves both domains during the change.',
  },
  {
    key: 'MIG-016',
    title: 'Move tooling: copy the database, the accounts and the files; rewrite stored addresses',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4150,
    dependsOn: ['MIG-003', 'MIG-013'],
    goal:
      'Re-runnable tooling that copies the source project into a target unchanged, except for stored addresses that ' +
      'name the source host, which are rewritten in the target.',
    acceptance: [
      'scripts/migrate/, each step re-runnable and resumable: (1) dump from the source; (2) reset the target, then restore; (3) re-create what a dump does not carry (MIG-013\'s list), from the migrations, idempotently; (4) copy every object of every bucket with its path, content type and cache settings unchanged, with a delta mode for a second pass; (5) rewrite stored addresses that contain the source project host (and the old domain where MIG-004 found any), idempotently; (6) carry the migration history so the CLI sees the target as up to date.',
      'The target has no default: it is passed explicitly on every run, and the reset refuses when it is absent or equals the source ref. Both refusals printed. The source is only ever read.',
      'Step 5 covers at least lesson_versions.document, courses.cover_image_url and profiles.avatar_url (measured 2026-11-12: the project host in 37 of 74, 2 of 8 and 1 of 21 rows), plus every column MIG-004 adds. It runs in the TARGET only; no source row is ever updated. Every version of a lesson is rewritten alike.',
      'Stated with evidence: whether any stored key, hash or version comparison is derived from a lesson document (the import keys of 0023, PLAY-021\'s carry-over, publish_lesson), and shown that the rewrite leaves each one valid.',
      'After the rewrite, lib/lessonImages still resolves a stored address to its object path on the new host: a vitest case with a second, non-source host, so deferred deletion (0037) and lesson duplication keep working.',
      'Demonstrated local to local first, never with .env.local: its own env file, with no TELEGRAM_BOT_TOKEN, ANTHROPIC_API_KEY or ASSEMBLYAI_API_KEY and pointing only at the local stack, its NAMES printed. Printed: a second run of every step changing nothing. No key is printed.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): No data moves: the same Supabase project stays, so nothing is copied and no stored address is rewritten. Saved image addresses keep the project host; MIG-014 keeps that host allowed.',
  },
  {
    key: 'MIG-017',
    title: 'Parity report: one command that proves source and target are the same',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4160,
    dependsOn: ['MIG-016'],
    goal: '"Did everything arrive" is answered by one printed report, class by class, that fails on any difference.',
    acceptance: [
      'One command compares source and target and prints a table with a count per class and PASS or FAIL: tables, columns, types, defaults, constraints, indexes, sequences; functions (signature, SECURITY DEFINER, search_path, body hash) and triggers, including those on auth.users; RLS flags and policies in public and storage; grants, including column grants on profiles; extensions, cron.job, publication tables, bucket settings; row counts for every table in public, auth.users and auth.identities; per bucket, object count, total bytes and a checksum for a sample of at least 20 objects (all of them if fewer).',
      'A class with zero objects on both sides is a FAIL unless the report declares it expected-empty, with a reason and a control. The leftover-address class (rows still containing the source host or the old domain, outside the allow-list) must be zero; its control is the count before the rewrite, printed beside it (at least 40 by the 2026-11-12 probe).',
      'Positive control, printed: one deliberate difference in a scratch target (a dropped policy, a changed grant, a deleted row, a missing object) makes the report FAIL and name it.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): No source and target exist to compare: the same project stays.',
  },
  {
    key: 'MIG-018',
    title: 'Rehearsal 1 on the local stack, timed',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4170,
    dependsOn: ['MIG-016', 'MIG-017'],
    goal: 'A full production copy moves into the local stack and the app works on it, and the move is timed.',
    acceptance: [
      'Never run with .env.local: the rehearsal\'s own env file has no TELEGRAM_BOT_TOKEN, ANTHROPIC_API_KEY or ASSEMBLYAI_API_KEY and points only at the local stack. The NAMES in that file, printed, are the first evidence line.',
      'A full production copy moved into the local stack with MIG-016; the parity report prints PASS; the app, built with the new-domain values from MIG-014, runs against it.',
      'Smoke suite, each step with its printed result: sign-in by email; an anonymous free lesson; a signed-in lesson attempt; an existing lesson image and an existing voice recording load; a Studio edit and publish; an invite claim; the account export; every cron route answering with the secret and refusing without it.',
      'Printed: elapsed time per move step, and from it the first estimate of the freeze window.',
      'The local copy of production data is destroyed at the end; the evidence says so.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): No move to rehearse.',
  },
  {
    key: 'MIG-019',
    title: 'The new home matches the inventory, and cannot act on its own yet',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4180,
    dependsOn: ['MIG-001', 'MIG-014'],
    goal:
      'The new Supabase and Vercel projects under NEW-ORG are set up like the old ones, minus quiz-only settings, and ' +
      'cannot send messages or run jobs until moving day.',
    acceptance: [
      'Owner\'s gate: the owner\'s checklist steps H4 to H21 are done.',
      'The new Supabase project\'s region and Postgres major version equal the source\'s, printed side by side. Every inventory line from MIG-001 is compared with the new home: printed where an API or CLI reads it, owner-attested with a date where none does.',
      'The new project\'s Telegram provider is named exactly custom:telegram: 0098\'s probe (the authorize URL, redirect not followed) run against the new project prints the same client_id as against the old one. The secret is never printed.',
      'The new Vercel project\'s environment NAMES equal the inventory\'s production list minus quiz-only names, minus TELEGRAM_BOT_TOKEN and CRON_SECRET, which are added on moving day. Printed proof that those two are absent and that VOICE_ANALYSIS_MODE and COURSE_IMPORT_MODE are off (0226 fact 13).',
      'A deployment on NEW-DOMAIN serves the landing against the empty project.',
      'If MIG-013 moved the repo: scripts/board/config.mjs points at the new owner, repo and project, and board-status.mjs prints the same cards as before the move.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): There is no new home: the same Supabase and Vercel projects stay.',
  },
  {
    key: 'MIG-020',
    title: 'Rehearsal 2: hosted dress rehearsal with a copy of production',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4190,
    dependsOn: ['MIG-018', 'MIG-019'],
    goal: 'The whole move runs into the new home from the live source, and real people sign in to the same accounts.',
    acceptance: [
      'The whole move runs from the live source (read-only, no freeze) into the new project. Parity report PASS, counts as of the dump.',
      'On NEW-DOMAIN, with the owner and the partner (checklist R3 to R6): sign-in by email, Google and Telegram, each landing on the SAME user id as in the source (ids printed side by side). The Telegram case is the proof of fact 9; a new user id there stops the card.',
      'An existing lesson image and an existing recording load from the new storage; a Studio edit; an export; a calendar feed, including a subscription to a test address that redirects to the new feed, followed in at least one real calendar client (MIG-013).',
      'Shown by construction that the rehearsal sent nothing: the new project\'s env names printed without TELEGRAM_BOT_TOKEN and CRON_SECRET and with VOICE_ANALYSIS_MODE and COURSE_IMPORT_MODE off, and a cron route refusing a request, printed.',
      'The target reset and the move re-run; the report prints PASS again. Elapsed times printed for both runs.',
    ],
    notes: 'Dropped 2026-12-18 (docs/decisions/0333): No move to rehearse; the switch-day smoke test is in MIG-023.',
  },
  {
    key: 'MIG-021',
    title: 'Domain-switch runbook and rollback',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4200,
    dependsOn: ['MIG-014'],
    goal:
      'Switch day follows a written runbook with a rollback, approved by the owner. Built from the owner\'s domain ' +
      'switch checklist (0333).',
    acceptance: [
      'docs/release/domain-switch-runbook.md: numbered steps, each with who does it (owner or session) and the expected printed output. At least: Vercel (paid Pro team, NEW-DOMAIN added, NEXT_PUBLIC_SITE_URL, primary domain, colloquiz.app and www as a path-keeping permanent redirect); Supabase Auth (Site URL, redirect allow-list keeping the colloquiz.app entries for now, SMTP sender, hosted email templates); Resend sending domain verified on NEW-DOMAIN before the switch; privacy@ forwarding; BotFather Web Login trusted origin and setWebhook to the new address with the same secret (Telegram does not follow a redirect for a webhook); the Google OAuth consent screen and authorised domains; the lava webhook URL in the cabinet; the five Vercel crons.',
      'Stated with evidence, re-read that day: everyone signs in once more (cookies belong to a domain); what happens to anonymous learners\' progress held on colloquiz.app (localStorage is per origin) and whether a nudge or a hand-over is wanted; whether calendar clients follow the redirect for subscribed feeds; the ICS UID keeps its @colloquiz.app suffix (0226 assumed decision C).',
      'Rollback: before the primary domain changes, nothing user-facing has moved; after it, colloquiz.app made primary again and NEXT_PUBLIC_SITE_URL reverted, with what a sign-in or webhook during the window does.',
      'The smoke list for NEW-DOMAIN (MIG-023) and the announcement texts in English and Russian.',
      'The owner approves it.',
    ],
    notes:
      'Replaces the moving-day runbook of 0226, which was written for a copy to new projects (0333). The owner\'s ' +
      'checklist: "Domain switch checklist" (claude.ai doc, 2026-12-17).',
  },
  {
    key: 'MIG-022',
    title: 'Legal revision for the new name and domain',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4210,
    dependsOn: ['MIG-014'],
    goal: 'Terms, Privacy and Subprocessors name the new product, domain and contact address before switch day.',
    acceptance: [
      'Owner\'s gate: the new name and domain are decided. The operator stays as in Terms §1 unless the owner says otherwise; if it changes, the successor clause (Terms §12) is used.',
      'Terms, Privacy and Subprocessors carry the new name, domain and contact address (privacy@NEW-DOMAIN, with forwarding set up by the owner). Vercel\'s plan change and, if MIG-026 is done, the Supabase plan are checked against the Subprocessors rows. Version bump, current_terms_version() re-emitted through the hosted-apply gate.',
      'The diff is shown to the owner before commit. The notice period before switch day is stated (at least 14 days, Terms §10), counted from a printed request showing the revised text live; whether an in-app notice is needed under 0095 is written in the evidence.',
    ],
    notes: 'The notice email, if any, is the owner\'s step.',
  },
  {
    key: 'MIG-023',
    title: 'Switch day',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4220,
    dependsOn: ['MIG-021', 'MIG-022'],
    goal: 'The English product is served on NEW-DOMAIN, following the runbook; colloquiz.app redirects to it.',
    acceptance: [
      'Owner\'s gate: the owner\'s go, and MIG-022\'s notice period over.',
      'The runbook executed with the owner. Printed: the Supabase site_url and uri_allow_list read back; getWebhookInfo showing the new address; ten old URLs each answering with a permanent redirect to the same path on NEW-DOMAIN; the first cron run after the switch; a lava webhook delivery to the new address (a real small payment and refund, as in PAY-005).',
      'Sign-in on NEW-DOMAIN by email (a new sign-up\'s confirmation and a password reset, both links working), Google and Telegram, each existing account landing on the SAME user id as before the switch (ids printed side by side).',
      'Any FAIL before the primary domain changes ends the attempt with the rollback step and a report. Nothing is patched on the spot.',
    ],
  },
  {
    key: 'MIG-024',
    title: 'The old domain only redirects, and the repo describes one domain',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4230,
    dependsOn: ['MIG-023'],
    goal: 'After the switch, colloquiz.app only redirects, nothing else points at it, and the docs describe one domain.',
    acceptance: [
      'By day 30: the colloquiz.app entries removed from the Supabase redirect allow-list, BotFather and the Google OAuth client (owner); read back and printed where an API reads it.',
      'colloquiz.app stays registered with auto-renew on and keeps redirecting for at least 12 months (0226 assumed decision B); the owner records the renewal date.',
      'The repo describes one product on one domain: CLAUDE.md, handoff.md, README.md, docs/setup.md, docs/ops/inventory.md, the verify skill, .env.example.',
      'Printed: rg -i "colloquiz" over tracked files, with every remaining hit explained (history, the UID constant, the frozen quiz code until MIG-012).',
    ],
  },
  {
    key: 'MIG-025',
    title: 'Migration history squashed to a baseline (optional)',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4240,
    dependsOn: ['MIG-024'],
    goal: 'One baseline migration replaces the numbered history. Tidying only.',
    acceptance: [
      'Owner\'s gate: the owner wants the history squashed (otherwise the card is dropped), and gives the word before the hosted history is repaired.',
      'One baseline migration replaces the numbered history. db reset from the baseline produces a schema the parity report (MIG-017) calls identical to hosted.',
    ],
    notes:
      'Dropped 2026-12-18 (docs/decisions/0333): Tied to the new project. The numbered migration history stays; a squash would be a card of its own if ever wanted. ' +
      'Drop the card if the owner prefers the full history.',
  },
  {
    key: 'MIG-026',
    title: 'Sign-in shows our own address: a Supabase custom domain (optional)',
    milestone: 'M6',
    epic: 'MIG',
    type: 'task',
    rank: 4245,
    dependsOn: ['MIG-014'],
    goal:
      'Google\'s and Telegram\'s sign-in screens show the project\'s supabase.co address, which learners read as ' +
      'untrustworthy (owner, 2026-12-17). A Supabase custom domain (for example auth.NEW-DOMAIN) replaces it there (0333).',
    acceptance: [
      'Owner\'s gate: the owner buys it (Supabase Pro plus the custom domain add-on, priced on Supabase\'s pages that day; $25 + $10 a month on 2026-12-17) and NEW-DOMAIN is registered. Otherwise the card is dropped.',
      'The custom domain verified and activated following Supabase\'s custom-domains guide, re-read that day; the CNAME and the _acme-challenge TXT record in the NEW-DOMAIN DNS. https://auth.NEW-DOMAIN/auth/v1/callback added beside the existing callback, before activation, in the Google OAuth client and in BotFather\'s Web Login allowed URLs; the old ones stay.',
      'NEXT_PUBLIC_SUPABASE_URL set to the custom domain on Vercel. Printed: the Google and Telegram sign-in screens naming the custom domain, each existing account landing on the same user id; an existing lesson image and avatar still loading (MIG-014\'s second host); a voice recording playing.',
    ],
    notes: 'The supabase.co address keeps working after activation (Supabase\'s guide), so the card is reversible.',
  },
  // Owner, 2026-11-29: the follow-up docs/decisions/0261 named (voice exercises, migration 114).
  {
    key: 'VOICE-019',
    title: 'Learners roster: voice exercises do not count as sent and never answered',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 4250,
    dependsOn: [],
    goal:
      'A voice exercise (a voice task with singleCheck: true, docs/decisions/0261) is AI only: review_queue skips it and save_voice_feedback refuses it with ai_only_task (migration 114). ' +
      'learner_roster() (latest body 075) still counts every voice_submissions row of an enrolment in voices_sent and only published feedback in voices_answered, so a cohort learner who checks an exercise ' +
      'shows on /studio/learners as "N sent · N answered" with a gap that can never close. Hypothesis, to confirm on the local stack first: the learner page (/studio/learners/[userId]) shows the same take ' +
      'with a Waiting pill for the same reason. The fix leaves exercise takes out of the teacher-review counts, read from the take\'s lesson version as 114 reads it (b->>\'singleCheck\').',
    acceptance: [
      'Reproduced first on the local stack: a cohort enrolee with one weekly take (no feedback) and one checked exercise take prints voices_sent 2, voices_answered 0 from learner_roster() before the change (printed).',
      'A migration re-emits learner_roster() from its latest body (print rule, CLAUDE.md M3 section header) so voices_sent and voices_answered count only takes whose block is not singleCheck; every change is marked. After: the same fixture prints voices_sent 1, voices_answered 0, and the weekly take, once its feedback is published, prints 1 / 1 (the positive control).',
      'The learner page: whether an exercise take shows a Waiting pill is checked and printed. If it does, the same rule applies there (it reads as AI feedback, not Waiting); if it does not, the evidence says so.',
      'Verify script with the full protocol: an editor of the course sees the corrected counts, a non-editor sees no row, a self-paced exercise take (no enrolment) changes nothing, and a lesson version edited after the take is read from the take\'s own version. Earlier verify scripts for functions the migration touches re-run PASS.',
      'Applied to hosted only through the hosted-apply gate, with its evidence in the card.',
      '/studio/learners measured at 360px with the fixture (scrollWidth/innerWidth printed).',
    ],
    notes: 'From docs/decisions/0261 "Not done yet". Self-paced takes have no enrolment and are not in these counts today; that is unchanged.',
  },
  // Owner, 2026-11-29: found on the first `npm run e2e` of a freshly set-up machine.
  {
    key: 'OPS-046',
    title: 'Onboarding quiz e2e: question-text locators clash with Next\'s route announcer',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3520,
    dependsOn: [],
    goal:
      'e2e/onboardingQuiz.spec.ts finds each quiz question with page.getByText("<question>"). After a client-side navigation, Next copies the new page\'s heading into its aria-live ' +
      'route announcer (<div id="__next-route-announcer__">), so the same text can exist twice and Playwright\'s strict mode fails the locator. Observed 2026-11-29: the full `npm run e2e` ' +
      'printed 1 failed, 2 skipped, 77 passed; the failure was [chromium-pixel] "landing → Q1 → Q2 → Q3 → result…" at line 34 (the Q3 text), resolving to 2 elements, the second the announcer. ' +
      '`npm run e2e -- e2e/onboardingQuiz.spec.ts --repeat-each=3` then printed 44 passed. Hypothesis, unverified: the failure depends on whether the announcer has been filled when the ' +
      'assertion runs, so it is a timing race in the spec, not an app bug. The fix scopes the locators so the announcer can never match.',
    acceptance: [
      'The race is reproduced or bounded first: `npm run e2e -- e2e/onboardingQuiz.spec.ts --repeat-each=10` before the change, failures counted and printed (zero is a valid result, recorded as such).',
      'Every question-text locator in e2e/onboardingQuiz.spec.ts (Q1, Q2, every Q3, and the Russian test\'s) is scoped so the route announcer cannot match: a role-based locator (heading or the step\'s own landmark) or a locator under <main>. No timeout raised, no retry added, no test skipped.',
      'Every other spec under e2e/ is checked for the same pattern (a getByText of text that is also a page heading reached by client navigation); each hit is fixed the same way or listed as not affected, with the reason.',
      'After: `npm run e2e -- e2e/onboardingQuiz.spec.ts --repeat-each=10` prints 0 failed in both webkit-iphone and chromium-pixel, and a full `npm run e2e` prints 0 failed (counts printed).',
    ],
    notes: 'Test-only: no app code changes. If the announcer turns out not to be the cause, record what is and stop before changing the app.',
  },
  {
    key: 'VIS-007',
    title: 'Lesson sidebar: a rail that fits a laptop screen (the course folds to one row) and sits clear of the strip',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4260,
    dependsOn: [],
    goal:
      'Owner, 2026-11-29, after the first look at 0265 on localhost: the rail hugs the progress strip and the reading column, with empty space on its left, and on a small monitor it scrolls on its own, so the learner has two scrollbars to manage. ' +
      'Chosen in chat (option A): one rail; "In this lesson" stays open; "Course" folds to one row ("Lesson N of M") that opens the list; the notebook section gets shorter. The rail then fits a 1366x768 laptop. ' +
      'Precondition: the ad hoc commit "Lesson sidebar: the current lesson\'s row returns to the top" is on main (both touch LessonContents.tsx).',
    acceptance: [
      'Measured first, before any change, and printed: at 1440x800, signed out, on a lesson with at least six chapters in the local database (/courses/fine-thanks-and-you/and-you-coffee has six; print which lesson is used): the strip\'s bottom, the rail\'s top and the first block\'s top at scrollY 0; the rail\'s top when scrolled; the rail\'s left and right and the reading text\'s left edge; the rail\'s scrollHeight/clientHeight. Claude measured on 2026-11-29: strip bottom 429 = rail top, first block 445; scrolled, the rail at 64 under a 50 px strip; rail 113-353, text at 377; rail 850/720. If yours differ by more than a few px, stop and report before changing anything.',
      'Vertical: at scrollY 0 the rail\'s first row starts level with the first block (within 2 px). Scrolled, it sticks 1.5rem (within 2 px) under the strip\'s bottom edge, signed in and signed out (print the strip\'s height in both; from xl its two icon buttons are hidden). Its max height follows from that top, with 1rem left at the bottom.',
      'Horizontal: the rail stays 15rem wide and sits in the left gutter. Its gap to the reading text is clamp(2rem, half of what the gutter has left after the rail, 6rem): centred in the gutter until the gap reaches 6rem, then 6rem. Never closer than 1.5rem to the viewport\'s left edge. Expected with a scrollbar, within 8 px: 1280 -> gap 32 and left margin at least 24; 1440 -> gap and margin about 68 each; 1920 -> gap 96. Printed at 1280x720, 1440x800 and 1920x1080. The plan confirms that no block type renders wider than the 42rem reading measure (Claude checked images, audio and tables on that lesson: all 672 px), so the rail never covers a block.',
      'The course folds: the "Course" section becomes a native <details>, following ChapterSection (0264): no JS of ours for the toggle, nothing stored, no display:flex on the <details>. Its <summary> is one row (min-h-11) holding the section\'s existing h2 ("Course", same style), "Lesson N of M" built from the existing alliengllCopy.player strings, and ChapterSection\'s rotating ▼. Its accessible name says what it is and that it opens the lesson list (print it). Closed on load when the lesson has chapters, open when it has none (owner, 2026-11-29). Opened, the list is today\'s, unchanged: the current row, ticks, pills and the ad hoc fix\'s scroll-to-top. The phone sheet gets the same fold, since it renders the same component.',
      'Notebook, shorter: the lead line ("Save phrases from this lesson.") goes. "Open your notebook" moves into the heading\'s row as a right-aligned text link "Open", with accessible name "Open your notebook" and a 44 px target. "Add a phrase" stays below it as it is (docs/ui-decisions.md: do not hide the rail\'s notebook button). Strings stay in contentsCopy, lesson chrome stays English (0080), and strings no longer used are deleted.',
      'Fit: signed in, on the six-chapter lesson, with the course folded, the rail\'s scrollHeight is at most its clientHeight at 1366x640 (a 1366x768 laptop minus taskbar and browser chrome). Printed, together with the content height of each section and the same figures at 1280x720. If it does not fit at 1366x640, stop and report those heights. Rows stay min-h-11 (0265); do not make them shorter without the owner.',
      'Tests in LessonStrip.contents.test.tsx: the course <details> is closed with chapters and open without; its summary reads "Lesson N of M"; opened, its rows are there and the current one is aria-current="page" (positive control); the notebook link\'s accessible name is "Open your notebook". Existing 0265 tests change only where they asserted the lead line or the old link position. npm run check && npm test.',
      'Looked at, light and dark: screenshots at 1280x720, 1440x800 and 1920x1080 (signed in, course folded and open), and the phone sheet at 360 (folded and open). Looked at in the scratchpad, described in the evidence, not committed. npm run budget:local before and after, every route, with the free lesson and applied-practice lines named. If a limit is exceeded, stop and print the figures; do not raise it. A decision file (next free number) that amends 0265 Decisions 1-2 and records the geometry, and a docs/ui-decisions.md entry.',
    ],
    notes:
      'Options the owner saw and did not pick (2026-11-29): B, the course on a left rail with chapters and notebook on a right one (tight at 1280); C, tabs in one rail (hides one list with no summary, and costs more JS than the free lesson\'s remaining headroom of about 1.2 KB); D, the course list as a menu on the band\'s "Lesson N of M" pill (scrolls away with the band). ' +
      'Revisit if learners miss the lesson list, or a lesson has so many chapters that the rail scrolls again at 1366x640.',
  },
  {
    key: 'CNT-020',
    title: 'Topics as data: topics and course_topics tables, the topics grant on seats, and their RPCs (migration + verify)',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 4270,
    dependsOn: [],
    goal:
      'Owner, 2026-11-30 (docs/decisions/0271): courses carry topics that the landing catalogue filters by. Topics are data, not a CHECK or a code list, so adding, renaming, reordering or retiring one needs no migration and no deploy. ' +
      'This card is the schema, its access rules and its RPCs. The Studio page is AUTH-027, tagging courses is AUTH-028, and the landing is SHELL-041.',
    acceptance: [
      'Tables: topics (code TEXT PRIMARY KEY matching LESSON_SLUG_RE’s shape, 2–40 chars; label_en and label_ru TEXT NOT NULL, 1–40 chars after trim; position INT NOT NULL; archived_at TIMESTAMPTZ NULL; created_at) and course_topics (course_id → courses ON DELETE CASCADE, topic_code → topics ON UPDATE RESTRICT ON DELETE RESTRICT, created_at, PRIMARY KEY (course_id, topic_code), an index on topic_code). Neither table has a user column, so account deletion has nothing new to erase. The plan confirms this against delete_my_account’s latest body (112 at d4e0a05; re-derive by the print rule) and does not re-emit it.',
      'Seed: 8 topics, positions 1–8 in this order: travel (Travel / Путешествия), movies (Movies and TV series / Фильмы и сериалы), songs (Songs / Песни), grammar (Grammar / Грамматика), conversational (Conversational English / Разговорный английский), relationships (Relationships / Отношения), idioms (Idioms / Идиомы), phrasal-verbs (Phrasal verbs / Фразовые глаголы). ON CONFLICT DO NOTHING, so a re-apply changes nothing.',
      'Reads: SELECT on topics to anon and authenticated, all rows (the vocabulary is public; callers filter archived_at). SELECT on course_topics to anon and authenticated through a policy that is an EXISTS on courses, so courses’ own policies decide: a published course’s links are public, and a draft’s are visible only to whoever can see the draft. No INSERT, UPDATE or DELETE grant on either table: writes go only through the functions below.',
      'The grant, on the 102 precedent: author_seats.can_manage_topics BOOLEAN NOT NULL DEFAULT FALSE; _can_manage_topics(user) = is_admin OR (seat active AND can_manage_topics), REVOKEd from every app role; can_manage_topics() for the caller, granted to authenticated, the one Studio pages ask; set_author_seat_topics(user, on) in the 082 admin-RPC shape ({ok:false, error:’forbidden’} for a non-admin, ’seat_not_found’ for an unknown user); author_seats_list re-emitted with the new column (dropped and created again in the same transaction, the 102 precedent).',
      'Topic RPCs, SECURITY DEFINER, each refusing unless _studio_can_write(auth.uid()) AND _can_manage_topics(auth.uid()), with the {ok, error} JSON contract: create_topic(code, label_en, label_ru) appends at the end (errors: code_invalid, code_taken, label_invalid); update_topic_labels(code, label_en, label_ru); reorder_topics(codes[]) sets position to the array index and refuses unless the array is exactly the set of all topic codes, retired ones included; set_topic_archived(code, on); topics_admin_list() returns every topic with its course count (drafts included, which is why it is a definer function). There is no way to change a code: shared links use it.',
      'Course topics: _apply_course_topics(course_id, codes[]) is the one place the replace rule lives. Every code must exist and be active (errors unknown_topic, retired_topic). It replaces the course’s links to active topics with the given set, leaves its links to retired topics untouched, and ignores duplicates. It is granted to service_role only, for the importer (AUTH-028). set_course_topics(course_id, codes[]) refuses unless can_edit_course(course_id, auth.uid()) AND _studio_can_write(auth.uid()), then calls it.',
      'Verify, the full protocol (new RLS, grants and write RPCs), supabase/verify/NNN_*.sql, with a positive control beside every denial: anon reads topics, and a published course’s links but not a draft’s (while the draft’s editor does read them); anon and authenticated cannot INSERT, UPDATE or DELETE on either table; create, rename, reorder and archive refused for a plain author and for a lapsed seat with the switch on, allowed for an admin and for an active seat with the switch on; set_author_seat_topics refused for a non-admin, allowed for an admin; set_course_topics refused on another author’s course and on a lapsed seat, allowed on one’s own; unknown and retired codes rejected; a retired link survives a set_course_topics that omits it; reorder with a missing or extra code rejected; deleting a course removes its links. Ends in ROLLBACK and prints PASS.',
      'Applied locally and re-applied once, verify PASS, every earlier verify script for a function re-emitted here re-run (102’s, for author_seats_list), npm run check && npm test. Hosted only through the hosted-apply gate. Not destructive: new tables and a new column with a default; the only DROP is author_seats_list, created again.',
    ],
    notes:
      'Why a link table and not a text[] column: an array element cannot carry a foreign key, so it would need a hand-written trigger, while the link table gets referential integrity and ON DELETE CASCADE for free. ' +
      'Why retiring and not deleting: shared links keep naming a topic after it leaves the filters, and links to it come back on restore.',
  },
  {
    key: 'AUTH-027',
    title: 'Studio Topics page: add, rename, reorder and retire topics; the "Topics" switch on the seat card',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 4280,
    dependsOn: ['CNT-020'],
    goal:
      'Owner, 2026-11-30 (0271): topics are managed in Studio from the start, by admins and by seats an admin grants. CNT-020 built the tables and RPCs; this card is the page and the switch.',
    acceptance: [
      'Route /studio/topics. It renders only when can_manage_topics() is true, and notFound() otherwise, as /studio/catalogue does for non-admins. The sidebar shows a "Topics" item to exactly those users. The Admin section renders for admins only, so the plan picks a place a granted non-admin also sees (default: the main section, after Courses) and cites StudioSidebar’s line.',
      'The list (topics_admin_list), in position order: English label, Russian label, the code (monospace, read-only), the course count, and Move up / Move down buttons (no drag library) that call reorder_topics with the swapped list. Retire and Restore call set_topic_archived. Retired topics sit in a collapsed "Retired" group below. Labels are edited in place and saved with update_topic_labels.',
      'Add a topic: English and Russian labels plus a code field. The code is prefilled as slugifyLessonTitle(English label) while the field is untouched and editable before saving, and the page says the code is permanent and appears in shared links. A pure lib/ helper (code proposal, shape check, label trim and length) is unit-tested, including Cyrillic-only input, which gives an empty proposal that must be typed by hand. Every RPC error code maps to a plain message.',
      'A lapsed seat sees the page read-only (the existing StudioWriteLock / ReadOnlyBanner pattern), with no write control that would fail.',
      'Seat card on /studio/authors: a "Topics" switch beside "Course import", same component and behaviour (set_author_seat_topics, aria-label "Topics: <name>"), shown to admins only, as the import switch is. author_seats_list’s new column flows through lib/authorSeats.ts.',
      'Studio Guide in the same commit: a "Manage topics" article (who sees the page, permanent codes, retiring vs deleting) and the "authors" article updated for the switch; articles.test.ts passes.',
      'Measured: npm run viewport360 on /studio/topics (list, add form with an error, retired group open, read-only), scrollWidth/innerWidth printed. Composed from existing Studio classes, tokens only, hex guard passes. npm run check && npm test.',
    ],
    notes: 'Out of scope: tagging a course (AUTH-028) and anything on the landing (SHELL-041).',
  },
  {
    key: 'AUTH-028',
    title: 'Tag a course with topics: a Topics section on the Studio course page, and topics in the course file and importer',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 4290,
    dependsOn: ['CNT-020'],
    goal:
      'Owner, 2026-11-30 (0271): whoever can edit a course picks its topics; managing the topic list itself is AUTH-027’s switch. A course may have any number of topics. The course file gains an optional topics field so imported courses arrive tagged.',
    acceptance: [
      'Studio course page (app/(studio)/studio/courses/[id]): a "Topics" section with one checkbox per active topic, in position order, labelled "English · Русский", saved with set_course_topics. Retired topics the course still has are listed read-only below ("Also tagged with retired topics: …"); saving never removes them, as _apply_course_topics guarantees. Frozen under a lapsed seat like the rest of the page. If no topic exists yet, a line says who can add them.',
      'Course file: CourseFileSchema gains topics: an optional array of code-shaped strings (LESSON_SLUG_RE), unique, no length cap. validate-course-file.ts checks the shape only (it is offline). scripts/import-lesson.ts, when topics is present, calls _apply_course_topics through the service-role client after the course row is written, and fails with the list of active codes when a code is unknown or retired. When topics is absent, the course’s links are left untouched. Tested: schema accepts and rejects; the importer’s topics step is a pure function over an injected RPC, tested for present, absent, unknown and retired.',
      'prompts/draft-lesson.md documents the field next to "subtitle" (optional, codes from Studio’s Topics page). authored/courses/*.json files are not edited here: tagging the existing courses is editorial work, done in Studio.',
      'Studio Guide: the "cover-and-summary" article (the course page’s catalogue fields at d4e0a05) gains the Topics section. "import-a-course" (the Studio PDF/DOCX pipeline) is not touched: that pipeline does not read the field; articles.test.ts passes.',
      'Measured: npm run viewport360 on a course page with 0, 3 and 8 topics checked and a retired one listed. npm run check && npm test.',
    ],
    notes:
      'Out of scope, proposed separately: the PDF/DOCX import pipeline (lib/courseImport, prompts/course-import) suggesting topics from the source text.',
  },
  {
    key: 'SHELL-041',
    title: 'Landing catalogue filters: level, topic and price chips (several picks per group), the URL, and the card’s topics line',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 4300,
    dependsOn: ['CNT-020'],
    goal:
      'Owner, 2026-11-30 (0271): learners narrow the landing catalogue by level, topic and price. Several picks are allowed per group: OR within a group, AND across groups. "B1+" is not a level; a learner between levels picks B1 and B2. ' +
      'The catalogue stays on the landing page. Phones get one sideways-scrolling row per group; desktop gets one wrapped bar with separators. Cards show level and price above the title and every topic at the bottom.',
    acceptance: [
      'Read: getPublishedCourses also embeds lessons.access_level and course_topics(topic_code), still one query. Topics are read once (active ones, position order, both labels). Price is derived in lib/catalogueSummary.ts beside the size line: free when no counted lesson is ’entitled’, paid when one is, none when no lesson counts. Unit-tested, including a course with only ’signed_in’ lessons (free) and one with none (no price). Query count printed before and after.',
      'Logic, a pure lib/catalogueFilter.ts under vitest: parse and serialize the selection (?level=A2,B1&topic=songs,idioms&price=free; unknown values, duplicates and wrong case dropped; canonical order: levels in CEFR order, topics in position order, free before paid); match (OR within, AND across, an empty group imposes nothing); shown chips (a value at least one listed course carries; a group only when it has two or more chips); counts (an unselected chip counts the courses that match with its group’s selection replaced by that chip alone, the other groups unchanged); the card’s topic order (selected topics first, then position order). Table-driven tests, including the owner’s example: (A2 or B1) and (Songs or Conversational) over a fixture where the counts are known.',
      'UI in the #catalogue section of LandingContent: three groups of toggle buttons (aria-pressed; each group role="group" with a localized label; tap target at least 44px). Selected chips show ×; unselected ones show their count, and a 0 is dimmed and inert. Below: "N courses" (pluralized, aria-live polite) and "Reset filters" when anything is picked. An empty result (reachable only from a URL) says so, with Reset. Labels: levels as is; topics from label_en / label_ru with the landing’s EN/RU toggle; Free / Paid and Бесплатно / Платно in landingCopy.ts.',
      'Layout: below sm, each group is one line that scrolls sideways inside itself while the page does not (scrollWidth/innerWidth stays 1); from sm, one wrapped bar with a thin separator between groups. CourseCard: the level badge and the price label on one line above the title; every topic, in the card order, at the bottom above the lessons line; titles line up across a grid row. A docs/ui-decisions.md entry for both.',
      'URL: page.tsx reads searchParams and hands the parsed selection to LandingContent, so the first render is already filtered (no flash). A tap updates the address with history.replaceState, with no navigation and no scroll jump, keeping #catalogue. Shared /?topic=songs#catalogue lands on the filtered catalogue. A retired or unknown code in the URL is ignored.',
      'Seed and e2e: scripts/seed-local-fixtures.ts tags the seeded listed courses so that every group shows and at least one combination gives 0 for some chip. e2e on both phone engines, anonymous: pick two levels, then a topic, and the result and counts match the fixture; a 0 chip does nothing; Reset clears everything; a deep link renders filtered on first paint; Back after opening a course returns to the same selection; with the RU cookie the labels are Russian.',
      'Measured: npm run viewport360 on / with no filter, two levels and two topics picked, an empty result, and EN and RU, with scrollWidth/innerWidth printed. npm run budget:local before and after: / desktop and phone stay within 202 and 194 KB, with both figures printed. A figure over its budget is a stop, not a budget raise. npm run check && npm test.',
    ],
    notes:
      'Defaults open at the plan checkpoint: the count rule, inert zero chips, hiding chips no course carries, created_at order, and buttons with replaceState rather than links. ' +
      'Not here: a /courses page, search, filter analytics, sorting controls.',
  },
  {
    key: 'AUTH-029',
    title: 'Visitor view on the learner’s surface, like the lesson preview',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 4310,
    dependsOn: [],
    goal:
      'Owner, 2026-11-30 (follow-up to docs/decisions/0276): the lesson preview now opens on the English surface and draws the learner’s own page. Studio’s "Visitor view" (AUTH-009, /studio/courses/<id>/lessons/<lessonId>/visitor) still draws LessonBand and LessonUnavailable inside Studio’s shell, in a bordered frame, in Studio’s indigo, without the display fonts, the grid paper or the footer. ' +
      'Move it to an editor-only page on the English surface the same way, so the author sees the sign-in, paid and scheduled screens exactly as a visitor who isn’t signed in does.',
    acceptance: [
      'Route: an editor-only page under app/(english)/ beside /preview/lessons/[lessonId] (for example /preview/lessons/[lessonId]/visitor). Same gate as the preview: the lesson under the caller’s session, then can_edit_course on its course, else the English 404. proxy.ts already gates /preview. pageLangForPath gives it English lesson chrome. The old Studio URL redirects there through one href builder, and the course editor’s eye links point at it.',
      'Content: read with the session-less anon client through readPublicLesson and readPublicCourse (lib/coursePage.ts, split in 0276), so the state is decided by lesson_state (055), never by a TypeScript level-to-state mapping (0103). The not_available states render the lesson page’s own LessonBand (no account pill) and LessonUnavailable, full page on grid paper, with the footer. An "ok" lesson says a visitor can open it and links to the preview; a lesson or course a visitor can’t reach says so.',
      'A bar like PreviewBar above the band: "Visitor view: what a visitor who isn’t signed in sees" with the access level, and Back to course in Studio. No Studio imports (no WriteArea, no sonner). The sign-in screen’s buttons stay real links, as on the lesson page.',
      'Nothing recorded: EntryViewBeacon already skips /preview/; the page writes no funnel event, attempt or open (counts before and after on the local stack).',
      'Records: a docs/decisions entry; a docs/ui-decisions.md entry superseding the AUTH-009 / 0103 visitor-view frame; the Studio Guide article that mentions Visitor view, updated in the same commit (lib/studioGuide/articles.test.ts green).',
      'Measured: scrollWidth/innerWidth at 360 and 1280 for the sign-in, paid and scheduled states and the "a visitor can open it" state, plus signed out (to /login), a non-editor (404) and an editor (renders). npm run budget:local before and after; no learner route grows. npm run check && npm test.',
    ],
    notes:
      'Follows the 0276 pattern; lib/lessonPreviewHref.ts and scripts/lesson-preview-local-run.ts are the starting points. ' +
      'Not here: a signed-in learner’s view of a gated lesson, or a viewer toggle (0276 "Revisit if").',
  },
  {
    key: 'OPS-047',
    title: 'Remove 8 unreferenced exports and 2 unread copy keys',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3530,
    dependsOn: [],
    goal:
      'knip (docs/decisions/0281) reports 117 unused exports and 91 unused types. Re-checked one by one (a git grep -w per symbol, then scout and rg): these eight exports have no reference anywhere in tracked code, and two copy keys have no reader. docs/audits/2026-12-03-B.md, B1, has the table and the commands. LIFT_CARD_CLASS (app/(english)/surfaceClasses.ts:18), shortAppVersion (lib/appVersion.ts:29), MatchingPair (lib/items/matching.ts:53), OrderingElement (lib/items/ordering.ts:40), SelectionGridRow (lib/items/selectionGrid.ts:37), SlotGap (lib/items/slots.ts:38), SelectionOption (lib/items/selection.ts:39), TaskBlockType (lib/lessons/taskBlocks.ts:20); leaveCancel (app/(english)/my/myCopy.ts:53, 121, 183) and freeSampleBadge (lib/alliengll/copy.ts:50).',
    acceptance: [
      'Before, printed: `rg -nw "LIFT_CARD_CLASS|shortAppVersion|MatchingPair|OrderingElement|SelectionGridRow|SlotGap|SelectionOption|TaskBlockType|leaveCancel|freeSampleBadge" app lib scripts e2e` shows only the definition lines (and, for leaveCancel, its type and two strings). Any other hit stops the card for that symbol.',
      'Removed: the eight exports (a z.infer alias goes with its export; the schema it came from stays), and leaveCancel from the MyStrings type and from both languages. The same rg prints 0 hits.',
      'freeSampleBadge: docs/ui-decisions.md:771 says it stays unused until a free/paid badge is built, and CourseCard has had a price pill since 0275. Owner\'s gate: remove it (and the sentence in the log stays as history), or keep it and drop it from this card. Either answer is written in the evidence.',
      'docs/ui-decisions.md is not edited: it is a dated log, and its three mentions of LIFT_CARD_CLASS (lines 1447, 1906, 1971) name the class as it was.',
      '`npm run check && npm test` exit 0, and `npm run knip` prints none of the removed names (the report\'s other lines are unchanged).',
    ],
    notes:
      'From the 2026-12-03 audit, job B. Not in this card: the 162 exports used only inside their own file (an export keyword nobody needs; knip\'s ignoreExportsUsedInFile would silence them, a separate decision), and quiz-only dead exports (docs/decisions/0280; M6 removes them).',
  },
  {
    key: 'OPS-048',
    title: 'The lesson player\'s shuffle and the image backfill stop importing quiz-listed modules',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3540,
    dependsOn: [],
    goal:
      'docs/decisions/0280 Decision 2: nothing in the English surface, Studio or shared code may depend on quiz code, so M6 can delete it without touching the product. lib/items/shuffle.ts:1 imports shuffleOptions from ../shuffleOptions (calls at :30 and :57). Every practice renderer (SlotsRenderer, SelectionRenderer, OrderingRenderer, MatchingRenderer, BucketRenderer) and LessonPlayer reaches it through lib/items/shuffle.ts. docs/colloquiz-legacy.md:36 lists lib/shuffleOptions.ts among the quiz libraries and MIG-009 deletes quiz-only modules, so M6 would break every lesson. The decision that chose the reuse is 0007, written before 0280. Smaller case of the same rule: scripts/backfill-image-webp.ts:52 imports AVATAR_BUCKET and AVATAR_MAX_WIDTH from lib/avatar.ts, which the legacy doc lists as serving /app/settings. Evidence: docs/audits/2026-12-03-B.md, B2 (rg and scout output).',
    acceptance: [
      'Owner\'s gate, first: how to break the dependency. Option A: lib/items/ gets its own copy of the seeded shuffle (hashSeed and mulberry32, about 30 lines), and lib/shuffleOptions.ts stays quiz-only. Option B: MIG-004 classifies lib/shuffleOptions.ts as shared and this card is closed with that written down. The choice and its date go in a docs/decisions entry that supersedes 0007\'s reuse clause.',
      'Before any change, a vitest pins the shuffled order of a fixed list for three fixed seeds through shuffleForItem and through shuffleOrderingIndices (both in lib/items/shuffle.ts). The printed arrays are the golden values.',
      'After (option A): the same vitest passes unchanged, so a learner\'s scramble for the same attemptId and item is the same as before the change. `rg -n "shuffleOptions" lib/items app/components` prints no import of lib/shuffleOptions.ts. The quiz page (app/(colloquiz)/(main)/app/quiz/[id]/page.tsx:4) still imports it and is not edited (0280).',
      'scripts/backfill-image-webp.ts no longer imports lib/avatar.ts: the two constants are declared in the script (or read from a shared module), and `rg -n "lib/avatar" scripts` prints 0 hits. `npm run backfill:images` without --apply (its dry run) prints the same object counts before and after; a zero count is recorded as zero and is not taken as evidence.',
      '`npm run check && npm test` exit 0. `npm run budget:local` before and after: the free lesson and applied-practice lines named; no route grows by more than 0.1 KB.',
    ],
    notes:
      'From the 2026-12-03 audit, job B. Also read: lib/accountExportReads.ts reads results, user_achievements, group_members and get_my_duels for the shared data export. That is deliberate (the export must include a learner\'s quiz data while it exists) and MIG-004 names the export for classification, so it is not part of this card.',
  },
  {
    key: 'OPS-049',
    title: 'Delete scripts/requirements.txt: it serves a script that no longer exists',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3550,
    dependsOn: [],
    goal:
      'scripts/requirements.txt (sympy, lark) names scripts/verify_math.py, the course importer\'s answer check. `ls scripts/verify_math.py` exits 2 (no such file) and `git ls-files \'*.py\' | wc -l` prints 0, so the repo has no Python. Last change to the file: 4b035b9, 2026-08-04, "Courses - deactivated". scout found no other mention of requirements.txt, verify_math, sympy or lark outside the file itself. First seen in docs/audits/2026-12-03-A.md (Not filed), confirmed in 2026-12-03-B.md, B3.',
    acceptance: [
      'Before, printed: `ls scripts/verify_math.py` fails, `git ls-files \'*.py\' | wc -l` prints 0, and `rg -n "requirements.txt|verify_math|sympy" . --glob \'!docs/audits/**\' --glob \'!package-lock.json\' --glob \'!node_modules\'` prints only the lines inside scripts/requirements.txt. A positive control: the same rg for `validate-course-file` prints its known hits.',
      '`git rm scripts/requirements.txt`. After: `git ls-files scripts/requirements.txt` prints nothing, and the same rg (audits excluded) prints 0 hits.',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'From the 2026-12-03 audit, job B. Not here: scripts/seed-questions.ts reading the missing data/questions.json. It is quiz tooling (docs/colloquiz-legacy.md, "Content and tooling"), frozen by 0280 and removed by MIG-009.',
  },
  {
    key: 'OPS-050',
    title: 'Decide whether .design-sync stays, and drop the 24 ui components and 19 packages that only it uses',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3560,
    dependsOn: [],
    goal:
      '24 of the 46 vendored components in app/components/ui/ are not imported by anything in the app, directly or through another ui component: accordion, alert, aspect-ratio, avatar, breadcrumb, carousel, chart, collapsible, command, context-menu, drawer, form, hover-card, input-otp, menubar, navigation-menu, pagination, progress, resizable, scroll-area, table, tabs, toggle-group, toggle. Nineteen npm packages are imported only by them: @radix-ui/react-accordion, -aspect-ratio, -avatar, -collapsible, -context-menu, -hover-card, -menubar, -navigation-menu, -progress, -scroll-area, -tabs, -toggle, -toggle-group, cmdk, embla-carousel-react, input-otp, react-hook-form, react-resizable-panels, vaul (npm run knip lists them under Unused dependencies). The only thing that uses the components is .design-sync (47 tracked files, one commit, b1a04cb, 2026-07-20): its NOTES.md says build-pkg.mjs copies every ui/*.tsx into a staging package for the claude.ai design sync, and its previews import them by name. Nothing under app/, lib/, scripts/, package.json or .github/ calls it; CI runs only npm run check and npm test. It is named in .gitignore (lines 48-54), CLAUDE.md:188, codemap.config.json:5 and eslint.config.mjs:66. Whether the design sync is still used is not recorded in the repo. docs/audits/2026-12-03-B.md, B4.',
    acceptance: [
      'Owner\'s gate, first: is the claude.ai design sync still in use? If yes, this card closes with one line in docs/decisions/0281-knip.md recording that these components and packages are design-sync-only, and knip.json gets them in ignoreDependencies so the report stops listing them. If no, the rest applies.',
      'If dropped, before, printed: for each of the 19 packages, `rg -l "<package>" app lib scripts e2e proxy.ts` lists only its ui component; for each of the 24 components, `rg -n "components/ui/<name>" app lib scripts e2e` prints 0 hits (a positive control: the same rg for components/ui/button prints many). recharts stays: quiz code imports it directly (docs/decisions/0280).',
      'If dropped: .design-sync/ removed from git, the 24 component files deleted, the 19 packages removed with npm uninstall, CLAUDE.md:188 and its tw-input.css line deleted, the .design-sync entries in .gitignore (48-54), codemap.config.json and eslint.config.mjs removed, and knip.json\'s .design-sync ignore removed. components.json is checked and left alone if the shadcn CLI still reads it.',
      'If dropped: `npm run check && npm test` exit 0; `next build` exits 0; `npm run knip` no longer lists the 19 packages or any ui file; `npm run budget:local` identical on every route (no route imported them).',
    ],
    notes:
      'From the 2026-12-03 audit, job B. The decision is the owner\'s: the files are vendored shadcn code (re-vendored on each add, CLAUDE.md), so deleting is cheap to undo from the shadcn registry. Not here: recharts itself, which quiz code imports directly (app/(colloquiz)/(main)/app/progress/DashboardView.tsx) and M6 removes.',
  },
  // Owner, 2026-12-03: found while closing OPS-046 (#351).
  {
    key: 'OPS-051',
    title: 'Deflake selectionSave "a drag still completes after the chip has shown and hidden" in webkit-iphone',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3570,
    dependsOn: [],
    goal:
      'e2e/selectionSave.spec.ts:615 ("applied-practice: a drag still completes after the chip has shown and hidden") fails intermittently in [webkit-iphone] only: `[data-selection-save="button"]` is not found within 5 s, so the save chip never appeared after the selection. ' +
      'Observed 2026-12-03 while closing OPS-046: one full `npm run e2e` printed 1 failed, 2 skipped, 103 passed with this test as the failure, and the selectionSave spec run five times (scripts/e2e.ts ignored the -g filter) printed 1 failed, 5 skipped, 206 passed, again this test; it never failed in chromium-pixel. ' +
      'Not shown to be independent of the edits made under OPS-046 by a stash run, but those touched only e2e/onboardingQuiz.spec.ts and e2e/catalogueFilters.spec.ts. Cause unknown: do not assume a timing race or an app bug until a trace shows it. Code under test: PROG-023/024, docs/decisions/0253-0256.',
    acceptance: [
      'Reproduced first: the test run with `--repeat-each=20` on webkit-iphone before any change, failures counted and printed (zero is a valid result, recorded as such), with a trace of one failing run attached or described.',
      'The cause is named from the trace (the selection never reached the handler, the chip rendered and hid before the assertion, the page was not ready, or something else), with a pointer to the trace line that shows it.',
      'The fix is in the spec or in the app depending on that cause; no timeout raised, no retry added, no test skipped. If it is an app bug, the card says so and records the decision before changing app code.',
      'After: the same `--repeat-each=20` prints 0 failed in both webkit-iphone and chromium-pixel, and a full `npm run e2e` prints 0 failed (counts printed).',
    ],
    notes:
      'From the OPS-046 closing comment (#351). Separate from OPS-046, which was test-only for a different locator clash. Possibly related, not part of this card: scripts/e2e.ts ignores `-g`, and a failed run leaves its `next start -p 4174` running, which made later runs fail with "did not become ready"; propose its own card if wanted.',
  },
  // Audit C, 2026-12-03 (docs/audits/2026-12-03-C.md).
  {
    key: 'OPS-052',
    title: 'Bug: any signed-in user can make themselves admin by deleting and re-inserting their own profile',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3580,
    dependsOn: [],
    goal:
      'Migration 006 (supabase/migrations/006_*.sql:33-37) revoked table-level UPDATE on profiles from authenticated and granted a column allow-list, but left INSERT and DELETE granted. The policy "profiles: owner read/write" is FOR ALL USING (auth.uid() = id) with no WITH CHECK, so the USING clause also passes an insert, and the only rule on role is CHECK (role IN (\'user\',\'admin\')). ' +
      'Scenario: a learner, with their own JWT, sends DELETE /rest/v1/profiles?id=eq.<me>, then POST /rest/v1/profiles {"id":"<me>","role":"admin"}. Expected: one of them is refused and role stays user. Actual: both succeed and is_admin(<me>) returns true, which opens Studio admin, every course through can_edit_course, costs, seats and grants. ' +
      'Failing output, SQL as authenticated on the local stack (rolled back): "NOTICE: direct role update: refused (permission denied for table profiles)" (the control), "DELETE 1", "INSERT 0 1", "FAIL: user re-inserted own profile as role=admin". ' +
      'Failing output, a scripted request against local PostgREST: {"before":[{"role":"user"}],"patchRoleStatus":403,"deleteStatus":200,"insertStatus":201,"after":[{"role":"admin"}],"is_admin":true}. ' +
      'Hosted, one read-only count of authenticated\'s INSERT and DELETE grants on profiles: 2. The hole is live there; the hosted policy body was not read. docs/audits/2026-12-03-C.md, C1.',
    acceptance: [
      'A verify script supabase/verify/NNN_profiles_no_reinsert.sql, written first and shown to print FAIL on the local stack before the fix: in one transaction ending in ROLLBACK, create an auth user, then as authenticated with that user\'s JWT claims (a) UPDATE city succeeds (positive control), (b) UPDATE role is refused, (c) DELETE of the own profile row is refused, (d) INSERT of a profiles row is refused; it prints one PASS line and leaves no row.',
      'A new migration that removes the hole, for example REVOKE INSERT, DELETE ON profiles FROM anon, authenticated (the signup trigger inserts as SECURITY DEFINER) and a WITH CHECK on the owner policy. Every place the app inserts or deletes a profiles row from a user session is listed first (`rg -n "from\\(\\"profiles\\"\\)\\.(insert|upsert|delete)" app lib`, with a positive control on `.update(`), so nothing the app does breaks.',
      'The verify script prints PASS on the local stack; the scripted PostgREST request (fresh local user: PATCH role, DELETE, POST role=admin, is_admin) prints 403, a refusal, a refusal and false; earlier verify scripts that touch profiles (036, 037 and every delete_my_account verify) re-run and print PASS.',
      'Applied to hosted only through the hosted-apply gate, with its probes; after it, the same read-only count of INSERT/DELETE grants for authenticated on profiles prints 0, and the verify script prints PASS on hosted with no row left behind.',
      'A read-only check that no account became admin this way, posted as counts only: profiles with role = \'admin\' on hosted, compared with the admins the owner expects.',
      '`npm run check && npm test` exit 0; the verify script is kept as the regression check.',
    ],
    notes:
      'From the 2026-12-03 audit, job C. Security, so in scope for shared code despite the quiz freeze (docs/decisions/0280). OPS because no product epic owns the profiles table. The reproduction scripts were on a deleted scratch branch; their steps are in the goal and the first acceptance line.',
  },
  {
    key: 'ANON-020',
    title: 'Bug: password sign-in follows next=/\\evil.example to another site',
    milestone: 'M5',
    epic: 'ANON',
    type: 'task',
    rank: 3590,
    dependsOn: [],
    goal:
      'lib/authRedirect.ts:19-21 authDest accepts any value that starts with "/" and not "//". AuthScreen.tsx:321 calls router.push(dest) for every dest other than "/" (:316 sends only "/" through /auth/after-sign-in). Next resolves the href with new URL(href, location.href) (node_modules/next/dist/client/components/app-router-instance.js:219) and does a hard navigation when the origin differs (:231, router-reducer/reducers/navigate-reducer.js:34); URL parsing reads "/\\host" as "//host". The server routes use safeNext (lib/safeNext.ts), which compares origins, and are not affected. ' +
      'Scenario: a link to /login?next=/%5Cevil.example/x; the visitor signs in with a password. Expected: they land on a colloquiz.app page. Actual: authDest returns a path that resolves to https://evil.example/x. ' +
      'Failing output (vitest; safeNext on the same inputs is the control): × resolves "/\\\\evil.example/x" on https://colloquiz.app; × resolves "/\\\\/evil.example"; × resolves "/\\t/evil.example"; AssertionError: expected \'https://evil.example\' to be \'https://colloquiz.app\'; Tests 3 failed | 3 passed (6). ' +
      'Not observed end to end in a browser: the navigation step is cited from Next\'s source. docs/audits/2026-12-03-C.md, C2.',
    acceptance: [
      'A test beside lib/authRedirect.test.ts, shown failing first: for "/\\\\evil.example/x", "/\\\\/evil.example" and "/\\t/evil.example", new URL(authDest(next), "https://colloquiz.app/login").origin is "https://colloquiz.app"; "/courses/x?y=1#z" and "/" are returned unchanged (positive controls).',
      'authDest stays on this origin for those inputs, for example by resolving through the same rule as safeNext; the test passes and is kept.',
      'proxy.ts:135 repeats the same inline check; it is moved onto the shared rule, or the card records with a test why its pathname assignment cannot leave the origin.',
      'A browser check on the local stack: password sign-in at /login?next=/%5Cevil.example/x ends on a colloquiz origin (URL printed); a normal deep next still lands on its lesson.',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'From the 2026-12-03 audit, job C. Only the password path is affected: OAuth and email confirmation pass dest through /auth/callback and /auth/confirm, which use safeNext.',
  },
  // Proposed in OPS-052's closing comment (#363), 2026-12-03.
  {
    key: 'OPS-053',
    title: 'Revoke TRUNCATE from anon and authenticated, and anon\'s table UPDATE on profiles',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3600,
    dependsOn: [],
    goal:
      'Supabase\'s default grants left TRUNCATE to anon and authenticated on public tables. TRUNCATE ignores row-level security. Read-only counts on 2026-12-03 (information_schema.role_table_grants, schema public, privilege TRUNCATE): local anon 21, authenticated 21; hosted anon 22, authenticated 22. Why hosted has one more table was not checked. ' +
      'Separately, anon holds table-level UPDATE on profiles on local and hosted (OPS-052\'s probes printed "anon|…,TRUNCATE,UPDATE"); only RLS stops it, because auth.uid() is NULL for anon. ' +
      'Neither is reachable through PostgREST today (it issues no TRUNCATE, and the profiles policy admits no anon row), so this removes grants nothing should hold rather than closing a live hole. Hypothesis, unverified: no app code, RPC or script relies on either grant.',
    acceptance: [
      'Every TRUNCATE in app/, lib/, scripts/, e2e/ and supabase/ is listed (`rg -n -i "truncate" app lib scripts e2e supabase`), and every SECURITY INVOKER function that truncates; any that runs as anon or authenticated is named before the migration is written.',
      'A verify script, shown to print FAIL first on the local stack: as anon and as authenticated, TRUNCATE on profiles and on one other public table is refused (42501) and the row counts are unchanged; anon UPDATE on profiles is refused; an authenticated allow-listed profiles UPDATE (city) still succeeds (positive control). One PASS line, ends in ROLLBACK.',
      'A new migration revokes TRUNCATE on every public table from anon and authenticated, and table UPDATE on profiles from anon. It also makes tables created later lose it, e.g. through ALTER DEFAULT PRIVILEGES, or the card records why it does not. The verify script prints PASS locally, and earlier verify scripts re-run and print PASS.',
      'Applied to hosted only through the hosted-apply gate; after it, the same read-only TRUNCATE count prints 0 for anon and authenticated on local and hosted, and the verify script prints PASS on hosted with no row left.',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'From OPS-052 (#363), "Proposed new cards"; kept out of that card as scope growth (docs/decisions/0282, "Left out"). Security hygiene, so in scope for shared tables despite the quiz freeze (docs/decisions/0280).',
  },
  {
    key: 'OPS-054',
    title: '082\'s verify script fails on current data: its seat-backfill check is a one-time check',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3610,
    dependsOn: [],
    goal:
      'supabase/verify/082_author_seats.sql:106-110 asserts that every non-deleted course_editors holder it did not seed holds an author seat, as evidence that 082\'s backfill ran. That holds only at the moment 082 was applied: an editor added later without a seat makes it fail, and the script stops there, so none of its later assertions (seats, delete_my_account) run. ' +
      'Failing output on the local stack, 2026-12-03 (OPS-052, #363): "TCH-007 FAIL: backfill: every existing editor holds a seat (got 1, want 0)", the same with migration 119 present or reverted. The holder is a local example.com account created 2026-11-29. A copy with only that assertion neutralised printed "TCH-007 PASS: 082 full protocol". ' +
      'Hypothesis, unverified: an editor without a seat is a legitimate state after 082 (an admin can add any account as an editor, docs/decisions/0227 "Someone else"), so the assertion is wrong, not the data. Not checked on hosted.',
    acceptance: [
      'Whether a course_editors holder without a seat is a legitimate state today is settled from the source (the routes and RPCs that write course_editors since 082), with file:line pointers, before the script is changed.',
      'If legitimate: the assertion checks only what the backfill could have made (for example, editors whose grant predates 082\'s seat rows), or moves out of the verify script into the decision record as a one-time check, with the reason in a comment. If not legitimate: the card stops and proposes the data or code fix instead.',
      'The empty-set guard stays: the script still fails if there is nothing to check.',
      '082 prints "TCH-007 PASS" on the current local stack without seeding a seat for the example.com holder, and still prints FAIL when a seat row the backfill made is deleted inside its transaction (negative control).',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'From OPS-052 (#363), "Surprises" and "Proposed new cards". Test-only unless the first acceptance line finds a real gap.',
  },
  // Ad hoc, owner, 2026-12-04: a dev-server log of a lesson_opens check violation.
  {
    key: 'OPS-055',
    title: 'record_lesson_open never writes an earlier last_opened_at (migration 121)',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3620,
    dependsOn: [],
    goal:
      'A signed-in learner\'s first open of a lesson logged "new row for relation \\"lesson_opens\\" violates check constraint \\"lesson_opens_check\\"" from recordLessonOpen (lib/lessonPlayer/lessonOpen.ts). ' +
      'record_lesson_open (056, its only definition) upserts with DO UPDATE SET last_opened_at = NOW(), and NOW() is the transaction\'s start time: of two overlapping calls on a new lesson, the one that started first can take the conflict branch after the other inserted the row, and writes last_opened_at < first_opened_at. ' +
      'Reproduced on the local stack on 2026-12-04 with two psql sessions. Nothing is lost (the other call records the open); the player only logs the error.',
    acceptance: [
      'A migration re-emits record_lesson_open from 056 with only the conflict branch changed to GREATEST(lesson_opens.last_opened_at, NOW()), keeping SECURITY DEFINER, search_path and the REVOKE/GRANT; no table change; re-applying it is shown safe.',
      'A verify script shows the race case (a stored row newer than the call\'s NOW()) failing with 23514 against 056\'s body and passing after; a second call moves last_opened_at forward; anonymous and unreadable callers are refused beside positive controls; seeded rows, one PASS line, ends in ROLLBACK.',
      'The real two-session race on the local stack commits both calls after the migration, and the verify scripts that seed lesson_opens (068, 107, 112) still print PASS.',
      'Applied to hosted only through the hosted-apply gate; the verify script prints PASS on hosted with no seeded row left, and CLAUDE.md\'s "Latest applied" line is updated.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Decision: docs/decisions/0286.',
  },
  // Proposed in docs/decisions/0288 ("Proposed card"), owner asked for it 2026-12-04.
  {
    key: 'PLAY-023',
    title: 'Phone: a swipe that starts on a drag chip scrolls the page',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3630,
    dependsOn: [],
    goal:
      'useLessonPlayerSensors (app/components/lesson-player/practice/useLessonPlayerSensors.ts) says the TouchSensor\'s 200 ms hold lets a normal swipe scroll the page and only a press-and-hold drags. ' +
      'Measured on 2026-12-04 (scripts/drag-gaps-remove-local-run.ts, Chromium Pixel 7 at 360, docs/decisions/0288 "Measured"): a 60px swipe up in 6 steps of 16 ms with no hold, starting on a placed word in a drag-gaps exercise, ' +
      'was captured by the PointerSensor ("pointerdown → PointerSensor"), moved the word from gap 5 to gap 4, sent gap 4\'s word to the bank, and did not scroll the page (scrollY 276 -> 276). ' +
      'Every touch press in that run was captured by the PointerSensor (distance 5), not the TouchSensor. Hypothesis, unverified: the same happens on bank chips, ordering handles and matching chips (same hook, `touch-action: none`), and it predates 0288 (not re-measured on the old code); WebKit was not driven (e2e/touchDrag.ts).',
    acceptance: [
      'The swipe is reproduced before any change, in chromium-pixel at 360, on a placed drag-gaps word, a bank chip, an ordering handle and a matching chip, with what each did printed (placements, captured sensor, scrollY); the cause is re-derived from @dnd-kit/core\'s source with a pointer, not assumed from this card.',
      'After the change, the same 60px swipe without a hold scrolls the page and leaves every placement unchanged on all four, while a 300 ms hold then a move still drags (positive control), and a mouse drag past 5px on a desktop still drags.',
      'A quick tap on a placed drag-gaps word still removes it (0288), and the click after a drag is still swallowed (SlotsRenderer.test.tsx).',
      'WebKit: what can be driven is driven (taps); what cannot is written down as not measured, with the reason.',
      'Measured at 360px (`npm run viewport360`) on a lesson with each exercise type; a docs/ui-decisions.md entry and a decision file.',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'From docs/decisions/0288 ("Proposed card"); kept out of that change as scope growth. The sensor hook is shared by ordering, matching and drag gaps (docs/decisions/0032, 0040), so a change reaches all three.',
  },

  // ------------------------------------------------------------ lava.top ---
  // From the "lava.top integration plan — technical (internal)" doc
  // (https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8, "Proposed board cards"),
  // 2026-12-07. Owner put them in M4. PAY-002 (pricing) is the plan's second
  // card and already exists; it is not edited here. Phase 1 (manual sales) needs
  // no card: it uses PAY-001's link and the existing grant and invite flows.
  {
    key: 'PAY-003',
    title: 'Decision: adopt lava.top as the payment rail',
    milestone: 'M4',
    epic: 'PAY',
    type: 'decision',
    rank: 4320,
    dependsOn: [],
    goal:
      'docs/handoff.md "Payments" leaves the Russia-resident gap deliberately unsolved and parks a merchant of record (Polar or Paddle) for self-serve sales. ' +
      'The lava.top plan (technical doc, "Scope and working assumptions" and decision D1) proposes lava.top instead: buyers pay in RUB (Russian cards, SBP) or EUR/USD (foreign cards, PayPal, wallets), the app opens the course from a confirmed payment, and proceeds are withdrawn in USDT. ' +
      'lava.top is a payment agent, not a merchant of record (assumption, to be confirmed in OPS-056), so the seller keeps the tax and consumer-law duties. This reverses a written rule, so it is the owner\'s decision.',
    acceptance: [
      'The options are laid out with evidence: lava.top as planned; the parked merchant of record; staying with payment outside the app (handoff "First paid course"). For each: who can pay (Russia-resident buyers included or not), who carries VAT, fees, and payout route to a Serbian seller.',
      'The owner\'s call (D1) is recorded in docs/decisions/NNNN-lava-payments.md, and docs/handoff.md "Payments" is updated in the same commit.',
      'Buyer-side crypto stays out of scope, stated as such (the plan found no lava.top page offering it; UNCONFIRMED until OPS-056 Q9).',
    ],
    notes: 'A decision card: it returns to chat (CLAUDE.md). Plan doc: https://claude.ai/artifact/SitXA7of8fnreBNzuYfsH8 (D1).',
  },
  {
    key: 'OPS-056',
    title: 'lava.top account set up and Phase 0 questions answered in writing',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 4330,
    dependsOn: ['PAY-003'],
    goal:
      'Phase 0 of the lava.top plan: open the creator account under the legal seller, pass KYC, and get lava support\'s written answers (Telegram @lava_sup_bot, support@lava.top) to the plan\'s nine questions. ' +
      'Three can stop the plan: Q1 (can a Serbian resident register, pass KYC and withdraw USDT), Q2 (blocked buyer countries) and Q3 (payout timing: "same day, up to 5 working days" on the help page vs "15 business days" in the terms). ' +
      'Q4-Q9: an order reference echoed in the webhook, a refund API, a test mode, current webhook source IPs, a webhook secret or signature, and whether buyers can pay in crypto. Owner work: a session cannot register an account or pass KYC.',
    acceptance: [
      'Q1 to Q9 each have a written answer from lava, kept (quoted, with date and channel) in the PAY-003 decision file; a "no" to Q1 stops the plan and is reported, not worked around.',
      'Creator account registered under the seller that invoices and pays tax; KYC passed; 2FA on.',
      'One product per paid course in the lava cabinet, with offers in EUR and USD at the prices PAY-002 set (no rouble offer: docs/decisions/0293).',
      'An API key created and stored only as a Vercel secret (LAVA_API_KEY); never printed, committed or pasted into a comment.',
      'The full API reference (https://gate.lava.top/docs) read signed in, and the invoice, read-back and webhook fields the plan marks UNCONFIRMED written down in the decision file.',
    ],
    notes: 'Plan doc "Phase 0". KYC is asked after at least 3 real sales and takes up to 7 working days (lava help, per the plan).',
  },
  {
    key: 'OPS-057',
    title: 'Decision: adviser review of VAT, USDT and the withdrawal right before the first lava sale',
    milestone: 'M4',
    epic: 'OPS',
    type: 'decision',
    rank: 4340,
    dependsOn: ['PAY-003'],
    goal:
      'With a payment agent instead of a merchant of record, the seller carries tax and consumer-law duties (plan doc, "Legal, tax and docs changes", decision D6). ' +
      'Open questions, assumptions not findings: EU VAT on digital services sold to EU consumers by a non-EU seller (likely non-Union OSS from the first euro); Serbian tax on sales through a Cyprus agent and on USDT received; whether Serbia\'s digital-asset law lets the business hold USDT itself; the EU 14-day withdrawal right for digital content and the consent wording at checkout.',
    acceptance: [
      'Each question has the adviser\'s answer, recorded (D6) in the lava decision file, with who answered and when; anything unanswered is listed as open.',
      'The checkout consent wording for EU buyers (access starts now, so the withdrawal right ends once the course is opened) is supplied, in EN and RU.',
      'How USDT is held and converted (own wallet or a licensed provider) is decided, and the bookkeeping routine in the plan ("Payouts in USDT and bookkeeping") is confirmed or corrected.',
    ],
    notes: 'A decision card: the owner and an adviser decide; it blocks the first real sale (OPS-058), not the build.',
  },
  {
    key: 'PAY-004',
    title: 'Payments schema: course offers, orders, webhook events and their service-role functions',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4350,
    dependsOn: ['OPS-056'],
    goal:
      'Plan doc "Data model and migration": one migration adds course_offers (public read of the active price per course and currency), payment_orders (the buyer reads only their own rows) and payment_events (no grants), and four SECURITY DEFINER functions granted to service_role only: create_payment_order, attach_lava_invoice, record_lava_payment, record_lava_reversal. ' +
      'course_entitlements stays the only thing access reads: its source CHECK already allows \'purchase\' and source_ref (041) takes the order id, and _lesson_access_at already requires revoked_at IS NULL (058). ' +
      'Order status: created -> pending -> paid, or failed / cancelled; paid -> refunded, partially_refunded or charged_back; transitions checked in SQL, an out-of-order event stored and applied when it becomes valid. Refund and chargeback effect on access per D5 (recommended: both set revoked_at). Schema change: stop and ask at the plan.',
    acceptance: [
      'A migration (next free number, re-derived) adds the three tables and four functions as in the plan; nothing granted to anon or authenticated beyond the two reads; record_lava_payment refuses an amount or currency that does not match the order, and turns an existing teacher grant row into a purchase so "Close access" (087) cannot remove it.',
      'delete_my_account is re-emitted from its latest body: it nulls payment_orders.user_id and the receipt email and keeps amount, currency and dates; lib/accountExport.ts gains the user\'s orders, with a test.',
      'supabase/verify/NNN_lava_payments.sql (seeds in a transaction, ends in ROLLBACK, positive control beside every denial) shows: a learner cannot write any of the three tables and reads only their own order; a payment opens a paid lesson in course_lesson_states that was closed before; a duplicate payment leaves one entitlement; a mismatched amount opens nothing; a reversal revokes only the entitlement its order created; a refund before its payment is applied once the payment lands; deletion keeps the order\'s amount and dates. One PASS line.',
      'Every earlier verify script for a re-emitted function or touched table prints PASS again (incl. 119_profiles_no_reinsert); re-applying the migration is shown safe.',
      'Applied to hosted only through the hosted-apply gate; the verify script prints PASS there with no seeded row left; CLAUDE.md "Latest applied" updated.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Full protocol: entitlement and payments. Plan doc "Verification protocol" lists the SQL checks.',
  },
  {
    key: 'PAY-005',
    title: 'lava client and webhook route: a course opens only after the invoice is read back',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4360,
    dependsOn: ['PAY-004'],
    goal:
      'Plan doc "Webhook handling in detail": lava\'s webhooks carry no signature, so the route app/api/payments/lava/webhook/route.ts (Node runtime, POST, no session) checks a shared secret (X-Api-Key or Basic, per OPS-056 Q8) against LAVA_WEBHOOK_SECRET in constant time, stores the delivery with a dedupe key, and for payment.success reads the invoice back from lava with LAVA_API_KEY before calling record_lava_payment. ' +
      'Pure modules: lib/payments/lava/webhook.ts parses both published payload shapes (flat camelCase payment events; wrapped snake_case refund.success and chargeback.initiated), lib/payments/lava/client.ts builds invoice requests and reads responses. lava retries up to 20 times and does not keep order, so the route answers 2xx within 10 seconds. Ships behind PAYMENTS_MODE, off unless set to on (the COURSE_IMPORT_MODE pattern).',
    acceptance: [
      'A forged delivery (wrong or missing secret) gets 401 and stores nothing; a positive control with the right secret is stored.',
      'A duplicate delivery returns 200 and changes nothing; an out-of-order refund is stored and applied once its payment lands; a payment.success whose read-back says unpaid, or whose amount or currency differ, opens nothing.',
      'refund.success and chargeback.initiated call record_lava_reversal; payment.failed marks the order failed; unknown events are stored and ignored.',
      'Vitest covers both payload shapes, the dedupe key, unknown events and the client against recorded fixtures; field names the plan marks UNCONFIRMED are taken from OPS-056\'s written answers, not guessed.',
      'Secrets live only in Vercel env and the server; none reaches the browser or a log line.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PAY-006',
    title: 'Checkout and return pages on the English surface',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4370,
    dependsOn: ['PAY-005'],
    goal:
      'Plan doc "Checkout UX on the English surface": a signed-in buyer (signed out goes to /login?next=) opens /courses/[courseSlug]/buy (EN/RU with the saved choice, paper look) from the course hero or the paid-lesson card, picks EUR or USD (card, PayPal, Apple Pay; no rouble option, docs/decisions/0293), confirms a receipt email (required for a Telegram account with no email) and, for EU buyers, the consent line from OPS-057. ' +
      'A form POST to /api/payments/lava/checkout creates the order and the lava invoice, stores the invoice id, and 303s to lava. The return page /courses/[courseSlug]/purchase?order=<id> reads the buyer\'s own order from our database (paid / pending / failed or cancelled), never lava\'s redirect status. Entry points are plain links, so no route\'s client JS grows.',
    acceptance: [
      'npm run e2e against a local stub of lava\'s API (invoice, read-back, webhook sender): buy, pay, return, open the lesson; refund, lose access; at 360px in WebKit and Chromium.',
      'npm run viewport360 on the checkout and return pages in every state, EN and RU, with scrollWidth/innerWidth printed.',
      'npm run budget:local before and after: the course page and the free lesson stay within their budgets; new routes get budget rows.',
      'lava\'s checkout origin added to form-action in the report-only CSP (next.config.ts) once the first invoice shows it.',
      'The checkout page in the Instagram and Telegram in-app browsers is tested on a device, or written down as not measured; where it fails, the existing in-app notice (lib/inAppBrowser.ts) shows.',
      'docs/ui-decisions.md entries for the checkout and return pages; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PAY-007',
    title: 'lava reconcile cron and Studio Sales page',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4380,
    dependsOn: ['PAY-005'],
    goal:
      'Plan doc "Webhook handling" and "Checkout UX": a daily cron, app/api/cron/lava-reconcile (the voice-analysis-sweep pattern), reads back every order still pending after one hour and every order paid in the last 7 days, applies what lava reports and logs any mismatch, so a lost webhook only delays access. ' +
      'Studio, admin only: a Sales page (orders with status, course, amount, date, buyer) and a per-course price editor writing course_offers; a linked learner\'s Course access shows "Purchased".',
    acceptance: [
      'A payment whose webhook was never delivered is applied by the cron run (local stub), and a second run changes nothing; a mismatch is logged and opens nothing.',
      'The Sales page lists every order for an admin and is Studio\'s 404 for anyone else; the price editor writes course_offers through a server route, refused for a non-admin.',
      'Measured at 360px (`npm run viewport360`) with orders in each status; docs/ui-decisions.md entry.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'OPS-058',
    title: 'lava payments: legal revision, live pilot and go-live',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 4390,
    dependsOn: ['PAY-002', 'OPS-056', 'OPS-057', 'PAY-004', 'PAY-005', 'PAY-006', 'PAY-007'],
    goal:
      'Plan doc "Legal, tax and docs changes" and "Verification protocol": before PAYMENTS_MODE goes on in production, the legal pages say what a sale is and what goes to lava, and a live pilot proves the path with real money. Same shape as the voice-analysis go-live (OPS-026, OPS-027).',
    acceptance: [
      'docs/release/legal/subprocessors.md adds LAVALANE LTD (Cyprus) and the processors it names; privacy-policy.md says what goes to lava, why and how long orders are kept; terms-of-service.md gains sale terms, prices, refunds and the withdrawal right, with the terms version bumped (npm run check guards it).',
      'Live pilot: one hidden test course bought by the owner in EUR and in USD with real cards, then refunded from the cabinet; each webhook recorded as it arrived, and the time from payment to access printed.',
      'PAYMENTS_MODE set to on in production by the owner, and its state recorded.',
      'docs/handoff.md "Payments" describes what is live.',
    ],
    notes: 'Production switch and real payments: the owner does them; a session prepares and records.',
  },
  // Proposed in PAY-003's closing comment (#369), 2026-12-07; the owner asked
  // for one card, done after the main lava work.
  {
    key: 'OPS-059',
    title: 'lava.top: clear the Patreon, Polar, Paddle and rouble remainders, legal documents included',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 4400,
    dependsOn: ['OPS-058'],
    goal:
      'docs/decisions/0293 made lava.top the only payment rail, in EUR and USD: Paddle, Polar and Patreon left scope, and roubles are a future option, not offered. ' +
      'Text written before it still names Patreon as how courses are sold. Once the main lava work is done, everything still current says lava, EUR and USD.',
    acceptance: [
      'docs/release/legal/terms-of-service.md says paid courses are sold through lava.top (no "Patreon or a similar platform"), with the terms version bumped if OPS-058 has not already changed that text (npm run check guards it); privacy-policy.md and subprocessors.md name no Patreon, Polar or Paddle.',
      'docs/release/teacher-terms-draft.md: its Patreon example is replaced or made provider-neutral (a teacher\'s own payments stay the teacher\'s, 0170).',
      'Studio\'s "How to join (link)" hint (app/(studio)/studio/courses/[id]/CourseFormatSection.tsx) names a lava.top product page, not Patreon; the Studio Guide article is updated in the same commit if it quotes the hint.',
      'A printed `rg -n -i "patreon|paddle|polar\\b|\\bRUB\\b|rouble"` over app, lib, docs, prompts and scripts lists only records of the decision (docs/decisions/**, docs/handoff.md saying they are out of scope or a future option, the PAY-003 and OPS-059 card text, and the "no rouble" pointers to 0293 in OPS-056 and PAY-006), each hit accounted for in the evidence comment.',
      '`npm run check` exits 0.',
    ],
    notes: 'Decision records (0093, 0095, 0141, 0170) are history and are not rewritten. The rouble lines in OPS-056, OPS-057, PAY-006 and OPS-058 were dropped on 2026-12-07 (owner), before this card.',
  },

  // ------------------------------------------------ partner notes, Dec 2026 ---
  // From the notes doc "В 1м уроке появилась кнопка day 1 feedback, а во 2м нет"
  // (https://docs.google.com/document/d/1hpJ3LBWJd6hnKu1ESn9zN8ZccdDrmIAFmltdQ6h7dtU),
  // read 2026-12-08: eight numbered notes with screenshots, one card each (owner).
  // The causes in the goals were read from the code on 2026-12-08, not reproduced
  // in a browser, so each card reproduces first. Ranked between PLAY-023 and the
  // lava cards, which wait on OPS-056's answers; the owner may re-rank.
  {
    key: 'VOICE-022',
    title: 'AI feedback: new disclaimer and notebook line wording',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3640,
    dependsOn: [],
    goal:
      'Notes doc, point 6. The disclaimer under every AI feedback (lib/alliengll/voiceAnalysisCopy.ts:10, "Made automatically from a transcript of your recording. It can be wrong. It is not a grade.") becomes "This feedback is made by AI from your recording. It can make mistakes. It is not a grade." ' +
      'The line under a finished feedback (lib/alliengll/notebookLinkCopy.ts:8, "The phrases you used and the fix are saved in your notebook." followed by "Open notebook") becomes just "Open notebook ›" or "Saved to your notebook ✓"; the doc offers both.',
    acceptance: [
      'The owner picks one of the two notebook lines, recorded in the evidence comment.',
      'voiceAnalysisCopy.disclaimer and notebookLinkCopy.afterFeedback carry the new text; app/(english)/my/myCopy.ts:171 (aiLead, the same sentence for several recordings) and notebookLinkCopy.afterCourse are aligned with it, or left as they are with the reason written down.',
      'Every test that asserts the old strings is updated, and a printed `rg "Made automatically from a transcript" app lib` shows nothing left except what the previous line kept on purpose.',
      'The new disclaimer still agrees with docs/release/legal/terms-of-service.md (line 87) and privacy-policy.md (line 497): made by AI, can be wrong, not a grade. If it does not, stop: that is a legal revision.',
      'A docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PLAY-026',
    title: 'Sort into groups: a placed statement gets a violet frame',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3650,
    dependsOn: [],
    goal:
      'Notes doc, point 8, with a screenshot of a sort exercise ("Who or what was it: Zoe, the DJ or the dog?"): statements already placed in a group look the same as those still in the pool, so they are hard to see; the doc asks for a violet frame on them, as matching already has. ' +
      'In app/components/lesson-player/practice/BucketRenderer.tsx (lines 357-361) a statement chip has the same `border` in a group and in the pool, and only the selected one gets `border-brand bg-brand-subtle`. Matching slots already have a filled state before Check (docs/decisions/0258: `border-brand bg-brand-subtle/40`).',
    acceptance: [
      'Before Check, a statement inside a group shows the matching slot\'s filled look (border-brand bg-brand-subtle/40); one in the pool keeps today\'s look; the selected statement stays distinct from a placed one (a ring, as 0258 gives a selected slot), and the difference is not carried by colour alone.',
      'After Check, the right/wrong borders and marks are as today.',
      'Measured at 360px (`npm run viewport360` on a lesson with a sort exercise) and 1280px, light and dark, with the computed border and fill printed for pool, placed, selected and checked, and scrollWidth/innerWidth printed.',
      'The BucketRenderer jsdom test covers the placed state; a docs/ui-decisions.md entry.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PLAY-024',
    title: 'A finished lesson reads as finished: theory chapters and the strip\'s score',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3660,
    dependsOn: [],
    goal:
      'Notes doc, point 4, with two screenshots. (1) "I did the whole lesson, but the parts with no exercises are not counted, so the lesson\'s progress is not full": the contents panel reads "In this lesson 14/14" while every chapter with no exercise (Before we start, Shadowing, Say it from memory, What about you?, Back to the start, What can you do now?) keeps an empty circle. ' +
      'Cause read from the code: a chapter is drawn done only when `ch.total > 0 && ch.answered === ch.total` (app/components/lesson-player/LessonContents.tsx:239), and docs/decisions/0270 says not to draw a theory-only chapter as done without data that it was read. ' +
      '(2) "10 percent, but the bar is full": once every exercise is answered, the strip swaps "answered/total" for the lesson score beside a full bar (app/(english)/courses/[courseSlug]/[lessonSlug]/LessonProgressStrip.tsx:75), so a score reads as progress. Whether 10% was the real score or a fault in how it is computed (for example the earlier-visit merge, PLAY-019, 0210) is not known.',
    acceptance: [
      'The 10% is re-derived from the stored attempts it came from (or a local reproduction with the same answers): the real score, or a fault with its cause cited. A fault is fixed here, with a test.',
      'A "done" signal for a chapter with no exercises is chosen and recorded in a decision file revising 0270 (options: the learner scrolled past the chapter\'s end, stored per lesson version like alliengll.opens.v1; a voice or writing task in it was sent; the whole lesson is complete). Lesson completion itself (0143) does not change.',
      'After the last answer the strip keeps the answered count beside the bar, and the score is shown labelled as a score (in the strip or the completion card), never as a bare percentage beside the bar.',
      'Measured at 360px and 1280px (`npm run viewport360`) on a lesson with theory-only chapters, before and after finishing it; `npm run budget:local` before and after (the free lesson is near its limit).',
      'docs/ui-decisions.md entries revising the 0270 sidebar entry and the 0079 D5 strip; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PLAY-025',
    title: 'Answers stay when a learner comes back to a lesson, and "Retake lesson" starts it again',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3670,
    dependsOn: [],
    goal:
      'Notes doc, point 5: "I finished the lesson, went back, and the exercises were reset. They should be kept, with a Retake lesson button for anyone who wants to start again." ' +
      'A returning learner sees empty inputs by decision: 0088 did not choose restoring the answers (option B), and 0210 repeats "do not restore answers into the inputs without redoing 0088". The answers are already stored: each attempt keeps its `response` in the item type\'s own shape, in the browser (lib/lessonPlayer/attemptStore.ts:33-36, PROG-005) and on the server (lesson_attempts).',
    acceptance: [
      'A decision file revises 0088 and 0210: which attempt is restored (the latest or the best), signed in and signed out, and what a restored exercise shows (checked, with its marks and "Why?").',
      'Coming back to a lesson on the same version shows every answered exercise with its answer restored and checked, for every item type (selection, selection_grid, ordering, matching incl. sort, slots typed and drag); an answer from another version is not restored (0210 Decision 3), and an unreadable stored response leaves that exercise empty instead of failing the lesson.',
      '"Retake lesson" (on the completion card, and wherever else the decision puts it) clears the page for a new attempt; the best score shown on the course page, the strip and /my never goes down (docs/handoff.md, "Display the best score, always"); voice and writing tasks are untouched.',
      'Tests: a pure restore function per item type under lib/, with a stored response from each renderer as its fixture; an e2e at 360px in WebKit and Chromium for leave-and-return and for Retake.',
      'Measured at 360px (`npm run viewport360`) and `npm run budget:local` before and after; a docs/ui-decisions.md entry.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Reverses a recorded decision (0088): the plan stops for the owner. No schema change is expected; if one turns out to be needed, stop and ask.',
  },
  {
    key: 'PROG-025',
    title: 'Notebook: a fix keeps why it was a mistake',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3680,
    dependsOn: [],
    goal:
      'Notes doc, point 3: "The notebook does not keep the explanation of the mistake; better if you could tap and open why it is a mistake, as in the feedback." ' +
      'A fix row stores only what was said and the correction: notebook_entries has no explanation column, and its shape check for a fix is `quote IS NOT NULL AND correction IS NOT NULL` (supabase/migrations/112_notebook.sql:63). The analysis has the explanation (the error\'s `explanation`, which 112 already reads at line 253). ' +
      'The privacy policy describes the copy as "one correction per recording (what you said and a better way to say it)" (docs/release/legal/privacy-policy.md:133), so keeping more needs a legal revision.',
    acceptance: [
      'A migration (next free number, re-derived) adds a nullable, length-capped explanation to fix rows and re-emits the copy functions from their latest bodies (112, 115) so new fixes carry it; the shape check still refuses an explanation on any other kind.',
      'Existing fix rows: a backfill from the stored analyses is its own file and is applied only on the owner\'s word (an UPDATE of existing rows fails the hosted gate\'s item 4); without it an old row simply has no explanation.',
      'On /my/notebook a fix with an explanation opens it in place (a native disclosure, no client JS), like "Why?" in the feedback; a fix without one shows as today. Hiding an analysis still removes its copied fix, explanation included (privacy-policy.md line 296).',
      'Decided and recorded: whether the linked teacher\'s view (PROG-020) and the .txt download (PROG-019) include it; lib/accountExport.ts carries it, with a test.',
      'privacy-policy.md line 133 and its retention row revised before the migration reaches hosted (the OPS-043 precedent); a verify script with a positive control beside every denial; measured at 360px (`npm run viewport360`) open and closed, EN and RU.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change and a legal revision: stop and ask at the plan.',
  },
  {
    key: 'VOICE-020',
    title: 'AI feedback: later lessons\' recordings compared with Day 1',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3690,
    dependsOn: [],
    goal:
      'Notes doc, point 1, with two screenshots: lesson 1\'s AI feedback has the "Day 1 feedback" disclosure and "Then and now", lesson 2\'s has neither. ' +
      'Cause read from the code: the disclosure is drawn only when the take has a baseline (app/components/lesson-player/blocks/analysis/AnalysisResult.tsx:246); the status route reads one only for a take linked to an earlier take (lib/voice/analysis/status.ts:71-75); only an interim or after task is compared (lib/voice/analysis/request.ts:43, chooseInstruction); and a course has at most one before, one interim and one after task (lib/lessons/taskBlocks.ts:21-24, enforced in lib/lessons/voiceCompare.ts). ' +
      'Hypothesis, unverified: lesson 2\'s task on that course has no compare slot, so it gets a first analysis. The mockups in VOICE-023 ("Day 2 · Big step up from Day 1!") show each day compared with Day 1.',
    acceptance: [
      'The course in the screenshots is identified and its lesson 2 task\'s slot printed (from a local copy, or a hosted select the owner allows), confirming or refuting the hypothesis.',
      'Options laid out with the cost per take and what each changes: every voice task after the before task is compared with it; an author toggle "Compare with Day 1" per task; more than one interim allowed. The owner\'s call is recorded in a decision file revising 0156 Decision 10 and 0229.',
      'The chosen rule is built: the lesson document schema and the publish check (voiceCompare.ts), the instruction choice and the baseline read; the label is not a fixed "Day 1 feedback" where the before take is not on day 1.',
      'Any new or changed instruction is benched with a real key and signed off by the owner before it goes live (the 0261 precedent); Studio\'s voice task form and its Studio Guide article change in the same commit.',
      'Measured at 360px (`npm run viewport360`) on a lesson 2 take with its comparison; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: 'Changes the compare-slot rule and the AI instructions: stop and ask at the plan.',
  },
  {
    key: 'VOICE-021',
    title: 'AI feedback: an EN/RU switch that translates the explanations only',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3700,
    dependsOn: [],
    goal:
      'Notes doc, point 2: add a Russian translation to the AI feedback, with a switch at the top, translating only the explanations, not the learner\'s own phrases or the improvements. The mockups in VOICE-023 put an EN | RU switch in the feedback header. ' +
      'Today the analysis is English model output (docs/decisions/0156 Decision 5) and the lesson chrome is English (0080 Decision 5); AnalysisResult\'s `lang` prop only changes the offer box (voiceOfferCopy).',
    acceptance: [
      'Options laid out with the cost and delay per take: the instruction writes each explanation field in both languages in one call (a wider stored result, a new prompt version, a bench); a second call translates on the first tap of RU (usage ledger, a cap, a stored translation); the analysis is written in the saved EN/RU choice with no switch. The owner\'s call is recorded in a decision file revising 0156 Decision 5.',
      'Which fields translate is listed one by one: quotes, corrections, expressions and the transcript stay English; summaries, explanations, "how it sounds", goals and next steps follow the switch. Whether the feedback view\'s own labels follow it too is part of the decision (0080 Decision 5).',
      'The switch sits at the top of the feedback, starts at the saved EN/RU choice, and changes nothing else on the page.',
      'What the notebook copies (the summary, and the fix explanation if PROG-025 has landed) and what Studio shows an author are decided and recorded.',
      'Any instruction change is benched with a real key and signed off by the owner; measured at 360px (`npm run viewport360`) in EN and RU; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: 'Likely a change to the stored result and a new model call: stop and ask at the plan.',
  },
  {
    key: 'VOICE-023',
    title: "AI feedback: a visual refresh from the partner's mockups",
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3710,
    dependsOn: [],
    goal:
      'Notes doc, point 7: "make the design a little more visual and student friendly", with four mockups: (1) lesson 1 before the start ("Good start! Your message is clear"), (2) the end of the free first lesson ("Big step up from Day 1!"), (3) a very short answer that does not really do the task ("Good start! Now finish the story"), (4) the course\'s final feedback ("You can talk about the past now!"). ' +
      'The mockups refresh the feedback as it is today (AnalysisResult.tsx, VOICE-014, docs/decisions/0189): the same sections from the same stored analysis, made more visual: a headline with an icon, stat tiles, a "One thing to fix" card, the goal, "Then and now", lesson phrases as ticked chips, "Open notebook ›". No new data, no new model output, no new provider.',
    acceptance: [
      'Each mockup element is mapped, in the decision file, to the existing section and stored field it restyles. An element with no stored field behind it (likely: playback of corrections, the task-step checklist, "What you can do now", "Try it now") is listed as left out, not built and not carded.',
      'The refresh is built for the first, interim, final and course-complete views, and in Studio\'s read-only use of the same component; the stored result, the validator and the instructions are unchanged.',
      'Conflicts with recorded decisions go to the owner, each named: mockup 3 against 0262 Decision 1 (no praise, counts or marks on an off-task take; say whether it is the off_task card or `partly`), and the coloured count tiles against 0189 ("no colour judges them").',
      'Tokens only, no new colours; measured at 360px and 1280px, light and dark (`npm run viewport360`); `npm run budget:local` before and after; a docs/ui-decisions.md entry superseding the VOICE-014 one; `npm run check && npm test` exit 0.',
    ],
    notes: 'A visual change to an existing surface: the plan stops for the owner. Not in scope: the EN/RU switch in the mockups\' header (VOICE-021) and comparing later lessons with Day 1 (VOICE-020, parked).',
  },
  {
    key: 'PROG-026',
    title: 'Listening counts: a lesson with audio is complete once its clips are heard',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 3720,
    dependsOn: [],
    goal:
      'Owner, 2026-12-11: audio is the most important part of a lesson, so a lesson is not done without it, and a lesson with no quizzes is done once its audio is heard (Stepik, Coursera). ' +
      'Today lesson_completion() (075) ignores audio: a lesson with exercises completes on the answers alone, one with none on a lesson_opens row (0143). Decision 0310 sets the new rule.',
    acceptance: [
      'A migration (next free number, re-derived) adds lesson_listens (user_id, lesson_version_id, block_id, first_listened_at; primary key on the three) with RLS like lesson_opens, and record_lesson_listen(p_lesson_version_id, p_block_id), idempotent, refusing a block that is not an audio block of that version\'s document.',
      'lesson_completion() is re-emitted from its latest body: a version\'s required blocks are its practice blocks plus its audio theory blocks (from that version\'s own document); a lesson is complete when some version has every required block answered or listened; a lesson with neither is complete on open, as today. exercises_answered and exercises_total keep counting exercises only.',
      'lessons gains published_audio_count, set at publish beside published_item_count and backfilled from the published documents, so the anonymous course page can apply the same rule.',
      'The backfill of listens for learners already complete (0310 Decision 5) is its own file, applied only on the owner\'s word.',
      'Anonymous listens move to the account with the attempts on sign-in (the 0048 claim path); a verify script shows it with a positive control.',
      'privacy-policy.md checked for lesson activity wording; revised before hosted if listening is not covered.',
      'A verify script with a positive control beside every denial; `npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change: stop and ask at the plan. Hosted apply through the gate by the owner.',
  },
  {
    key: 'PLAY-027',
    title: 'A chapter turns done when its audio is heard',
    milestone: 'M4',
    epic: 'PLAY',
    type: 'task',
    rank: 3730,
    dependsOn: ['PROG-026'],
    goal:
      'Owner, 2026-12-11: learners who listened to a chapter\'s audio see no progress when the chapter has no exercises. ' +
      'The sidebar draws such a chapter done only when the lesson is complete, and a lesson with no exercises is never complete in the player (LessonPlayer.tsx progress, 0297 Decision 1). Decision 0310 sets the rule.',
    acceptance: [
      'AudioBlockView reports when a clip counts as listened (0310 Decision 1: played ranges summed from audio.played, the threshold in one named constant with a unit test; a clip under 10 s on ended); no new chunk in the first load of a lesson (a chunk fetched on first play is fine, owner 2026-12-11), `preload="none"` kept.',
      'A listen is stored once per (version, block): signed in through recordLessonListen (lib/lessonPlayer/lessonListen.ts, fail-soft, as record_lesson_open), anonymous through recordAnonListen (lib/lessonPlayer/anonListens.ts, alliengll.listens.v1). PROG-026 owns the store, its upload on sign-in and the claim path; this card only writes to it. A reload keeps the circle.',
      'LessonProgress counts clips: complete = every exercise answered and every clip listened; a lesson with neither is unchanged. The strip and the sidebar counts include clips as steps (0310 Decision 6); a chapter row is done when its exercises are answered and its clips listened.',
      'anonAttemptSummary and withSessionResult follow the same rule (published_audio_count, PROG-026; anonymous listens read with readAnonListens); the course row and the completion card agree with the sidebar.',
      'A "Listened" line under a clip once it counts (0310 Decision 8), in English only, from alliengllCopy.player (lesson chrome is English, 0080 Decision 5; owner 2026-12-11).',
      'Measured on a local scratch course with an audio-only chapter, a mixed lesson and an audio-only lesson: before listening, after a scrub to the end (still not done), after a real listen (done), after a reload; signed in and anonymous; `npm run viewport360` at 360 and 1280; `npm run budget:local` before and after (the free lesson is near its limit).',
      'docs/ui-decisions.md entry revising the 0297 sidebar entry; tests that fail on the old code; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'ANON-021',
    title: 'The sign-up offer after a finished audio-only lesson',
    milestone: 'M4',
    epic: 'ANON',
    type: 'task',
    rank: 4410,
    dependsOn: ['PLAY-027'],
    goal:
      'RegistrationOffer is mounted only after a scored, completed lesson (LessonCompletion.tsx, `score.status === "scored"`; docs/decisions/0311 "Observations for PLAY-027"). ' +
      'An anonymous learner who finishes a lesson with clips and no exercises (complete under 0310 Decision 4) is never offered sign-up, so their listens reach an account only if they later finish a scored lesson.',
    acceptance: [
      'An anonymous learner who completes an audio-only lesson (every clip listened, 0310 Decision 1) sees the registration offer, as after a scored lesson; a lesson not yet complete shows none (positive control beside it).',
      'Signing up from that offer carries the listens through the claim path (0048, migration 126), shown on the local stack.',
      'Measured at 360px; `npm run budget:local` before and after; `npm run check && npm test` exit 0.',
    ],
    notes: 'Cause cited from docs/decisions/0311, "Observations for PLAY-027".',
  },
  {
    key: 'PROG-027',
    title: 'A part-heard audio-only lesson shows as started on the course page',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 4420,
    dependsOn: ['PLAY-027'],
    goal:
      'get_course_attempt_summary (075) returns a lesson only when it is complete or has an exercise answered (docs/decisions/0311 "Observations for PLAY-027"). ' +
      'An audio-only lesson with 1 of 2 clips heard is absent from it, so the course row cannot show it as started; anonAttemptSummary mirrors the server and omits it too (PLAY-027).',
    acceptance: [
      'A lesson with a clip listened and not complete appears in the signed-in summary as started (the function re-emitted from its latest body), and anonAttemptSummary agrees; verify script with a positive control beside every denial.',
      'The course row and pickContinueLesson treat it as started; exercises_answered and exercises_total keep counting exercises only.',
      'Measured at 360px; `npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change (a re-emitted function): stop and ask at the plan. Cause cited from docs/decisions/0311, "Observations for PLAY-027".',
  },

  // ------------------------------------------- production fix, 2026-12-12 ---
  // Reported by the owner with a HAR: the Studio lesson editor failed for an
  // author and an admin. Fixed in 74ce7c6 before the card existed; filed so the
  // fix goes through Verify. Cause and evidence: docs/decisions/0311 "Consequence".
  {
    key: 'AUTH-030',
    title: 'Studio lesson editor and account export fail: PostgREST refuses two embeds (PGRST201)',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 3725,
    dependsOn: [],
    goal:
      'Owner, 2026-12-12: an author and an admin could not open a lesson in the Studio editor; the HAR showed the page segment throwing (digest 2726349548). ' +
      'Migration 126\'s lesson_listens holds FKs to profiles and lesson_versions inside its primary key, so PostgREST reads it as a junction table and refuses the editor\'s bare `profiles(...)` embed from lesson_versions with PGRST201. ' +
      'The same sweep found the account export\'s listens read (PROG-026) embedding `lessons(...)` from lesson_versions, a pair joined both ways since 041, so every export answered 500.',
    acceptance: [
      'listLessonVersions (lib/lessonContentAuthoring.ts) names its FK; on the local stack the bare embed returns PGRST201 and the hinted one 200.',
      'The export\'s listens read (lib/accountExportReads.ts) names its FK; /api/account/export answers 200 with the response shape unchanged, probed with a seeded listen row that is deleted afterwards.',
      'Every table pair with more than one relationship is listed from pg_constraint on the local stack, and no other unhinted embed over one of them remains in lib/ or app/ outside quiz code.',
      'e2e/studioLessonEditor.spec.ts fails before the fix and passes after it, in both phone engines, on a production build against the local stack.',
      'docs/decisions/0311 records the cause and the fix; `npm run check && npm test` exit 0.',
    ],
    notes: 'Code only, no migration: a hint is PostgREST\'s own remedy, and changing lesson_listens\' primary key would be a hosted schema change. Confirmed in production only after the owner pushes.',
  },
  {
    key: 'OPS-060',
    title: 'Embed guard: every PostgREST embed in the code is probed against the local stack',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3630,
    dependsOn: ['AUTH-030'],
    goal:
      'Two embeds broke in production on 2026-12-12 (AUTH-030, docs/decisions/0311 "Consequence"). A migration that adds a table holding two FKs in its primary key, or code that embeds over a pair of tables joined twice, passes tsc, the unit tests (mocked clients) and the verify scripts (SQL only), and fails only when PostgREST reads it. ' +
      'Catch it on the local stack before a migration reaches hosted or code reaches a push.',
    acceptance: [
      'A script run through an npm script lists every `.from("<table>")` … `.select("<columns>")` in lib/ and app/ (quiz code excluded, 0280) whose select embeds another table, and requests each from the local stack\'s PostgREST with `limit=0`; any PGRST2xx fails the run with the file:line, the table and PostgREST\'s hint.',
      'A select the script cannot read statically (a constant, a template, a variable table) is printed as skipped with its file:line, never counted as a pass; the run prints how many embeds it probed, and a run that probes none fails.',
      'It refuses any Supabase URL that is not the local stack, as `npm run seed:local` does, and adds no npm dependency.',
      'Run on 8365699 it fails on lib/lessonContentAuthoring.ts and lib/accountExportReads.ts; run on the commit that closes this card it passes. Both printed outputs are in the evidence comment.',
      'The hosted-apply gate in CLAUDE.md names it for any migration that adds a foreign key (the owner approves the wording at the plan); `npm run check && npm test` exit 0.',
    ],
    notes: 'The pg_constraint query in the AUTH-030 sweep (both directions of every FK, plus junctions whose FKs sit in their primary key) lists the pairs at risk; the script itself asks PostgREST, which is the only judge that matters.',
  },
  {
    key: 'PAY-008',
    title: 'Course deletion names payment orders as a blocker',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4430,
    dependsOn: ['PAY-004'],
    goal:
      'Migration 131 (PAY-004, docs/decisions/0315 "Unchanged, noted") made payment_orders.course_id ON DELETE RESTRICT. course_delete_blockers (latest in 109) already blocks a course with any entitlement, but not one with only unpaid orders (created, pending, failed, cancelled), so delete_course fails on the foreign key (23503) instead of returning a named blocker the Studio dialog can show. ' +
      'Low priority: it can only happen once checkout (PAY-006) writes orders.',
    acceptance: [
      'A migration (next free number, re-derived) re-emits course_delete_blockers from its latest body with an `orders` blocker for any payment_orders row on the course; delete_course is unchanged unless its body must be re-emitted, and then from its latest body.',
      'The Studio delete dialog shows the new blocker in words, with the existing blockers\' copy pattern; a docs/ui-decisions.md entry if the dialog\'s text changes.',
      'supabase/verify/NNN_course_delete_orders.sql (seeds in a transaction, ends in ROLLBACK): a course with only a cancelled order returns `not_deletable` with `orders` and is still there; a positive control, the same course without the order, is deleted. One PASS line.',
      'Every earlier verify script for the re-emitted function prints PASS again (068, 083, 109); applied to hosted only through the hosted-apply gate.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PAY-009',
    title: "lava's checkout origin in the CSP form-action",
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4440,
    dependsOn: ['PAY-006', 'OPS-058'],
    goal:
      'PAY-006 (docs/decisions/0317 Decision 6) sends the buy form\'s POST on with a 303 to lava\'s payment page, which Chrome checks against `form-action \'self\'` in the report-only CSP (next.config.ts). lava\'s checkout origin is unknown until a real invoice exists: lava has no sandbox, so the OPS-058 pilot\'s first invoice is the earliest source. Split from PAY-006\'s one open acceptance line.',
    acceptance: [
      'The origin of the first real invoice\'s `paymentUrl` (OPS-058 pilot) is recorded in 0317 with where it was read, and any further origin lava\'s page redirects to during payment is listed or written down as not seen.',
      'That origin is added to form-action in next.config.ts, replacing the PAY-006 comment there; no other directive changes.',
      'A checkout on production in Chrome reports no form-action violation for the redirect (the report endpoint or the console), or the absence of a report is written down as not measured.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'CNT-021',
    title: 'Reserve the lesson slugs buy and purchase',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 4450,
    dependsOn: ['PAY-006'],
    goal:
      'PAY-006 (docs/decisions/0317 Decision 4) put the checkout and return pages at /courses/[courseSlug]/buy and /purchase. Next\'s static segments win over [lessonSlug], so a lesson slugged `buy` or `purchase` would be unreachable. Hosted had 0 such lessons on 2026-12-14 (control: 293 lessons, 10 one-word slugs). Refuse the two slugs where slugs are made, so it cannot happen.',
    acceptance: [
      'Hosted probed read-only first: the count of lessons slugged buy or purchase is printed (expected 0, with a control count beside it); a non-zero count stops the card.',
      'A migration (next free number, re-derived) refuses the two slugs on lessons (a CHECK, or the slug functions from their latest bodies), and the slug generator (lib/lessonSlug.ts and its SQL counterpart) never produces them, e.g. by a suffix; any re-emitted function is emitted from its latest body.',
      'supabase/verify/NNN_reserved_lesson_slugs.sql (in a transaction, ends in ROLLBACK): creating or renaming a lesson to `buy` or `purchase` is refused; a positive control, `buying`, is accepted. One PASS line; earlier verify scripts for any re-emitted function print PASS again.',
      'Vitest covers the generator on a title that would slug to buy or purchase.',
      'Applied to hosted only through the hosted-apply gate; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'SHELL-042',
    title: 'RU course hero overflows at 360 on play-006-smoke',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 4460,
    dependsOn: [],
    goal:
      'Found during PAY-006 (docs/decisions/0317 "Surprises"): `npm run viewport360 -- --cookie=colloquiz_landing_lang=ru /courses/play-006-smoke` on the local stack prints 377/360, with and without the buy link (offers switched off as the control); the hero h1 and the CTA stick out. /courses/future-imperfect and /courses/coh005-fixture measure 360/360 in RU. Unknown whether a real course can hit it: find the cause first (a hypothesis until measured: the RU CTA label or an unbreakable word in the title).',
    acceptance: [
      'The cause is named with the measurement that established it (the element and the width that forces the column), not inferred.',
      'viewport360 prints 360/360 for /courses/play-006-smoke in RU and EN, signed out and signed in, and the other seeded course pages still print 360/360.',
      'If the fix changes how the hero looks, a docs/ui-decisions.md entry; existing classes and tokens only.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'OPS-061',
    title: 'Local seed makes every catalogue fixture the e2e specs expect',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3640,
    dependsOn: [],
    goal:
      'Found during PAY-006 (docs/decisions/0317 "Surprises"): on a freshly reset local stack, `npm run e2e` fails 22 tests in catalogueFilters.spec.ts and dinoGame.spec.ts (7 listed courses expected, 3 shown). The spec\'s header lists play-006-smoke, cal-demo, no-way, tricky-pairs, future-imperfect, coh005-fixture and songs-enjoy-the-silence as listed; scripts/seed-local-fixtures.ts sets `listed` only on the onboarding courses and never seeds cal-demo, so the specs relied on hand-made local state that 0315\'s `db reset` removed.',
    acceptance: [
      'scripts/seed-local-fixtures.ts makes every course the two specs\' headers list, listed, with the levels, prices and topics they state; idempotent on a second run.',
      'After `supabase db reset` and one seed run, `npm run e2e` passes catalogueFilters.spec.ts and dinoGame.spec.ts in WebKit and Chromium, with the printed pass counts; the rest of the suite is unchanged (counts before and after).',
      '`npm run budget:local` still prints a figure for every route.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'PAY-010',
    title: 'SQL admin functions for the Sales page and a purchased state in Course access',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4470,
    dependsOn: ['PAY-007'],
    goal:
      'PAY-007 (docs/decisions/0319 Decisions 3 and 6) avoided a migration under --no-approval: /studio/sales and POST /api/studio/course-offers reach the service role through one admin check, serviceClientForAdmin() in lib/payments/salesServer.ts, and Course access tells a purchase from an admin grant with a service-role read of course_entitlements.source (lib/courseGrantsServer.ts). Every other admin page reads through a SECURITY DEFINER function that raises for a non-admin (access_passes_list, author_seats_list, admin_expenses_list). Move these behind the same kind of boundary, and make the retire-and-add price save one transaction.',
    acceptance: [
      'A migration (next free number, re-derived) adds admin_sales_list() and admin_set_course_offers(course, lava offer id, EUR, USD) (SECURITY DEFINER, raise or return forbidden for a non-admin; the save retires and adds in one transaction, never editing a row, 0319 Decision 4), and re-emits teacher_grantable_courses from its latest body (087) with a `purchased` state for an active purchase entitlement.',
      'supabase/verify/NNN_*.sql (in a transaction, ends in ROLLBACK, seeded rows, not an empty table): a non-admin is refused by both functions with an admin as the positive control beside each; a price change leaves the old offer inactive and one new active row; `purchased` vs `other` for a purchase and an admin grant. One PASS line; 087\'s and 131\'s verify scripts print PASS again.',
      'serviceClientForAdmin() and the service-role read in lib/courseGrantsServer.ts are gone; the page and the route call the functions under the user\'s session; rg shows no createAdminClient in either path.',
      '/studio/sales and a learner page with "Purchased" still measure 360/360 (`npm run viewport360`).',
      'Applied to hosted only through the hosted-apply gate; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'OPS-062',
    title: 'Local fixtures: an admin account and a teacher-student link',
    milestone: 'M5',
    epic: 'OPS',
    type: 'task',
    rank: 3650,
    dependsOn: [],
    goal:
      'Found during PAY-007 (docs/decisions/0319, #375 evidence "Surprises"): the local seed has no admin account and no teacher-student link, so /studio/sales, /studio/access, /studio/authors and a linked learner\'s Course access could be measured only after hand edits (a fixture editor made admin and linked to two students by SQL, then reverted).',
    acceptance: [
      'scripts/seed-local-fixtures.ts creates an admin fixture account (role admin, FIXTURE_PASSWORD) and a live teacher_student_links row from a fixture teacher who edits a seeded self-paced course to a fixture student with an active purchase entitlement on it; idempotent on a second run.',
      'After `supabase db reset` and one seed run, `npm run viewport360` with --as=<the admin fixture> prints 360/360 for /studio/sales, and with --as=<the teacher fixture> for the student\'s learner page with --expect=Purchased, with no SQL by hand.',
      'The existing e2e suite\'s pass counts are unchanged before and after (printed).',
      '`npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'VOICE-024',
    title: 'STT: measure AssemblyAI-STT-3.7 on English and on English/Russian takes',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'decision',
    rank: 3740,
    dependsOn: [],
    goal:
      'Universal-3.5 Pro, our STT model (lib/voice/analysis/assemblyai.ts), was deprecated by AssemblyAI on 2026-11-17, retirement date to be announced, and will route to AssemblyAI-STT-3.7 when retired (https://www.assemblyai.com/llms/models.md, read 2026-12-15); STT-3.7 lists Russian among its 32 languages, 3.5 Pro lists 18 and Russian is named as new in 3.7. The owner wants feedback on takes where the learner switches to Russian midway (project thread, 2026-12-11). ' +
      'Measure STT-3.7 against the 0182 bar before anything switches, and measure what Russian stretches look like with each setting. No AssemblyAI page read on 2026-12-15 states that STT-3.7 is served on the EU endpoint, or that words carry a language label.',
    acceptance: [
      '`scripts/voice-bench-stt.ts` accepts `assemblyai-stt-3-7` and an optional `--languages=en,ru` that sends `language_codes` instead of `language_code`, and an optional `--detect` that sends `language_detection: true` instead (the code-switching page says to set it; the set-language page says it cannot be combined with `language_codes`); its price map gains the model at the pricing page\'s rate (read date in a comment).',
      'The owner records 7 new takes, owner audio only: 2 English only, 2 with one or two Russian words in the middle ("I went to the ... как это ... train station"), 2 with a whole Russian sentence and then English again, 1 mostly Russian with a few English words. Their scripts are written down beforehand so the transcripts can be checked.',
      'Runs on the EU endpoint, reported per take with 0182\'s scorecard columns word for word: the 0182 English takes with STT-3.7 (`language_codes: ["en","ru"]`) next to 3.5 Pro; the 7 new takes with 3.5 Pro + `language_code: "en"` (today), STT-3.7 + `language_codes: ["en","ru"]`, STT-3.7 + `language_detection: true`, and STT-3.7 + `language_code: "en"`.',
      'For each new take: are the Russian words in Cyrillic, transliterated, turned into English guesses, or dropped; is any English around them lost; does the response label a language per word or per utterance; is `speech_model_used` the model asked for.',
      'Whether the EU endpoint serves STT-3.7 (it accepts the job and `speech_model_used` names it), and whether upload/audio URLs differ from 0182\'s finding.',
      'DELETE then GET for every job, as in 0182.',
      'A decision file (next free number, re-derived when written) records the figures, a scorecard table and one of: switch with `language_codes: ["en","ru"]`, switch with `language_detection: true`, switch English-only, or stay (with why). If STT-3.7 drops false starts that 3.5 Pro keeps, or is not on the EU endpoint, the file says so and the card stops for the owner.',
    ],
    notes: 'A bench, owner audio only, never learner audio; the 0182 takes are the owner\'s and may be re-uploaded for this comparison. Cost: about 25 minutes of audio, a few cents. Staging prompt: prompts/voice-stt37-backlog.md.',
  },
  {
    key: 'VOICE-027',
    title: 'AI feedback: first-v3 goes live after a real-key bench and owner sign-off',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3750,
    dependsOn: [],
    goal:
      'docs/decisions/0262 wrote first-v3 (task fit, an error cap, Russian explanations at A2, minimal corrections) and migration 115 is on hosted, but `lib/voice/analysis/instructions.ts` keeps `first` at v2 "until the owner signs off a real-key bench" (0262 Status), and no card tracked that sign-off (found in the VOICE-024..026 audit, 2026-12-15). ' +
      'VOICE-025 builds first-v4 on first-v3, so first-v3 has to be live first.',
    acceptance: [
      'first-v3 and first-v2 run side by side with a real key through `scripts/voice-instructions-run.ts` on the 0261 bench takes at A2, B1 and B2 (printed).',
      'Each of 0262\'s "Revisit if" lines is checked on that run: no `off_task` on a real answer, the error cap holds, A2 explanations are in Russian, corrections change only the wrong words.',
      'The owner\'s sign-off is quoted in the card; then `first: "v3"` in instructions.ts and its test.',
      'The off-task view agrees with how docs/decisions/0302 (VOICE-023) settled mockup 3 against 0262 Decision 1; a stored v3 result, with and without `off_task`, measured at 360px (`npm run viewport360`).',
      'The partner\'s review of the Russian explanations and the off-task wording is listed as still owed (0262).',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Changes the feedback on every first-kind take: the plan stops for the owner.',
  },
  {
    key: 'VOICE-025',
    title: 'STT: switch to AssemblyAI-STT-3.7 with English and Russian, and keep Russian out of the errors',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3760,
    dependsOn: ['VOICE-024', 'VOICE-027'],
    goal:
      'Apply VOICE-024\'s decision: production transcribes with AssemblyAI-STT-3.7 and the language setting VOICE-024 chose. From then on a mixed take reaches the model with Russian in Cyrillic, so the instructions and the validator must say what to do with it in the same release.',
    acceptance: [
      '`STT_MODEL` and `buildTranscriptRequest` use the model and language setting VOICE-024 chose; `assemblyai.test.ts` asserts the request body exactly, including that `language_code` is gone if VOICE-024 dropped it.',
      '`SttTranscript` carries `speech_model_used`; the usage ledger records the model AssemblyAI reports, or the pipeline logs a mismatch with `STT_MODEL` (test). Today `pipeline.ts` records the model it asked for.',
      '`lib/costs/prices.ts` gains an `assemblyai-stt-3-7` entry; a `rateFor` test prices a universal-3-5-pro row and an assemblyai-stt-3-7 row on the same day, each at its own rate.',
      'The bench and instruction-run scripts no longer hard-code `universal-3-5-pro` in file names (a `--model` flag or the model read from the file).',
      'New instruction versions, the old files kept (0188, 0229): first-v4 is first-v3 plus the Russian rule; final-v3 and interim-v3 are final-v2 and interim-v2 plus the Russian rule only. The rule: the transcript may contain Russian words in Cyrillic, where the learner switched language; Russian words are never an error, a highlight, an expression used or a quote; in first-v4 `task_fit` is judged on the English part and a mostly Russian take stays `off_task` (first-v3\'s rule, reworded to "mostly Russian or another language"). `instructionFeatures` (lib/voice/analysis/level.ts) gains the new versions.',
      'final and interim have no `task_fit`, so a mostly Russian final or interim take has no off-task path: the card says so, and 0262\'s unfiled follow-up (`task_fit` for final and interim) is proposed as its own card, not built here.',
      'Code-side, not trusted to the model: validate.ts drops any error, highlight, expression or then/now item whose quote contains Cyrillic (tests). Cyrillic test cases for `findQuoteSpan`, changedWords.ts and parseStored.ts show quotes, offsets and marks work on a mixed transcript.',
      'Run on VOICE-024\'s 7 takes through `scripts/voice-instructions-run.ts`: no error, highlight or quote contains Cyrillic (printed). The old and new versions side by side with a real key on the 0182 and 0261 English takes; the owner signs off before the versions go live (the 0261 precedent).',
      'docs/release/legal/subprocessors.md changes only if VOICE-024 changed the endpoint or region; if it does, the card stops for the owner with a 0184-style revision.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Changes what every learner take is transcribed with: the plan stops for the owner. Never ship the STT switch without the instruction and validator change. VOICE-020 (#383) also changes the instructions: whichever lands second builds on the other\'s version numbers.',
  },
  {
    key: 'VOICE-026',
    title: 'AI feedback: a short Russian tip when the learner switched to Russian',
    milestone: 'M4',
    epic: 'VOICE',
    type: 'task',
    rank: 3770,
    dependsOn: ['VOICE-025'],
    goal:
      'Owner, 2026-12-11: when a learner forgets a word and says it in Russian, the feedback analyses the English answer and ends with a short Russian tip. The tip gives the English for what the learner said in Russian, at the course level. One instruction per kind (first, final, interim) handles both languages; no second call.',
    acceptance: [
      'The output schema of all three kinds gains an optional `ru_tip`, stored as `ruTip`: `{ said, english, tip }` or null. `said` is copied character for character from the current take\'s transcript (the quote rules apply, Cyrillic allowed only here); `english` is the English words for it within <course_level>; `tip` is one short Russian sentence (for example: Вместо «вокзал» можно сказать «train station».).',
      'Gated in code, not trusted to the model: validate.ts drops the tip when the transcript has no Cyrillic, when `said` is not found in the transcript, and on an `off_task` take; a take with Cyrillic and no tip is allowed (the model may judge the Russian unhelpful). Tests cover each.',
      'If the learner switched more than once, the tip covers the one that matters most for the answer; at most one tip.',
      'Old stored analyses without `ruTip` read as before (parseStored test).',
      'The learner view shows the tip last, after the goal, with its label in lib/alliengll/voiceAnalysisCopy.ts and the Russian in the learner\'s font coverage (0021). It fits VOICE-023\'s card (0302); if VOICE-021 (EN/RU switch) has landed, the tip stays Russian in both. Studio\'s read-only view shows it through the same component; the notebook does not copy it (copying it would change `_notebook_copy`, a migration); the account export carries it with the stored result.',
      'Measured at 360px and 1280px, light and dark (`npm run viewport360`), on a stored analysis with and without a tip; a docs/ui-decisions.md entry.',
      'Run on VOICE-024\'s 7 takes with a real key: a tip on each take with a Russian switch that is not off-task, none on the English-only ones (printed); the owner signs off before the versions go live.',
      'The tip wording is listed for the partner\'s review, like the A2 Russian explanations.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A visual change to an existing surface and a schema change to the model output: the plan stops for the owner.',
  },
  // From PAY-002 (#349), owner 2026-12-15, docs/decisions/0323.
  {
    key: 'PAY-011',
    title: 'Bundle-ready payments: bundles of courses, an empty list at launch',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4480,
    dependsOn: ['PAY-004', 'PAY-007'],
    goal:
      'docs/decisions/0323 Decision 1: single courses are sold now, and bundles (a route of three or four courses) are certain to come, so the schema and checkout gain a bundle shape now with no bundle in it. ' +
      'Today an order, an offer and an entitlement all name one course (0315). A bundle is one lava product and one order that opens several courses: one course_entitlements row per course, source = \'purchase\', source_ref = the order id, so a reversal revokes exactly the rows that order created (0315 Decision 6). ' +
      'Proposed shape, to be confirmed at the plan: course_bundles (slug, title EN/RU, active), course_bundle_items (bundle, course), offers that name a course OR a bundle, payment_orders that name a course OR a bundle. Schema change: stop and ask at the plan.',
    acceptance: [
      'The plan answers, before any SQL: which tables change and how (a bundle column beside course_id with a CHECK that exactly one is set, or a separate offers table); whether a course added to a bundle later reaches earlier buyers (recommended: no, a purchase opens what the bundle held when it was paid); what happens when a buyer already owns one course of the bundle (refuse, or sell the bundle anyway, with credit skipped per 0323 Decision 3); and that a cohort course cannot be in a bundle (0317 Decision 3).',
      'A migration (next free number, re-derived) adds the shape the owner approved; record_lava_payment writes one entitlement per course of the bundle in one transaction and record_lava_reversal revokes all of them and nothing else; every re-emitted function comes from its latest body.',
      'supabase/verify/NNN_course_bundles.sql (in a transaction, ends in ROLLBACK, seeded rows): a bundle payment opens every course in it; a duplicate payment leaves one row per course; a refund revokes exactly the bundle\'s rows and leaves an unrelated purchase and a grant open; a single-course purchase behaves as before (131\'s verify script prints PASS again). One PASS line.',
      'With zero bundles (the launch state) no page shows a bundle, the catalogue, course page, buy and return pages are unchanged, and `npm run budget:local` prints the same bytes before and after for them.',
      '/studio/sales can create a bundle, pick its courses and set its EUR/USD offer (admin only); measured at 360 (`npm run viewport360`) with one bundle.',
      'Applied to hosted only through the hosted-apply gate; `npm run check && npm test` exit 0.',
    ],
    notes: 'Upgrade credit and the bundle price on the quiz result wait for the first real bundle (0323 Decisions 3 and 5).',
  },
  {
    key: 'PAY-012',
    title: 'Quiz result shows each recommended course\'s price and buy link',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4490,
    dependsOn: ['PAY-006'],
    goal:
      'docs/decisions/0323 Decision 5: the /start result recommends courses but shows no price (docs/onboarding-quiz.md, "No price, no buy button"). Prices now live in course_offers (0315) and the course page already links to /courses/[courseSlug]/buy (0317). Show the same price and link on the result, with no sign-in asked on the result itself.',
    acceptance: [
      'Each recommended course on the result shows its active price in the learner\'s currency choice as the course page does, and a plain link to its buy page; a course with no active offer, a cohort course, or PAYMENTS_MODE off shows neither.',
      'docs/onboarding-quiz.md is updated in the same commit: prices allowed, sign-in still not asked on the result.',
      '`npm run budget:local` before and after for /start: no new client JS (plain links, server-rendered price).',
      '`npm run viewport360` on the result in EN and RU, with and without a price.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  // ------------------------------------- "What's next?", owner, 2026-12-23 ---
  // Spec: Floyd_тексты_финального_экрана_курсов.md (all RU and EN copy); mockups:
  // the Design canvas "Floyd: экраны «Что дальше?»". Owner answers in chat: the
  // bundle purchase is part of the work (PAY-011), credit counts courses bought or
  // granted, one tap from the course-complete card, course cover images.
  {
    key: 'PROG-028',
    title: 'What\'s next: a page after each course with the next course and the rest of its package',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 4482,
    dependsOn: ['PAY-011'],
    goal:
      'Finishing a course offers the next course by created_at (lib/courseCompletion.ts nextCatalogueCourse, PROG-008). The owner wants the next step to follow from the course just finished: the learner\'s before/after recordings, the one course that comes next in its package, and the rest of the package at a top-up price. ' +
      'The screen follows the learner\'s RU/EN choice, so it is its own page, not lesson chrome (0080 Decision 5). Packages are the onboarding quiz\'s, kept in code (0257), corrected to the spec.',
    acceptance: [
      'lib/onboarding/routes.ts and docs/onboarding-quiz.md list the spec\'s packages, in its order and with the slugs the hosted catalogue uses (same commit); lib/whatsNext/ resolves, as pure tested functions, the screen for a finished course: the next unfinished live course in its package\'s cycle, the package screen when every course is complete, the spec\'s targets for courses outside packages, and none for courses the spec does not list.',
      '/courses/[courseSlug]/next renders the spec\'s copy in the saved language: headline, the before/after recordings with the final analysis summary (only when both takes exist), the next-course card with the course cover and its first open lesson, the package band with price, the struck-through sum and the saving (only when the package has an active bundle offer for the learner\'s owned count), the other-direction link and "Help me choose" to /start. A learner who owns every course of the package sees no band and no other-direction link, and "Already in your package". Ownership is read from course_lesson_states, never recomputed.',
      'The course-complete card in the player and the course hero offer "What\'s next?" for a course the resolver knows; other courses keep "Next course".',
      'A budget for the new route with its `npm run budget:local` figure; the free lesson and the course page unchanged; `npm run viewport360` for every state in RU and EN (scrollWidth/innerWidth printed); docs/ui-decisions.md entries; `npm run check && npm test` exit 0.',
    ],
    notes: 'Decisions: the whats-next decision file and the bundle-credit decision (both 2026-12-23).',
  },
  {
    key: 'PROG-029',
    title: 'What\'s next: the whole-package screen and "What would you like to practise?"',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 4484,
    dependsOn: ['PROG-028'],
    goal:
      'The spec\'s second and third screens: when every course of a package is complete, the page congratulates on the package and offers the next level (A2 to B1) or another package or songs (B1); a link opens a picker of the packages at that level the learner has not finished.',
    acceptance: [
      '/courses/[courseSlug]/next shows the package screen when every course of its package is complete: the ticked list of its courses, the target the spec names, or the next unfinished package of the level, or songs (catalogue ?topic=songs), and the practice link only while a package at that level is unfinished.',
      '/practice/a2 and /practice/b1 show a card per unfinished package of that level with the spec\'s copy, the bundle price, the struck-through sum and the saving (the top-up when the learner owns part of it), and "Try it for free" opening the first course\'s first lesson; one card left changes the heading; both routes are public and follow the saved language.',
      'Budgets with `npm run budget:local` figures; `npm run viewport360` with one and with several cards, RU and EN; docs/ui-decisions.md entries; `npm run check && npm test` exit 0.',
    ],
  },
  // Found under PROG-028, 2026-12-23 (docs/decisions/0354 "Found while building"); owner asked to file it.
  {
    key: 'PAY-015',
    title: 'Package band with a free course: the struck-through sum skips it, or the bundle leaves it out',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4486,
    dependsOn: ['PROG-028'],
    goal:
      'The What\'s next band (PROG-028) strikes through the sum of the single-course prices of the courses bundle_quote would open (`left`, every course without an active entitlement, migration 145). A free course has no course offer, so the sum is incomplete and bundlePrice (lib/whatsNext/bundlePrice.ts) hides the band rather than print a wrong figure. A package holding a free course (e.g. a free first course of "Start Talking") therefore never shows its band. Decide the rule and make the band follow it.',
    acceptance: [
      'The owner\'s rule is recorded in a decision file (options laid out: a free course is left out of the bundle; the struck sum and the course count skip courses open to everyone; or the band stays hidden), revisiting 0355 Decision 1 if the credit rule changes.',
      'For a package with a free course, the band either shows a correct price, struck-through sum and saving, or the decision says why it does not; Vitest covers that case in lib/whatsNext.',
      'If the rule changes what a bundle charges or opens, it lives in SQL (`_bundle_state`), the price shown is the price charged, and a verify script proves it with a positive control beside each denial.',
      '`npm run viewport360` on /courses/<slug>/next with the band for such a package, EN and RU; `npm run check && npm test` exit 0.',
    ],
    notes: 'Decisions: 0354 ("Found while building"), 0355.',
  },
  // Found in the first live checkout test, 2026-12-15 (owner, in chat).
  {
    key: 'PAY-013',
    title: 'Checkout names why it refused: a deleted account gets a clear message, the log the real reason',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4500,
    dependsOn: ['PAY-006'],
    goal:
      'First live checkout, 2026-12-15: "Go to payment" sent the buyer back with error=unavailable, and the only production log line was `lava checkout: order_unavailable`. The cause was found by hand: create_payment_order (131) returned `user_not_found`, because the account had been deleted (profiles.deleted_at set) and its login still worked. readOrderOutcome (lib/payments/checkout.ts) has no case for `user_not_found`, so it falls to `unavailable`, and the route logs only that. ' +
      'A real learner who deletes their account and signs in again sees a working buy page and then a vague error. Name the cause in the log and show that buyer a message that says what happened.',
    acceptance: [
      'readOrderOutcome maps `user_not_found` to its own outcome; any other unrecognised `error` value is logged with that value (e.g. `order_unavailable:<error>`), never only `order_unavailable`. Vitest covers `user_not_found` and an unknown error string.',
      'The buy page shows a clear message for that outcome in EN and RU (copy in app/(english)/courses/[courseSlug]/checkoutCopy.ts), and offers no checkout button that would fail again; nothing is created at lava.',
      'Whether a deleted account should reach the buy page at all is checked against docs/adr/0002 and the current delete_my_account (latest body) and written down in the evidence; changing sign-in for deleted accounts is out of scope here (propose a card if needed).',
      '`npm run viewport360` on the buy page with the new message, EN and RU, printed.',
      '`npm run check && npm test` exit 0.',
    ],
  },
  // Owner, 2026-12-22 (project thread): inspect the payment pages for real production failures.
  {
    key: 'PAY-014',
    title: 'Payment pages inspection: every way a real buyer can fail, from the buy page to an open course',
    milestone: 'M4',
    epic: 'PAY',
    type: 'task',
    rank: 4505,
    dependsOn: ['PAY-006', 'PAY-007'],
    goal:
      'Owner, 2026-12-22: a card dedicated to inspecting the payment pages, "not only for the errors, but real production fails". ' +
      'It started from an unexplained failure: the return page (/courses/[courseSlug]/purchase) answered 500 in 2 of about 9 local budget runs, always loading on a re-run. ' +
      'Find every way a buyer can lose money, access or the sale between the buy page and an open course, with what they see, what we can see, and whether it repairs itself. The result is a ranked list of findings and cards to fix them. ' +
      'Found by reading the code at 3587c9b, each to be confirmed or refuted here: ' +
      '(a) A buyer whose course is unpublished after the purchase gets a 404 on the return page: getPublicCourse has no bypass for buyers (the note in lib/coursePage.ts). ' +
      '(b) If the webhook is lost, a paid course opens only at the next daily reconcile. The return page reloads every 5 seconds with no end, no other message and no way to contact us. ' +
      '(c) A failed read on the return page throws to the English error page, which tells someone who has just paid only that something went wrong, always in Russian. ' +
      '(d) Nobody is told about a failure. The routes write outcome codes to the log and nothing else, and a mismatch is answered 200.',
    acceptance: [
      'Read-only and local first: no product code changes in this card except what the 500 needs (next line). No real payment, refund, or write to hosted data or to lava.',
      'The 500 is captured, not guessed. scripts/localServer.ts keeps the server\'s output in memory and does not print it after a successful start, so the budget log cannot show the error: make it print the server output when a route fails. Then load the return page signed in as the budget\'s buyer at least 50 times on a built local server, some of them right after a cold start and some in parallel, and print the count of 500s and the stack trace. If it is our code, fix it with a test. If it is the local stack, show the evidence. If it never fails again, say so and leave it open; do not close it by assumption.',
      'Production, read-only, printed as counts with no email, user id or payload: payment_orders by status and age; pending orders older than 1 hour and older than 24 hours; paid orders with no active entitlement and purchase entitlements with no paid order (0 rows needs a positive control); payment_events by type and outcome, and those not processed; time from order to paid. Next to each count, how many are the owner\'s own tests, as the owner says.',
      'Production logs for the buy page, the return page, the checkout and webhook routes and the reconcile: every 4xx and 5xx and every outcome code, for as far back as the Vercel plan keeps them (state the period). If the session has no access, give the owner the exact filters to run and wait for the output.',
      'A failure table, one row per case, each run against scripts/lavaStub.ts or marked "not reproduced": what the buyer sees (EN and RU), what the log or Studio Sales shows, whether it repairs itself and how fast, and whether money or access can be lost. Cases: (a) to (d) above; lava slow, down, or answering with an unreadable invoice; the browser closed on lava\'s page, then a second try (its fix is separate, see the notes: here only check what the code does today); the back button after paying; a double click on Pay; the return opened in another browser where the buyer is signed out (an in-app browser hands over to a bank app or Safari); a session that expired while paying; the webhook before the return, after it, twice, and never; an amount or currency mismatch; payment.failed and then a successful retry on the same invoice; a refund while the return page is open; a deleted account (PAY-013); PAYMENTS_MODE switched off mid-payment; the price changed or selling stopped mid-payment.',
      'About 70% of buyers come from Instagram or Telegram (owner, 2026-12-16): the main path and the signed-out return are walked at 390x844 with an in-app user agent, and what an emulated user agent cannot show is written down as a list for the owner to try on a real phone.',
      'How the owner learns of a failure today is written down, with one recommended alert (what triggers it, where it goes, what it never contains) and its cost.',
      'A decision file (next free number) records the table, the production counts, and the findings ranked by harm: money taken without access, then lost sales, then confusing messages. Each finding above "confusing" gets a proposed card with its acceptance lines. The owner picks which to file. No card is filed without his word.',
      '`npm run check && npm test` exit 0.',
    ],
    notes:
      'Out of this card (owner, 2026-12-22): the abandoned checkout, where a buyer who leaves lava\'s page unpaid is blocked for up to 48 hours. It is fixed separately, ad hoc, by sending the buyer back to the same invoice. ' +
      'PAY-013 (the checkout names why it refused) stays its own card. The plan stops for the owner before any production read.',
  },
  // Owner, 2026-12-16 (in chat): the buy page redesign, option A from the mockup canvas.
  {
    key: 'VIS-008',
    title: 'Checkout page, redesigned: course summary, one big price with a €/$ switch preselected by country, shorter consent, "Pay €5"',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4510,
    dependsOn: [],
    goal:
      'Owner, 2026-12-16: the buy page (/courses/[courseSlug]/buy, PAY-006, 0317) looks plain. About 70% of buyers arrive in Instagram or Telegram in-app browsers, so the page is designed for a phone first. ' +
      'Picked option A ("clean") from the mockup canvas https://claude.ai/artifact/E4K3osnKY4wC3Fn9xhpva9 (artboards "A · Clean", "A · Russian", "A · Desktop"). The mockup is the reference for layout and hierarchy. Its exact pixel values are not binding; the app\'s tokens and surfaceClasses are. ' +
      'The page keeps its constraints: a Server Component, no client JS of its own, a plain form POST, EN/RU from the saved choice.',
    acceptance: [
      'Plan first, with no code: list each change below and the file it touches. Print a screenshot of today\'s page at 390x844 (EN) as the "before".',
      'Top: "Back to the course" moves from the bottom of the form to a PAPER_LINK_CLASS link with a left chevron, above the summary. The OUTLINE_CTA button at the bottom of the form goes. The closed states ("already open", "payment in progress") do not change.',
      'Course summary, short. Phone: one row holding the cover as a small aspect-video thumbnail (about 8rem wide, rounded, border-2 border-ink, shadow-offset, next/image with a fitting sizes value; no cover: the level placeholder, like CourseHero\'s), and beside it the "Checkout" pill, the course title as the h1, and one meta line. The meta line is built from data, in EN and RU: the number of lessons with correct plural forms (RU: 1 урок, 2 урока, 5 уроков), "audio" only if some lesson has audioCount > 0, and "yours to keep". From lg: two columns. The left holds the pill, the h1, the course subtitle (else description, else nothing; at most 2 lines), the cover at full column width, and the meta line. The right holds the payment panel (about 28rem wide, not sticky). The old lead line ("One payment opens every lesson…") goes: its message moves under the price.',
      'Price and currency. At the top of the panel: the price of the checked currency, large in font-display with the .marker highlight, and under it "One payment, no subscription" / "Один платёж, без подписки". To its right sits the currency switch: the same native radio inputs (name="currency"), in a fieldset with a visually hidden legend ("Currency" / "Валюта"), drawn as two joined segments showing "€" and "$". Each radio\'s accessible name is its full price (print them). Each offer has its own price span, and only the checked one shows, through CSS :has() on the form. No client JS. With a single offer there is no switch, only the price. The "Card, PayPal or Apple Pay" text leaves the rows.',
      'Default currency from the country. A pure function in lib/payments (with tests) maps the x-vercel-ip-country header to a preferred currency: EU and EEA countries plus Switzerland -> EUR, any other known country -> USD, no header or an unknown value -> no preference. The buy page preselects that currency when it is offered. With no preference it keeps today\'s order (EUR first), so e2e and local runs behave as now. The consent box stays required of everyone (0317 Decision 1 unchanged): the country only chooses which radio starts checked. Print the function\'s table of test cases.',
      'Short prices. formatPrice gains a buyer-facing short form using currencyDisplay "narrowSymbol": EN "€5", "$5", "$19.50"; RU "5 €", "5 $". The buy page, the course page\'s buy link and the purchase page use it. Studio\'s sales keep "US$" (the owner reads codes there). Print every caller and which form it uses. Update checkout.test.ts to cover both forms.',
      'Removed: the russianCards string (EN and RU) and its paragraph, and the email hint line ("lava.top sends the receipt here."; the trust line below now names lava). The email field, its label and its autocomplete stay.',
      'Consent, shorter, still marked DRAFT pending the adviser in checkoutCopy.ts\'s comment. EN: "Open the course right away. I understand this ends my 14-day right to withdraw." RU: "Открыть курс сразу. Я понимаю, что так теряю право отказаться от покупки в течение 14 дней." The checkbox stays a separate, unticked, required input with name="consent". No link next to it (the terms have no withdrawal section yet).',
      'The button. It spans the full width of the panel, uses OFFSET_CTA_CLASS, and reads "Pay €5" / "Оплатить 5 €" for the checked currency (one label per offer, shown through CSS :has(), like the price). While the consent box is unchecked it looks inactive (muted fill, no offset shadow; CSS :has() only) and a line under it reads "Tick the box above to continue" / "Отметьте галочку выше, чтобы продолжить". It is never `disabled`: the browser\'s required check and the route\'s no_consent error stay the real guard, and the button stays focusable. Its accessible name starts with "Pay" / "Оплатить" (print it).',
      'Trust line under the button, centred: three small outlined chips "Card", "PayPal", "Apple Pay" (RU "Карта", "PayPal", "Apple Pay"), then a lock icon (inline stroke SVG, aria-hidden) with "Secure payment by lava.top. You come back here after paying." / "Безопасная оплата через lava.top. После оплаты вы вернётесь сюда." The in-app-browser notice stays, below that, unchanged. The error alert stays at the top of the panel.',
      'Tokens only: no hex literals (the hex-literal guard), and light and dark both read well (.marker\'s dark variant, ink and brand tokens). Targets at least 44 px (the currency segments too), inputs 16 px, focus visible on every control.',
      'Tests. Unit: the country function and formatPrice\'s two forms. e2e/checkout.spec.ts: the "Go to payment" locator becomes the new name (match /^Pay/). Add: the first radio is checked with no country header (positive control), the price shown changes when the $ radio is checked, and the russianCards text is absent. npm run check && npm test && npm run e2e -- e2e/checkout.spec.ts (counts printed).',
      'Looked at: screenshots in light and dark, EN and RU, at 360x740, 390x844 with an Instagram in-app user agent (the notice showing), 1280x800 and 1440x900, with the box unticked and ticked, and the $ radio checked once. Look at them in the scratchpad, describe them in the evidence, and do not commit them. npm run budget:local before and after: the buy page must add no client JS. If a limit moves, stop and print the figures.',
      'Docs: a decision file (next free number) that amends 0317 (layout, country preselection, the short price form, the shorter draft consent, the removed Russian-cards note) and a docs/ui-decisions.md entry: the button is never disabled, it only looks inactive. checkoutCopy.ts\'s header comment is updated.',
    ],
    notes:
      'Not picked (owner, 2026-12-16): option B, which added a handwritten Caveat note ("pay once, keep it forever") and a small dinosaur peeking over the panel. It may come back as its own card. ' +
      'Outside this card: a right-of-withdrawal section in the terms (owner\'s legal follow-up), after which a "Why?" link can sit next to the consent line.',
  },
  // Owner, 2026-12-18 (project thread, prompts/vocabulary-backlog.md, phases 1-3): Vocabulary and the
  // Quiz. Settled inputs, rulings and what is not carded: docs/decisions/0331.
  {
    key: 'VOC-001',
    title: 'Vocabulary and Quiz: the model, the move out of the notebook, and the limits',
    milestone: 'M4',
    epic: 'VOC',
    type: 'decision',
    rank: 4520,
    dependsOn: [],
    goal:
      'Settles, on top of docs/decisions/0331, what every VOC card shares before any migration: the tables and RPCs, the lookup order, the 5-word / 40-character rule and how words are counted, the move of own notes, the caps, and the Study rules. 0331 already settles that said phrases stop being copied and are deleted (VOC-012) and that a linked teacher sees Fixes only.',
    acceptance: [
      'A decision file (next free number) builds on 0331. It states the schema: vocab_words (phrase, phrase_key, translation and its source `author` / `ai` / `learner`, an optional note of up to 500 characters, the context sentence, course and lesson, box smallint, box_changed_at, the audio key, a unique source_entry_id for imported own notes), vocab_audio, the translation cache (no user id) and course_words. It gives each RPC\'s signature and who may call it, vocab_edit(p_word, p_phrase, p_translation, p_note) included, and the table of every reader and writer of own notes from the Phase 1 audit (0331) with its new behaviour.',
      'The word rule is written with worked examples: "get rid of" (3), "I\'d rather not" (3), "well-known" (1), "break the ice." (3, full stop trimmed), a 6-word line (refused), a 41-character line (refused), a Russian selection (counted the same way). lib and SQL share one definition, proved by a parity test.',
      'The own-notes move is specified: within the limit -> vocab_words with its origin, the learner, recorded by source_entry_id (translation_source says only where the translation came from), its note kept and no context sentence; over it -> kept and shown, marked, never offered to the Quiz. It runs through an idempotent _vocab_import_own_notes() that the owner runs after the push that ships VOC-005 and VOC-006, printing counts before and after. The Phase 1 hosted counts (0331) are cited.',
      'The caps: 1,000 words per learner (the own-note cap today, 0331), and a per-learner daily cap on new AI translations as a number with its reason, and what the learner sees at that cap (the word is saved; its translation waits for the sweep or the learner types one).',
      'The Study rules from 0331: no bulk reset of boxes anywhere in the MVP; "Study again" plays every word in the filter; "Still learning" sets that word\'s box to 0 and "Know it" leaves it as it is (1 after a first "Know it"); Test and Match never move a box.',
      'The owner signs off in a comment on this issue before any VOC task starts.',
    ],
    notes: 'First pickable card and a decision card on purpose: `work on next` returns to chat.',
  },
  {
    key: 'OPS-063',
    title: 'Privacy policy: Vocabulary, AI translations and pronunciation audio',
    milestone: 'M4',
    epic: 'OPS',
    type: 'task',
    rank: 4530,
    dependsOn: ['VOC-001'],
    goal:
      'Vocabulary keeps a new category of data (each learner\'s words, translations, notes, context sentences and Study state). It sends phrases and their lesson sentence to Anthropic for translation, and phrases to Google for speech. The policy must describe all of it before VOC-002 reaches hosted (the OPS-043 precedent). Said phrases and the teacher\'s view are VOC-012\'s, which changes its policy lines with its migration (0331).',
    acceptance: [
      'docs/release/legal/privacy-policy.md gains Vocabulary as its own category: what is kept, who sees it (the learner only, never a teacher or a course author), how long (until the learner deletes the word or the account), export and erasure. The rows about the notes a learner writes (lines 143 and 426 on 2026-12-18) become Vocabulary.',
      'The processors section adds the translation call (the phrase and its lesson sentence, never a user id, a quote or a recording) and the speech provider (the phrase text only). It says audio and AI translations are shared across learners by phrase. docs/release/legal/subprocessors.md adds Google Cloud Text-to-Speech with its purpose and location.',
      'The lines about said phrases and the teacher seeing them are not touched here (VOC-012).',
      'Version bump per 0083; whether notice is needed under 0095 is written in the evidence.',
      'The diff is shown to the owner before commit (the ANON-019 precedent).',
    ],
    notes: 'Unblocks the hosted apply of VOC-002, VOC-003 and VOC-004.',
  },
  {
    key: 'VOC-002',
    title: 'Vocabulary: tables, RPCs, erasure, export and seeds',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4540,
    dependsOn: ['VOC-001', 'OPS-063'],
    goal:
      'The learner-side schema VOC-001 settled: vocab_words, vocab_audio and the translation cache, owner-only RLS, writes through SECURITY DEFINER RPCs, read a page at a time. Own notes come over later, through _vocab_import_own_notes(), which this migration defines and the owner runs after the push that ships VOC-005 and VOC-006 (0331). my_notebook() keeps serving Fixes and Recordings unchanged.',
    acceptance: [
      'A migration (next free number, re-derived) creates the tables, with box_changed_at and the optional note (up to 500 characters), and the RPCs: vocab_add(p_phrase, p_context, p_course, p_lesson, p_note), vocab_add_from_fix(p_entry, p_phrase), vocab_edit(p_word, p_phrase, p_translation, p_note), vocab_delete(p_word), vocab_set_box(p_word, p_box) (which sets box_changed_at), and my_vocabulary(p_course, ...) paged as VOC-001 decided. The word rule is a CHECK and a function, mirrored by lib/vocabulary/phrase.ts with a parity test.',
      'Adding the same phrase_key twice for one learner returns the existing word, not a duplicate. A phrase over the limit and a learner\'s 1,001st word are refused, with a positive control beside each refusal.',
      '_vocab_import_own_notes() is service role only and idempotent (unique source_entry_id): on the local stack it prints counts before and after, and a second run copies 0. Within-limit notes arrive with their notes; longer ones arrive marked. In the same transaction it deletes each original own row once it is copied, printing own-row counts before and after; a row skipped as a duplicate or at the cap is kept (0332 4.2, owner 2026-12-18). Imported words are translated from the course word list only and are never sent to Anthropic or Google until the learner edits or re-saves the word (policy 1.19). The session never runs it on hosted.',
      'delete_my_account re-emitted from its latest body (131 on 2026-12-18) with an explicit DELETE for vocab_words (profiles survives erasure). lib/accountExport.ts carries the learner\'s words with their notes, with a test.',
      'A verify script with a positive control beside every denial: another learner, a teacher and anon cannot read or write a learner\'s words; a learner reads and writes their own.',
      'scripts/seed-local-fixtures.ts gains Vocabulary: a learner with words across two courses, one with a long note, one without a translation, and a learner at the 1,000-word cap.',
      'Applied to hosted only through the gate, after OPS-063 is published; `npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change: stop and ask at the plan.',
  },
  {
    key: 'VOC-012',
    title: 'Notebook: said phrases retired in SQL, with the teacher statement and the policy',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4545,
    dependsOn: ['VOC-001', 'OPS-063'],
    goal:
      'Input 2 as ruled in 0331: phrases said out loud stop being copied from voice analysis, the existing said rows are deleted, and a linked teacher sees Fixes and summaries only, decided in SQL (0244). The texts that describe the teacher\'s view change in the same commit as the migration and are applied with it, so neither is ever ahead of or behind the SQL.',
    acceptance: [
      'A migration (next free number) re-emits _notebook_copy from its latest body (123 on 2026-12-18) without said rows; fixes and summaries are copied as before.',
      'The same migration deletes the existing said rows; counts before and after are printed (hosted had 22 on 2026-12-18, 0331). Deleting existing rows is gate item 4: the owner gives his word for this file before the hosted apply.',
      'It re-emits linked_student_notebook (112) without said rows, in the 0244 scope otherwise unchanged.',
      'Verify scripts 112, 115, 123 and 124 are re-run; those that seed or assert said rows are adapted and print PASS. A new verify script shows a copy writes no said row (a fix row from the same take is the positive control) and a linked teacher reads a fix and no said row.',
      'In the same commit: lib/teacherLinks.ts:92 (the teacherLinks.ts:78 rule) and the privacy policy\'s lines about said phrases and the teacher seeing them (173, 308, 324 and 425 on 2026-12-18), with a version bump per 0083; the Studio Guide\'s linked-notebook text (articles.ts:371 and 376) if it names phrases (0206 Decision 11).',
      'The learner\'s notebook still renders with no said rows until VOC-006 ships: measured at 360px.',
      '`npm run check && npm test` exit 0; applied to hosted only through the gate.',
    ],
    notes: 'Destructive (DELETE of existing rows): owner\'s word per file. Schema change: stop and ask at the plan.',
  },
  {
    key: 'VIS-009',
    title: 'Vocabulary and Quiz: design of the Save chip, the notebook\'s Vocabulary, and the three Quiz modes',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4535,
    dependsOn: ['VOC-001'],
    goal:
      'Every new surface, drawn before it is built: the lesson Save chip (PROG-024) with translation, ▶ and note; the notebook\'s two parts; the Quiz entry on My learning; the Quiz hub with course chips; Study\'s flip card; Test\'s question types and result; Match\'s grid, timer and personal best. Quizlet is the reference for the modes, not for the look.',
    acceptance: [
      'Artboards for each surface at 360px and 1280px, light and dark, EN and RU, on the owner\'s canvas, using existing tokens only. The owner picks before VOC-005 to VOC-010 start.',
      'States drawn: an empty Vocabulary (the invitation, no Quiz), a word with translation pending, a word with no audio, a word with a note, a long own note marked as not in the Quiz and its shortening, the chip\'s "Pick up to 5 words", fewer words than a mode needs, all words known in Study, a perfect Test, a new personal best.',
      'A docs/ui-decisions.md entry recording the picks.',
    ],
    notes:
      'Visual design gets its own card (VIS) by the owner\'s standing rule. Ranked early so design runs beside the schema cards. ' +
      'Mockups changed after the owner\'s review (2026-12-20, docs/decisions/0336): Test now draws three kinds of question (pick the translation, fill the gap, true or false) and Match two columns, English left and Russian right. The updated mockups are the design reference for VOC-009 and VOC-010.',
  },
  {
    key: 'CNT-022',
    title: 'Course word lists: in the course file, through the importer',
    milestone: 'M4',
    epic: 'CNT',
    type: 'task',
    rank: 4550,
    dependsOn: ['VOC-001'],
    goal:
      'Input 5: a course file gains an optional `words` list ({ phrase, translation, note? }), possibly thousands long, written to course_words by replace_course_words (service role only), the 0279 pattern. The import-course session drafts translations; the partner checks them in Studio (AUTH-031). The in-app import drafting word lists is not carded (0331).',
    acceptance: [
      'A migration (next free number) creates course_words with a unique (course, phrase_key), the word rule from VOC-001, and replace_course_words. No grant to anon or authenticated: learners never read the list (input 8). lib/courseWords/words.ts mirrors every SQL rule so a course file fails offline, before any write.',
      'scripts/import-lesson.ts gains --words-only beside --phrases-only. 5,000 words import in one call on the local stack, with the elapsed time printed.',
      'The size of 5,000 rows with indexes is printed from pg_total_relation_size and compared with 0331\'s estimate.',
      'The import-course skill\'s guide says how to draft translations: one Russian translation per phrase for the meaning used in the course, no synonyms list.',
      'A verify script: anon and a signed-in learner cannot read or write course_words; the service role can (the positive control).',
      '_vocab_lookup is re-emitted with the course\'s own list first (source \'author\'), then the cache for lesson_text words; another course\'s list is never read. The verify script shows the list hit, the cache fallback and another course\'s list ignored (owner, 2026-12-18, plan review).',
      'Applied to hosted only through the gate; `npm run check && npm test` exit 0.',
    ],
    notes: 'Schema change: stop and ask at the plan. Can run beside VOC-002.',
  },
  {
    key: 'AUTH-031',
    title: 'Studio: a course\'s word list, built for thousands of rows',
    milestone: 'M4',
    epic: 'AUTH',
    type: 'task',
    rank: 4560,
    dependsOn: ['CNT-022'],
    goal:
      'Input 5: the partner checks and edits a course\'s word list in Studio. The list may hold thousands of words, so it is paged and searched on the server and never loaded whole.',
    acceptance: [
      'On the course\'s Studio page, a Words section: 50 rows a page, search by phrase or translation, a "missing translation" filter, inline edit of the translation and note, add and delete. Every read and write goes through RPCs that check the course\'s editor.',
      'Every write RPC calls _studio_can_write (0155): the verify script shows a lapsed seat refused, with an active seat\'s write beside it as the positive control.',
      'Bulk import from a CSV or TSV file (phrase, translation, note): a preview with the rows refused and why, then one write. A re-import updates by phrase_key, never duplicates.',
      'With 5,000 words on the local stack: the first page renders in under 1 s locally and the page\'s JS does not grow with the list (measured).',
      'The Studio Guide article for the course page is updated in the same commit (0206 Decision 11).',
      'Measured at 360px and 1280px; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: 'New write RPCs: stop and ask at the plan.',
  },
  {
    key: 'VOC-003',
    title: 'Vocabulary: translation from the course list, then a benchmarked AI call',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4570,
    dependsOn: ['VOC-002', 'CNT-022', 'OPS-063'],
    goal:
      'Input 6: a new word is translated from the course\'s own list, then the cache, then an AI call that gets the phrase and the sentence it was highlighted in, and returns one short Russian translation for that meaning. Behind VOCAB_TRANSLATION_MODE, `off` unless set to `on`.',
    acceptance: [
      'Benchmark first: 100 phrases from the authored courses with their sentences (idioms, phrasal verbs, words with several meanings, a typo, a Russian selection, an offensive word), run on Claude Haiku 5.5 and Claude Sonnet 5.5. A table of wrong or ambiguous answers per model and the cost per 1,000 words. The owner picks the model and signs off on the instruction before it goes live (the 0261 precedent).',
      'If the benchmark shows ambiguity errors that context does not fix, the card stops and lays out Wiktionary candidates (input 6) as an option, with its licence terms.',
      'A migration widens provider_usage_events\' feature CHECK with the translation feature; lib/costs (UsageProvider, balance.ts and the pricing) follows, with tests. Each call is written to the ledger and counted against the daily cap from VOC-001. Neither the request nor the cache row carries a user id.',
      'A failed, refused or capped call never blocks the word: it shows "translation pending", a cron retry sweep (the 0319 pattern) fills it in idempotently, and the learner can type their own.',
      'Tests cover list hit, cache hit, miss, failure, cap, mode off, and a learner\'s own translation surviving a later sweep.',
      'Applied to hosted only through the gate; `npm run check && npm test` exit 0.',
    ],
    notes: 'A new model call and cost: stop and ask at the plan.',
  },
  {
    key: 'VOC-004',
    title: 'Vocabulary: pronunciation in a General American voice',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 3735,
    dependsOn: ['VOC-002', 'OPS-063'],
    goal:
      'Input 7: the original phrase, never the translation, is spoken by a young female General American voice (Google Cloud Text-to-Speech, 0331). Audio is generated when a learner first adds a phrase, stored once in Supabase Storage and shared by every learner with that phrase. ▶ plays it with a plain audio element.',
    acceptance: [
      'Before anything else is built: the owner runs one speech call on production, through an admin-only probe route removed before the card closes. If it cannot reach Google, the card stops.',
      'At least 3 en-US young female voices are rendered on the same 10 phrases; the owner picks one by ear, and the voice name is recorded in a decision file.',
      'The bucket is decided at the plan (owner\'s lean, 0331: public, paths keyed by a hash of phrase_key and voice, since a clip holds no personal data and is shared); its migration and policies go through the gate.',
      'A migration widens provider_usage_events\' provider CHECK with `google` and its feature CHECK with speech; lib/costs (UsageProvider, balance.ts and the pricing) follows, with tests. The provider secret lives in Vercel\'s environment only.',
      'Generation runs on the server after the word is saved, never in the learner\'s request path, idempotent per (phrase_key, voice). Nothing is generated for an author list. The size per clip and the projected storage at 10,000 phrases are printed beside the current storage use, against the 1 GB Free plan.',
      'A failed generation leaves the word without ▶, and a retry sweep fills it in. Playback works on iOS Safari and Android Chrome (owner, on real phones; cells not run read "not tested").',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A new provider and a secret: stop and ask at the plan. Settled by the owner on 2026-12-22 (plan v2 on #425): Google Cloud Text-to-Speech on the EU endpoint eu-texttospeech.googleapis.com, an API key restricted to Cloud TTS (GOOGLE_TTS_API_KEY in Vercel), no npm package; voice en-US-Chirp3-HD-Leda, picked by ear from four en-US female voices the owner auditioned (acceptance line 2). No preview stage: the probe is an admin-only route on main, called on production. Ranked 3735 on 2026-12-22, the next pick after PLAY-024 and PAY-011. VOC-005, VOC-006 and VOC-008 shipped with no ▶; this card places it on the Save chip, the notebook row and the Study card.',
  },
  {
    key: 'VOC-015',
    title: 'Vocabulary: the translation and extras sweeps take each learner only up to their cap',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 3736,
    dependsOn: ['VOC-004'],
    goal:
      'The translation sweep (vocab_pending_translations, 138) and the extras sweep (vocab_pending_extras, 143) take at most as many words per learner as that learner\'s daily cap still allows, the same rule as the speech sweep in 78c7913 (vocab_pending_audio, 144): vocab_ai_daily_limit() minus the learner\'s claims of the last 24 hours, counted as vocab_claim counts them (translation and extras together). Today both list oldest-first with no per-learner limit, so one learner with a long backlog can fill a batch with words that vocab_claim then refuses, and no other learner is reached. That shape is read from the code, not measured (VOC-004 evidence on #425); the speech sweep\'s starvation was measured (0350, "Built").',
    acceptance: [
      'Measured first, on the local stack, before any change: one learner with 1,000 waiting words plus at least 3 other learners with a few each; the translation sweep\'s and the extras sweep\'s listed / claimed / refused-at-cap counts and how many learners each reached, printed. The same run after the change, printed beside it. If "before" shows no starvation, the card stops and says so.',
      'A migration re-emits vocab_pending_translations and vocab_pending_extras from their latest bodies with the per-learner allowance; nothing else changes (not destructive; through the gate).',
      'Its verify script, with a positive control beside every denial, for each sweep: a learner under the cap has exactly the allowance listed, the oldest first; a learner at the cap has none; another learner is still listed; claims older than 24 hours and speech claims do not count. Verify scripts 138, 143 and 144 re-run PASS.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'Proposed in VOC-004\'s evidence (#425, 2026-12-23); ranked 3736 by the owner, right after VOC-004.',
  },
  {
    key: 'VOC-005',
    title: 'Lessons: the Save chip saves to Vocabulary, with the 5-word limit',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4600,
    dependsOn: ['VOC-003', 'VIS-009'],
    goal:
      'Inputs 1 and 3: the Save chip (PROG-024, 0255/0256) and the strip button\'s typed form (PROG-022, 0248) save to Vocabulary, with the sentence the phrase sits in. Over the limit, the chip says "Pick up to 5 words" and saves nothing. After saving, the chip shows the translation and ▶ when they are ready, plus Undo; "Add a note" edits the word\'s note.',
    acceptance: [
      'readLessonSelection gains a separate `sentence` field from the nearest block\'s text, cut by a pure lib function with tests, including a sentence that runs across bold text. selectionPhrase\'s return value is unchanged; the word rule is applied beside it, with tests for each VOC-001 example, and the existing 0254 cases still pass.',
      'The chip shows "translation pending" until the lookup answers, then the translation; ▶ appears when audio exists. Undo calls vocab_delete. "Add a note" saves through vocab_edit. The typed form enforces the 40-character phrase limit, the word rule and the 500-character note.',
      'Signed-out visitors still see no save control (0246). Russian text is saved like anything else (0253 Decision 4).',
      'The lesson route\'s first load is measured before and after with `npm run budget:local`, signed out (unchanged) and signed in; the translation and ▶ load on tap; no budget is raised.',
      'e2e/lessonNotebook.spec.ts and e2e/selectionSave.spec.ts are rewritten for Vocabulary. Playwright runs the selection from code in WebKit and Chromium (the 0253 method); the phone matrix is the owner\'s, and cells not run read "not tested". Measured at 360px; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-006',
    title: 'Notebook: two parts, Fixes and Vocabulary',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4610,
    dependsOn: ['VOC-002', 'VOC-003', 'VOC-012', 'VIS-009'],
    goal:
      'Inputs 2, 3 and 4: /my/notebook has two parts. Vocabulary lists the learner\'s words (phrase, translation, ▶, example sentence, note, course chips) with edit and delete. Fixes is as today, plus a "+" that adds the Better line when it fits the limit, and highlighting inside a longer Better line.',
    acceptance: [
      'NOTEBOOK_TABS becomes fixes | vocabulary, and old ?tab= values (phrases, to-try) land on Vocabulary. notebookHref\'s default tab, the three lesson links (NotebookStripButton, NotebookStripDialog, SelectionSaveChip), notebookCopy and notebookView\'s totals follow. To try no longer shows.',
      'Long own notes show marked "not in the Quiz" and can be shortened through vocab_edit, which brings them in (translation and audio then follow VOC-003 and VOC-004).',
      '"+" on a fix calls vocab_add_from_fix. A Better line over the limit shows no "+", only a hint to highlight part of it, which saves through the same rule as VOC-005.',
      'lib/notebook/record.ts drops the said-phrases count, and "notes saved" becomes "words saved". The .txt download (PROG-019) gains Vocabulary. The Studio Guide articles change in the same commit if VOC-012 left anything untrue.',
      'The said kind leaves the readers (owner, 2026-12-20, on VOC-012: 141 copies none and the teacher reads none): lib/notebook/teacherView.ts and LinkedNotebook.tsx drop their said branches, and the learner lines that still name said phrases (myCopy.ts notebookLead, notebookCopy\'s emptyBody) follow. The learner\'s and the teacher\'s notebook measured at 360px.',
      'A migration revokes EXECUTE on notebook_add_note and notebook_edit_note from authenticated (not destructive), applied through the gate with this card\'s push; the owner then runs _vocab_import_own_notes() (VOC-002).',
      'Vocabulary reads through my_vocabulary a page at a time (the 1,000-word learner from VOC-002\'s seeds). Measured at 360px and 1280px, EN and RU, light and dark; `npm run budget:local` before and after; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-007',
    title: 'Quiz: the entry on My learning and the hub at /my/quiz',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4620,
    dependsOn: ['VOC-002', 'VIS-009'],
    goal:
      'Input 8: My learning gains a Quiz entry. With no words it is an invitation to highlight words in a lesson; with words it opens /my/quiz, where course chips pick the words and three buttons start Study, Test and Match.',
    acceptance: [
      'Guarded exactly like /my (a signed-out visitor goes to /login?next=/my/quiz).',
      'Each mode states its minimum and is disabled below it, with the reason: Study 1 word, Test 4 and Match 6, counted on words with distinct translations. Long own notes and words with no translation are not counted.',
      '/my\'s cold-load JS is measured before and after with `npm run budget:local` and grows by no more than 2 KB compressed; the entry adds one call to /my.',
      '/my/quiz is a new English route: the card states its cold-load JS budget and shows the `npm run budget:local` figure proving it, with the Supabase URL the run prints. The mode routes (VOC-008 to VOC-010) are held to it.',
      'Measured at 360px and 1280px, EN and RU; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-008',
    title: 'Quiz: Study, flip cards in rounds',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4630,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9: a flip card shows English and ▶ on the front and Russian on the back. "Know it" and "Still learning" sort it, and each round repeats the cards still being learned until all are known. The state is stored as the word\'s box (0 / 1), so Leitner can take it over later (input 10).',
    acceptance: [
      'Answers go through vocab_set_box; reloading mid-round resumes with the cards still being learned. Order is a seeded shuffle (0007).',
      'The end of the last round says how many words are known, and offers Study again or Test. "Study again" plays every word in the filter and never resets boxes; "Still learning" sets that word to 0, "Know it" leaves its box (0331).',
      'Works with keyboard only (Space flips, 1 and 2 answer) and with a screen reader announcing the back side.',
      'Measured at 360px (`npm run viewport360`), EN and RU, light and dark; the route\'s `npm run budget:local` figure within VOC-007\'s budget; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-009',
    title: 'Quiz: Test, ten questions with a score',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4640,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9, amended by 0336: 10 questions (fewer if the learner has fewer words) mixing three kinds: pick the translation (both directions), fill the gap in the word\'s saved sentence, and true or false. The score and the wrong answers show at the end and are not saved. VIS-009\'s updated mockups are the design reference.',
    acceptance: [
      'lib/vocabulary/test.ts builds a test from the learner\'s words: wrong options come from their other words in the same filter, never from an author list, and never share the right answer\'s translation; it is deterministic for a seed (0007) and tested.',
      'The mix (0336): n = min(10, the words VOC-007 counts). k = floor(n / 3); true or false gets k, typing gets k, pick the translation gets the rest (n - 2k), so 10 is 4 / 3 / 3, 5 is 2 / 2 / 1 and 4 is 2 / 1 / 1. Pick questions split both directions as evenly as the count allows (seeded). No word appears twice in one test. The questions are shown in a seeded order. Tested for n = 4, 5 and 10, and for no repeated word.',
      'Fill the gap: the word\'s saved context sentence with its phrase replaced by one gap; the learner types the English; the Russian translation shows as a hint. A word is eligible only when the folded sentence (lowercase, curly apostrophes straightened, as _vocab_fold) contains the phrase_key exactly once with a word boundary on each side (the character before and after is not a letter, digit or apostrophe). Typing slots go to eligible words first, in seeded order. A word with no sentence (a moved own note, a typed word), a phrase not found at word boundaries ("art" in "start"), a phrase inflected in the sentence ("get rid of" saved, "got rid of" in the sentence) or a phrase found twice falls back to "type the English for this Russian". No inflection or lemmatising. Each rule has a test.',
      'Typed answers (gap and fallback) are checked with the slots normalisation (0014, 0015) against the phrase; Russian is never typed (input 9).',
      'True or false: "<phrase> = <translation>". Of the k statements, half are false (floor or ceil of k / 2, decided by the seed; which ones, seeded). A false statement uses a translation from another of the learner\'s words in the filter, never one equal to the right translation after normalizeSlotAnswer on both sides. The feedback names the right translation. Tested: the false count, and no false statement equal to the truth after normalisation.',
      'Test answers never change a word\'s box (input 10). Nothing about the test is stored.',
      'Measured at 360px, EN and RU, light and dark; keyboard-only run; the route\'s `npm run budget:local` figure within VOC-007\'s budget; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-010',
    title: 'Quiz: Match, six pairs against the clock',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4650,
    dependsOn: ['VOC-007'],
    goal:
      'Input 9, amended by 0336: 6 English–Russian pairs in two columns, English words on the left and their Russian translations on the right; the learner taps a word on the left, then its translation on the right. The timer runs, a wrong tap adds a second, and the personal best per course filter is kept in browser storage (0331). No leaderboards. VIS-009\'s updated mockups are the design reference.',
    acceptance: [
      'Pairs are picked from the learner\'s words in the filter with a seeded shuffle (0007); two words with the same translation never share a round.',
      'Two columns (0336): English on the left, Russian on the right, each column shuffled on its own from the one seed, so a word\'s row never tells its translation\'s row; tested for determinism and for both columns holding the same pairs. A tap on the left selects that word (a second left tap moves the selection, no penalty); a tap on the right with a word selected either matches (the pair leaves play) or is wrong (+1 s, the selection clears). A right tap with nothing selected does nothing and costs nothing.',
      'Keyboard order: the left column top to bottom, then the right column top to bottom; matched tiles leave the tab order. Enter or Space taps.',
      'A tap-tap two-column game built for this card; MatchingRenderer is not reused (it is drag-and-submit, and imports the whole lesson copy module), only lib/items/shuffle.ts is (0331).',
      'Match never changes a word\'s box (input 10). The best-time store is versioned and never throws (the ANON-002 pattern), with a test.',
      'Measured at 360px (`npm run viewport360`) with 6 pairs, among them a 40-character phrase and a 100-character translation, EN and RU, light and dark; keyboard-only run; the route\'s `npm run budget:local` figure within VOC-007\'s budget; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
    notes: '',
  },
  {
    key: 'VOC-013',
    title: 'Vocabulary: an English meaning and a second example per word',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4651,
    dependsOn: ['VOC-003', 'CNT-022', 'AUTH-031'],
    goal:
      'The redesigned Study card (VIS-011, 0345) shows, on its back, a short English meaning and a second example sentence beside the translation. Neither exists today. This card adds them as two nullable fields per word, written by the VOC-003 call, and as optional columns in the course word list, so the card never invents them on the client.',
    acceptance: [
      'A migration (next free number, re-derived) adds a nullable meaning (at most 60 characters) and a nullable example (at most 120 characters) to vocab_words, with a source for each (the call, the course list, or the learner), and to the translation cache and course_words. The CHECKs and a SQL function carry the limits; lib/vocabulary mirrors them with a parity test. Owner-only RLS and the column GRANT rules are unchanged: no new write path from a user session. Schema change: stop and ask at the plan.',
      'The VOC-003 call returns the meaning and the example with the translation, in the same request (no second call per word), still behind VOCAB_TRANSLATION_MODE. The example is a new sentence, not the learner\'s saved one, uses the phrase at word boundaries and is at most 120 characters; a meaning or example that fails the rule is dropped (null), never stored truncated. A failed call still leaves the word with its translation or "translation pending" exactly as VOC-003 does.',
      'Benchmark first: a slice of 30 phrases from the authored courses (idioms, phrasal verbs, a word with several meanings, a typo, an offensive word), run on the model VOC-003 chose. A table of wrong, too-long or off-level meanings and examples, the extra tokens per word and the cost per 1,000 words against VOC-003\'s figure. The owner signs off on the instruction and the numbers before it goes live (the 0261 and VOC-003 precedent).',
      'A capped, idempotent backfill (the 0319 pattern, a cron sweep) fills meaning and example for existing words that have a translation and neither field, oldest first, a fixed number per run. Every call is a provider_usage_events row and counts against the daily cap from VOC-001. Re-running it changes nothing for a word already filled, and a learner\'s own edit is never overwritten. Counts before and after are printed.',
      'The course word list (CNT-022) gains two optional columns, meaning and example, in the course file format, in replace_course_words, in the AUTH-031 Words section and in its CSV import and export; lib/courseWords/words.ts mirrors the limits so a course file fails offline. A list value wins over the AI one. The Studio Guide article for the Words section changes in the same commit.',
      'my_vocabulary returns the two fields; the learner-facing surfaces that do not show them (the notebook, the export) are unchanged except that the .txt and data export include them, with a test. The privacy policy lines for VOC-003 still describe what is sent to Anthropic (phrase and sentence); a line is added only if the request now sends something more.',
      'Applied to hosted only through the gate; verify script with a positive control beside every denial; `npm run check && npm test` exit 0.',
    ],
    notes:
      'Gleb picked this on 2026-12-22 (0345). Schema change, a model-call change and a cost: stop and ask at the plan. VIS-011 depends on it; until it lands the Study card draws no meaning and no second example (a missing field leaves no empty box).',
  },
  {
    key: 'VOC-014',
    title: 'Vocabulary: the meaning and example in the exports, the word-list CSV, and the extras switch',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4654,
    dependsOn: ['VOC-013'],
    goal:
      'The remainder of VOC-013 (owner, 2026-12-22: "move the remainders to a new card", docs/decisions/0346). Migration 143, the v3 call, the nightly sweep and the Studio Words section shipped there; these four pieces did not.',
    acceptance: [
      'The learner\'s Vocabulary .txt download and the account data export include each word\'s meaning and example (and their sources in the data export), with a test; the notebook\'s on-screen list is unchanged.',
      'Studio Words gains a CSV download of the course\'s word list with the five columns phrase, translation, note, meaning, example, in the format the import reads (RFC 4180, a header row); downloading and re-importing the same file previews 0 new, 0 changed. Measured at 360 and 1280 with `npm run viewport360`; a docs/ui-decisions.md entry; the Studio Guide article changes in the same commit.',
      'The course-file importer is run with a course file whose words carry a meaning and an example (scripts/validate-course-file.ts, then scripts/import-lesson.ts on the local stack), and the values are read back from course_words.',
      'The privacy policy line drafted in 0346 Decision 4 is decided by the owner and, if kept, published with its version; only then is VOCAB_EXTRAS_MODE set to on, and the first sweep\'s printed before/after counts and its cost from provider_usage_events go in the evidence.',
    ],
    notes:
      'The fourth line is the owner\'s: publishing the policy and turning the switch on are outward-facing. The first three can ship without it.',
  },
  {
    key: 'VIS-010',
    title: 'Quiz: Match redesign, tiles that snap together',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4652,
    dependsOn: [],
    goal:
      'Gleb redesigned Match on 2026-12-22 (canvas page "Игра Match", 0345). One shuffled grid of 12 tiles (6 pairs); English and Russian tiles told apart by colour; a right pair snaps together and drops into a tray; a wrong pair shakes; the end card counts first-try pairs and lists the ones to look at again. Supersedes the two-column, timed Match of VOC-010 (0344). VOC-010 stays closed.',
    acceptance: [
      'Grid of 4 columns at 760px and wider, 2 below; English tiles violet, Russian tiles yellow (the token mapping, from --brand/--primary and --highlight, is written in the ui-decisions entry; no new colour). Pairs and order are seeded (0007); two words with the same translation never share a round (the VOC-010 rule is kept).',
      'Tap rules: either side first; tapping the same side moves the selection; tapping the selected tile clears it; tiles are disabled while a pair animates.',
      'Right pair: join, snap, burst, then the pair moves to the tray; the status line says "Yes! en = ru" and is announced in a live region. Wrong pair: red (the destructive token) with a shake and a ✕ for 0.9 s and "Not a pair. Try another one"; the English word counts as missed once, however many wrong taps follow.',
      'End card: "Everything fits!", "K of 6 on the first try", and "Look again at: …" when any were missed; Play again reshuffles. Match never moves a box.',
      'Timer and personal best are removed: the best-time store (lib/quiz/matchBest.ts), its tests and its copy on the hub ("Your best is kept in this browser", and its figure) go; the stored key alliengll.quiz.matchBest.v1 is cleared once on load, guarded, and nothing replaces it.',
      'Keyboard: Tab order follows the grid; Enter or Space picks; matched tiles leave the tab order. All animation is off under prefers-reduced-motion and the state changes stay visible (colour, ✕, tray).',
      'Measured at 360px and 1280px, light and dark, EN and RU, with `npm run viewport360` (the printed scrollWidth/innerWidth in the evidence); a 40-character phrase and a 100-character translation each fit a tile. `npm run budget:local` for /my/quiz/match within the hub\'s budget (0341), with the Supabase URL the run prints. A docs/ui-decisions.md entry supersedes VIS-009\'s Match entry and the 0344 entry, with the index regenerated; the tests of the removed store are deleted, not skipped; `npm run check && npm test` exit 0.',
    ],
    notes:
      'The design reference is the owner\'s canvas, pages "В стиле Floyd" and "Игра Match" (0345): its look is a reference, not a source of colours; the canvas hexes are not copied, tokens are used. Ranked after VOC-010 and before VOC-004.',
  },
  {
    key: 'VIS-011',
    title: 'Quiz: Study redesign, a card with the lesson sentence',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4653,
    dependsOn: ['VOC-013'],
    goal:
      'Gleb redesigned Study on 2026-12-22 (canvas page "В стиле Floyd", 0345). The shipped flip card shows the word alone and then the translation alone, so the learner loses the original. The new card shows the word with its lesson sentence on the front, and the translation, the meaning and a second example on the back. VOC-008 stays closed; this supersedes its card (0342).',
    acceptance: [
      'Front: the phrase; the saved context sentence with the phrase marked (the 0336 gap rule: an exact match at word boundaries; otherwise the sentence shows unmarked; no sentence: the front shows the phrase alone); the source pill (the lesson title, or the course name for an own note with no lesson); the ▶ button, hidden while VOC-004 is deferred and no clip exists, and never blocking the card.',
      'Back, exactly as the canvas draws it (the phrase itself is not repeated there): the translation, the meaning and the second example (from VOC-013). A missing field leaves no empty box.',
      'A stack of two cards behind while more remain; the round label, the dots (know it / still learning / to come) and "N of M"; the end-of-round and the all-known states with the canvas copy, EN and RU.',
      'Keys: Space or Enter flips; 1 is Still learning and 2 is Know it, only after the flip; focus returns to the card after an answer. The flip animation is off under prefers-reduced-motion. A screen reader announces the back side.',
      'Box rules are unchanged from VOC-008 and 0331 ("Study again" never resets boxes; Still learning sets 0, Know it sets max(box, 1)); answers still go through vocab_set_box.',
      'Colours: red is the existing destructive token; green is the existing success token pair (--success, --success-subtle, in :root and .dark, app/globals.css), which already has a dark value, so no token is added; no other new colour.',
      'Measured at 360px and 1280px, light and dark, EN and RU, with `npm run viewport360` (the printed scrollWidth/innerWidth in the evidence); `npm run budget:local` for /my/quiz/study within the hub\'s budget (0341). A docs/ui-decisions.md entry supersedes the VIS-009 Study entry and the 0342 entry, with the index regenerated; `npm run check && npm test` exit 0.',
    ],
    notes:
      'Depends on VOC-013 for the meaning and the second example; the front and the flip can ship earlier only if the owner says so. The design reference is the owner\'s canvas (0345). Ranked after VOC-010 and before VOC-004.',
  },
  {
    key: 'SHELL-043',
    title: 'The English surface is called Floyd',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 4656,
    dependsOn: [],
    goal:
      'Owner, 2026-12-22: the product\'s name is Floyd, tagline "born to speak" in both languages. Supersedes 0161 for the name and 0156 Decision 11 for the tagline.',
    acceptance: [
      'Every learner-visible "Alina Cher" that means the product reads "Floyd": wordmarks, tab titles, og:site_name, share cards and share texts, the calendar feed name, the notebook text file. Alina the person (bio, photo, social links) is unchanged.',
      'A printed rg for "Alina Cher" over app, lib and e2e, comments excluded, finds nothing; the same rg before the change printed a non-zero count.',
      'Internal names stay (surface-alina, lib/alliengll, AlinaMarks, storage keys, cookies). Colloquiz, the domain, the legal pages and the email templates are unchanged (MIG-014, MIG-022).',
      'docs/handoff.md and CLAUDE.md say Floyd; a decision file; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'VIS-012',
    title: 'The Floyd logo in every English header (option 7b)',
    milestone: 'M4',
    epic: 'VIS',
    type: 'task',
    rank: 4657,
    dependsOn: ['SHELL-043'],
    goal:
      'The owner picked option 7b (https://claude.ai/artifact/NgNP4AQei5RJhjtHbBufG7#v7b): the furry dinosaur, "Floyd" whose "o" is a recording timer in a smooth rainbow, and "born to speak".',
    acceptance: [
      'One FloydLogo component draws it on the landing, the sign-in screens (full, with the tagline) and BandTopBar (compact, no tagline).',
      'On hover or keyboard focus the spikes turn yellow, the dinosaur bobs, the sound waves flicker and the timer runs; under prefers-reduced-motion only the spikes change.',
      'The accessible name is exactly "Floyd".',
      'viewport360 prints 360/360 for /, /courses, a course page, a lesson, /my and the English sign-in, EN and RU, light and dark, signed out and signed in where the page allows it.',
      '`npm run budget:local` passes for every English route with no budget raised; a docs/ui-decisions.md entry; `npm run check && npm test` exit 0.',
    ],
  },
  {
    key: 'SHELL-044',
    title: 'The EN/RU choice is saved in the account and follows a signed-in learner to another device',
    milestone: 'M4',
    epic: 'SHELL',
    type: 'task',
    rank: 4658,
    dependsOn: [],
    goal:
      'Later run 2 of docs/decisions/0361 (owner spec docs/design/my-learning/floyd-my-learning.md, section 4: "For signed-in learners, save it in the account, so it also works on another device"). Today the one saved choice is the colloquiz_landing_lang cookie (lib/alliengll/surfaceLang.ts), so a learner who picks RU on a phone sees EN on a laptop. The switch itself is on every Floyd page (#450, #451, #452, #454).',
    acceptance: [
      'A migration adds a nullable profiles column for the interface language, CHECK (\'en\', \'ru\'), with its own column GRANT for authenticated if the app writes it from a user session (migration 006\'s allow-list rule), or no GRANT if a SECURITY DEFINER RPC writes it; never an INSERT or DELETE grant on profiles (119). Not destructive; applied through the hosted-apply gate.',
      'Its verify script, with a positive control beside every denial: a learner can set and read their own value; cannot set another learner\'s; a value outside en/ru is refused. Verify 119_profiles_no_reinsert.sql re-runs PASS.',
      'delete_my_account clears the column (or the plan shows why the anonymised row may keep it); its verify script re-runs PASS.',
      'The precedence is decided at the plan and recorded in a decision file: which wins when the cookie and the account disagree on sign-in, and what a signed-out switch does to the account value after sign-in. A pure lib function decides it, with tests for each case.',
      'Switching while signed in writes both the cookie and the account; signing in on a second browser opens every Floyd page in the account\'s language, shown in e2e with two browser contexts. Switching still keeps answers, a draft and a recording (the 0364 e2e re-runs green).',
      'The landing and the free lesson still render without an authenticated Supabase session; `npm run budget:local` printed for /, the free lesson and /my, with no budget raised.',
      '`npm run check && npm test` exit 0.',
    ],
    notes: 'A schema change on profiles: stop and ask at the plan; the owner merges it (0361 "Later runs", item 2). Filed by the owner on 2026-12-25 after #454.',
  },
  {
    key: 'VOC-016',
    title: 'Quiz: six ready-made words for a learner with no saved words',
    milestone: 'M4',
    epic: 'VOC',
    type: 'task',
    rank: 4659,
    dependsOn: [],
    goal:
      'Later run 3 of docs/decisions/0361; owner spec docs/design/my-learning/floyd-my-learning.md section 7: "No saved words: the modes run on six ready-made words, and the text says so." A learner with no saved words can try Study, Test, Match and Dino Doors on six words of ours, and the Quiz block on /my says «Ещё нет своих слов? Попробуйте игры с шестью нашими.» / "No saved words yet? Try the games with six of ours."',
    acceptance: [
      'The owner picks the six words (with translations, and an example sentence where a mode shows one) before the build; they are recorded in the card\'s plan and in a decision file.',
      'The six words live in one module (or one seeded table, decided at the plan), are the same for everyone, and are never written into the learner\'s Vocabulary: nothing is saved, counted, translated or charged for them (no vocab_claim, no AI or speech cost).',
      'With zero saved words each of the four modes opens directly from its /my button and plays on the six; with one or more saved words the modes use only the learner\'s own, as today. A test covers the switch-over at 0 and 1 word.',
      'The Quiz block\'s text uses the spec\'s "no words" line in EN and RU; with words it shows the real count with correct plurals (1 слово / 2 слова / 5 слов; «Потренируйте своё слово» for one).',
      'viewport360 printed for /my and each Quiz mode with zero words, EN and RU; `npm run check && npm test` exit 0.',
    ],
    notes: 'Filed by the owner on 2026-12-25 after #454. The words are the owner\'s pick, so the card stops at the plan until they are given.',
  },
  {
    key: 'PROG-030',
    title: 'My learning: the "where you stopped" line, from a per-lesson text the author writes in Studio',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 4659.5,
    dependsOn: [],
    goal:
      'Later run 4 of docs/decisions/0361; owner spec docs/design/my-learning/floyd-my-learning.md section 5: the main block on /my shows one line about where the learner stopped ("You stopped at the hotel reception. Let\'s go on." / «Вы сейчас у стойки отеля. Продолжим?»). "The line … needs its own text for each lesson. If there is no text, hide the line." The main block itself shipped in #450 (0362) without the line.',
    acceptance: [
      'The author writes the line per lesson in Studio, in EN and RU (the interface-language pair, since the /my chrome follows the saved choice); where the field lives (the lesson or its version, and whether it publishes with the version) is decided at the plan and recorded in a decision file. A schema change goes through the hosted-apply gate.',
      'The line is authored content: it is never generated, and a lesson with no text for the saved language shows no line (the main block is unchanged). Tests cover text present, text missing, and text present in one language only.',
      'The /my main block shows the line for the lesson the Continue button opens, read through the existing learner-home data path, with no new entitlement logic.',
      'The Studio Guide article for lesson editing (lib/studioGuide/articles.ts) names the new field in the same commit; articles.test.ts passes.',
      'viewport360 printed for /my with a long line in EN and RU; `npm run check && npm test` exit 0.',
    ],
    notes: 'Needs the partner\'s texts to be useful; the build can ship with the field empty, since an empty field hides the line. Filed by the owner on 2026-12-25 after #454.',
  },
  {
    key: 'VOC-011',
    title: 'Quiz: Leitner boxes in Study (after the MVP)',
    milestone: 'M4',
    epic: 'VOC',
    type: 'decision',
    rank: 4660,
    dependsOn: ['VOC-008'],
    goal:
      'Input 10, the owner\'s open question: does Leitner fit the Quizlet approach? It does in principle: Quizlet\'s own flashcards offer spaced repetition (Repeat / Hard / Okay / Easy), and Leitner would drive Study only, with Test and Match staying free practice. This card decides box count, intervals, what a wrong answer does and what "due" means, from how learners actually use the MVP.',
    acceptance: [
      'Usage from the MVP is printed first: words per learner, Study activity per week (from box_changed_at, VOC-002), the share of words marked known (an admin-only read, no new tracking).',
      'Options with their costs: 5 boxes at 1/3/7/14/30 days, Quizlet\'s four ratings, or keep the MVP. The owner picks; the handoff\'s SRS line is rewritten in the same commit if Leitner goes in.',
      'The build card follows from the pick and is added to backlog.mjs in the commit that records it.',
    ],
    notes: 'Ranked last on purpose; the owner may park it in Hold until the MVP has users.',
  },
  {
    key: 'PROG-031',
    title: 'Keep Talking: the small fixes left open by run 1',
    milestone: 'M4',
    epic: 'PROG',
    type: 'task',
    rank: 4659.7,
    dependsOn: [],
    goal:
      'Run 1 of Keep Talking (#458, docs/decisions/0366) shipped with minor notes from its UX, UI and code reviews left open. Fix them in one pass, on the game page /my/keep-talking, without changing the flow or the look beyond what each line names.',
    acceptance: [
      'A tapped button no longer keeps its hover grey on a touch screen: the panel buttons\' `hover:bg-muted` (KeepTalkingPlayer.tsx BUTTON_CLASS) applies only where hover exists (`[@media(hover:hover)]:hover:bg-muted` or the repo\'s existing pattern); "Finish" during rec and "Another question" after a tap look like the other enabled panel buttons, shown by viewport360 screenshots of think and rec after a tap.',
      'A take the browser refuses to play shows a line saying so (in EN and RU, from the game\'s copy module) instead of silently going back to Play (TakeResult.tsx); a test or e2e step covers the refused play.',
      'The locked page\'s intro no longer describes controls that are not on it: it gets its own locked wording in EN and RU, or the intro is left out on the locked page; decided at the plan.',
      'getBonusWords\' docblock says a list longer than 1,000 words is truncated on purpose (its siblings throw).',
      'A docs/ui-decisions.md entry for the visible changes, with the index regenerated; viewport360 printed for each state touched, EN and RU; `npm run check && npm test` exit 0.',
    ],
    notes: 'Filed by the owner on 2026-12-25 after #458. Run 2 ("Get feedback", the bonus words lighting up) is a separate card once its open questions are answered.',
  },
];

export function rankOf(key) {
  const card = CARDS.find((c) => c.key === key);
  if (!card) throw new Error(`Unknown card key: ${key}`);
  return card.rank;
}

export function cardsInMilestone(milestoneKey) {
  return CARDS.filter((c) => c.milestone === milestoneKey).sort((a, b) => a.rank - b.rank);
}
