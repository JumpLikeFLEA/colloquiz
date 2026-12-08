# Session prompts

Prompts the owner pastes into a running session. Not loaded by sessions; moved
out of CLAUDE.md (docs/decisions/0301). The procedure they invoke, "Session
handoff", stays in CLAUDE.md.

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
