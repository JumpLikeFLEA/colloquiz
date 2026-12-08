# 0301 — Lean session context: CLAUDE.md and handoff.md state the present, the index is searched

Status: decided by the owner in an ad hoc session, 2026-12-08 ("Each session's memory is already
filled up to 19 percent because of memory files … Optimize them to shrink the context usage of
working sessions"; on the plan: "Yes, all three"). No issue. Revises 0299 Decision 1.

## Context

Every session loaded, through CLAUDE.md's `@` imports, 103,261 bytes (`git show HEAD:<file> |
wc -c` at 52d95e2): CLAUDE.md 36,432, docs/handoff.md 45,356, docs/ui-decisions-index.md 21,141,
AGENTS.md 332. `scripts/session/context-guard.mjs` sets the soft limit at 40% of context
(`SOFT_LIMIT_FRACTION = 0.4`), so whatever loads at start comes out of a session's working room
before the handoff fires. The owner reported 19% used at start; that figure includes the
harness's own system prompt and tool definitions, which this repo does not control.

Both prose files had grown by accretion: each rule carried its history ("Superseded…",
"Changed…", "Extended…"), answered open questions stayed in place struck through, and feature
progress notes ("built, PROG-…, migration …, applied to hosted …") sat beside the rules.

## Options

1. Leave as is.
2. Rewrite both files to state only what is true now, each rule keeping its pointer to the
   decision that made it; move on-demand procedures (planning brief, the owner's interrupt
   prompt) out of the always-loaded file.
3. As 2, and stop loading the ui-decisions index, replacing it with a rule to search it.

## Decision

1. **Option 3.**
2. **docs/handoff.md is rewritten to the present.** Every section heading is kept, and so are
   the bold phrases code comments cite by name ("Preview, precisely", "Display the best score,
   always", "Launch bar", "Completion is the product", …; checked with `grep -F` over 26 cited
   phrases, none missing; three other cited names, "The two surfaces", "Ops & resilience" and
   "settled input 3", were already absent before this change). Removed: rule histories, answered open questions, feature progress
   notes, the SHELL-004 spike story. The file's full previous text is kept verbatim in
   `docs/handoff-history.md`, which no session loads; where the two disagree, handoff.md wins.
3. **CLAUDE.md is rewritten to the present.** Every working-agreement item, the hosted-apply gate
   (only its sentence on the 2026-10-16 history levelling removed), every standing rule, the
   board workflow with its evidence template, the return-to-chat list and the session-handoff
   procedure and template stay. The repo map keeps what each area is for and the warnings, and
   drops feature history. The "Latest applied" line keeps the last recorded number and the rule
   to re-derive it. The session-handoff procedure stays in CLAUDE.md on purpose: at the hard
   limit the hook denies every tool call outside a git/gh allowlist, Read and Skill included
   (`context-guard.mjs`, the HARD branch), so the procedure must already be loaded.
4. **Moved out:** the planning brief to the project skill `.claude/skills/planning-brief/`
   (loaded only when invoked; its description is all a session carries), the owner's interrupt
   prompt to `docs/session-prompts.md`.
5. **The index is no longer imported** (revising 0299 Decision 1, which chose Option 3 there:
   "import a generated one-line index"). CLAUDE.md's "UI decisions" paragraph tells a session to
   search the index for the component, route and feature before changing a surface, then read
   each matching entry in the log. The index is still generated and `npm run check` still fails
   while it is stale. 0299 turned this option down because "a session no longer sees which
   decisions exist"; the owner accepted that cost here for ~21 KB per session.

Result, measured with `wc -c` after the rewrite: CLAUDE.md 24,969 bytes, docs/handoff.md 28,000,
AGENTS.md 332: 53,301 loaded per session, down from 103,261.

## Revisit if

- A session is found "fixing" a recorded UI decision it never searched for: the search rule is
  not working; reconsider loading the index (0299's option) or a shorter form of it.
- A session misses a rule that now lives only in `docs/handoff-history.md`: bring that rule back
  into handoff.md as a present-tense line.
- Either file grows back past ~35 KB: prune it the same way, histories to the decision files.
