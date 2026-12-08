---
name: planning-brief
description: Produce a planning brief for a chat planning session (board, closed issues, autonomy log, decisions, migrations, deviations, content counts, open questions, in flight). Use when the owner asks for a "planning brief since <date>".
---

# Planning brief

Moved out of CLAUDE.md so it loads only when asked for (docs/decisions/0301).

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

