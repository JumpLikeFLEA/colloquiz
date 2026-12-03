# 0280 — The quiz platform is legacy and frozen

Status: decided (owner, chat session of 2026-12-03). Docs only; no code changes.

## Context

The project's main goal has moved to the English courses (the Alina Cher surface,
Studio and the learner area). The project guides still described Colloquiz, the quiz
platform, as the established product carrying a second surface: CLAUDE.md opened
with it, its rules sat among the standing rules every session loads, and README.md
and docs/architecture.md described it first.

docs/decisions/0226 already plans the quiz product's complete removal (M6, Stage 1:
MIG-006..MIG-012), with every step behind MIG-004, the owner's "go" plus a fresh audit.
MIG-004 is open (#297).

## Options

1. **Change only the framing.** The guides say the English courses are the product
   and the quiz platform is legacy and frozen. Removal stays behind MIG-004.
2. **Treat this as MIG-004's go.** Start Stage 1 now; the guides say removal has begun.

Where the quiz-only rules live:

- a. A "Legacy" section in CLAUDE.md, loaded by every session.
- b. A separate `docs/colloquiz-legacy.md`, read only when touching quiz code, with a
  pointer from CLAUDE.md.

## Decision

1. **Option 1.** The English courses are the product. The quiz platform (everything
   under `/app` except the course routes 0109 kept, the question bank, the generator,
   the quiz tables) is legacy. It will be removed under M6 (0226) once MIG-004 is
   decided. MIG-004 stays open; nothing here is its go.
2. **Freeze.** Until removal, quiz code and quiz tables get fixes only for breakage or
   security: no features, no polish, no refactors. Nothing new on the English surface,
   in Studio or in shared code may depend on quiz code, quiz tables or quiz-only
   columns, so Stage 1 can delete them without touching the English product.
3. **Option b.** The quiz-only rules move to `docs/colloquiz-legacy.md`. They still
   hold while the code exists. CLAUDE.md keeps the freeze rule and a pointer.
4. Guides rewritten English-first in the same commit: CLAUDE.md, docs/handoff.md,
   README.md, docs/architecture.md, `.claude/agents/*`, the import-question-batch
   skill, docs/ops/codebase-audit.md. The same commit corrects the stale claims the
   2026-12-03 audit dry run found in those files (docs/audits/2026-12-03-A.md, A1-A4).
5. Not changed: any code; the entries in docs/ui-decisions.md (a dated log); the MIG
   cards; which code is "quiz-only" (MIG-004 classifies that on the day of the go).

## Revisit if

- The owner gives MIG-004 its go: the guides then say removal has started, and
  MIG-009 rewrites them to describe one product.
- A security or breakage fix to quiz code turns out to need more than a fix (a schema
  change, a new dependency): that is the owner's call, not a fix.
