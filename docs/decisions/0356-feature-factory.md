# 0356 — The feature factory

Status: decided 2026-12-24 (owner's idea and pipeline; details proposed in the project thread).

## Context

The owner wants less of his own time in each feature: a plain-text idea goes to a spec writer
(Opus), a builder (Opus), four reviewers (security, UX, UI, code, on Sonnet) in a loop until all
approve, then an approver (Opus) that merges or escalates. CLAUDE.md said the opposite: never
push, plan first, the owner merges. A merge to main deploys to production.

## Decisions

1. **The loop is a script, not a conversation.** `.claude/workflows/factory.js` is a Claude Code
   dynamic workflow. The order, the round limit and "every reviewer approved" are code, so no
   model can decide to skip one. A reviewer that fails is not an approval.
2. **Questions come before the build, or not at all.** The spec writer can stop with up to 3
   questions while nothing has been spent on building.
3. **A gate runs between the builder and the reviewers** (`scripts/factory/gate.mjs`): `npm run
   check` and the related tests. Reviewers never spend time on a change that does not compile.
   The full suite runs in CI on the pull request.
4. **Reviewers have no shell.** They get the diff, the spec and the builder's screenshots as files,
   and read the code. They cannot change what they judge, and they cannot start servers side by
   side (0285).
5. **Blocking and should-fix findings go back; notes do not.** With every note going back, four
   reviewers would rarely finish. Notes are kept in the run's result.
6. **UX and UI are skipped when nothing visible changed.**
7. **Four rounds at most**, and an earlier stop when neither the builder nor a reviewer moves.
   Then the owner gets the pull request with what is still open.
8. **The approver cannot merge everything.** `scripts/factory/policy.mjs` names what only the
   owner merges: database, payments, access, sign-in, account deletion, legal, dependencies,
   deploy settings, colour tokens, the rules and the factory itself, deleted tests, large changes.
9. **GitHub merges, not a session.** The approver's verdict is a commit status on the exact commit.
   `factory-merge.yml` runs main's copy of the rules, checks CI, and merges only while
   `FACTORY_AUTO_MERGE` is `on`. It starts off: the owner merges the first 5 approved pull
   requests himself, compares his view with the approver's, then turns it on (owner, 2026-12-24).

The round limit (4), the size limit (1,200 lines) and the model and effort per role are starting
values, not measurements.

## What would make us revisit it

- The approver says "merge" on a change the owner would have stopped.
- Runs often end at the round limit, or reviewers' findings are mostly disputed.
- The owner-only list stops changes that never needed him.
