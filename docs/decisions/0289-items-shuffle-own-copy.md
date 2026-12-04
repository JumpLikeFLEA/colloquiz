# 0289 — The lesson player carries its own seeded shuffle (OPS-048)

Date: 2026-12-04. Decided unattended under `--no-approval`; the card's owner
gate chose between A and B, and A was taken (see "Revisit").

## Context

docs/decisions/0280 Decision 2: nothing on the English surface, in Studio or in
shared code may depend on quiz code. `lib/items/shuffle.ts` imported
`shuffleOptions` from `lib/shuffleOptions.ts`, which `docs/colloquiz-legacy.md`
lists as a quiz library that MIG-009 deletes. Every practice renderer reaches it
through `lib/items/shuffle.ts`, so M6 would have broken every lesson. 0007 chose
the reuse before 0280 existed. Smaller case: `scripts/backfill-image-webp.ts`
imported `AVATAR_BUCKET` and `AVATAR_MAX_WIDTH` from `lib/avatar.ts`, which serves
the frozen `/app/settings`.

## Options

- A. `lib/items/shuffle.ts` gets its own copy of the hash and mulberry32 (about
  25 lines); `lib/shuffleOptions.ts` stays quiz-only.
- B. MIG-004 classifies `lib/shuffleOptions.ts` as shared.

## Decision

A. It makes the product independent now and needs no wait on MIG-004. 0007's
"reuse the existing PRNG" clause is superseded; its seed convention
(`${attemptId}:${itemId}`) and the ordering never-identity guarantee stand.
Output is byte-for-byte the same: `lib/items/shuffleGolden.test.ts` pins three
seeds through `shuffleForItem` and `shuffleOrderingIndices`, with values printed
from the code before the change. The backfill script declares the two constants
itself, with a comment saying why.

## Revisit

If the owner prefers B, restore the import and delete the copy. If either PRNG is
ever changed, the golden test fails on purpose: a change reshuffles learners'
open attempts.
