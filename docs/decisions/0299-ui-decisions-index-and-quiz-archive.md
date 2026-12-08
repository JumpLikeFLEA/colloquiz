# 0299 — ui-decisions.md: a generated index in every session, quiz entries archived

Status: decided by the owner in an ad hoc session, 2026-12-08 ("yes, do steps 1 and 2";
"now do step 3, archive the quiz entries"). No issue. Decision 1 revised by 0301: the index is
searched, no longer loaded.

## Context

`docs/ui-decisions.md` was @-imported by CLAUDE.md, so all of it loaded into every
session: 357,345 bytes, 237 entries (measured with `Get-Item` and a count of `- ` entry
lines before this change). It was the largest auto-loaded file by far (CLAUDE.md 35,516
bytes, docs/handoff.md 46,085).

0280 Decision 5 left the log's entries unchanged when the quiz platform was frozen; its
quiz-only entries were listed in `docs/colloquiz-legacy.md` but stayed in the log.

## Options

1. Keep the import (status quo): every session pays for the whole log.
2. Drop the import and rely on a CLAUDE.md rule to search the log: cheapest, but a session
   no longer sees which decisions exist.
3. Import a generated one-line index and read full entries on demand.
4. As 3, and move the quiz-only entries out of the log.

## Decision

1. **Option 3** (commit a7b000f). CLAUDE.md imports `docs/ui-decisions-index.md`, written
   by `scripts/ui-decisions-index.mjs` (one line per entry: its text up to the dated
   parenthetical). `npm run check` runs the script with `--check` and fails while the
   index is stale. A session reads the full entry in the log before touching that surface.
2. **Option 4** (this decision, revising 0280 Decision 5's "not changed: the entries in
   docs/ui-decisions.md"). The 16 entries `docs/colloquiz-legacy.md` listed as quiz-only
   moved verbatim, in order, to `docs/ui-decisions-colloquiz.md`, which no session loads.
   The log went from 237 to 221 entries (357,345 bytes before step 1 to 340,044 after the
   move, script output); the index to 20,979 bytes.
3. "Body font: Geist", also listed there, stays in the log: the Montserrat entry (0219)
   supersedes it by position ("the first entry") and it still describes Colloquiz's font.
4. The archive takes no new entries: the frozen platform gets no new UI. Shared surfaces
   (sign-in, legal pages, account export and deletion, error boundaries) stay in the log.

## Revisit if

- The index grows past ~40 KB: shorten the per-line summary, or archive superseded
  entries the same way.
- M6 removes the quiz platform: delete `docs/ui-decisions-colloquiz.md` with it.
- A session is found "fixing" a recorded decision it never opened: the on-demand read is
  not working, and the rule or the index needs to change.
