# 0296 — Sort into groups: a placed statement gets a violet frame (PLAY-026)

## Context

The partner's notes doc (point 8, a screenshot of "Who or what was it: Zoe, the DJ or the dog?"):
statements already placed in a group looked the same as those still in the pool. In
`BucketRenderer.tsx` a statement chip had one `border border-border bg-card` look in a group and in
the pool; only the selected chip added `border-brand bg-brand-subtle`, appended to the same class
string as `border-border`, so which border won depended on CSS order. Matching slots already have a
filled state before Check (0258: `border-brand bg-brand-subtle/40`).

## Options

1. A placed chip takes the matching slot's filled look; the selected chip adds 0258's ring.
2. A different marker for placed chips (an icon, a dashed pool border).

## Decision

1. Option 1. One helper, `statementChipStateClassName`, returns exactly one class set per state:
   before Check, selected `border-brand bg-brand-subtle ring-2 ring-brand/30`, placed
   `border-brand bg-brand-subtle/40`, pool `border-border bg-card`; after Check, today's right/wrong
   sets, wherever the statement sits. The competing `border-border` + `border-brand` string is gone.
2. Selected vs placed is not carried by colour alone: the selected chip has a 2px ring outside its
   border, the placed one none (0258's precedent). Placed vs pool also differs by position (inside a
   group box).
3. No `aria-pressed` for the selection: dnd-kit's `useDraggable` attributes already set
   `aria-pressed` (its drag state) and are spread after the component's own props, so a second
   value would be overwritten. The selection's screen-reader state is unchanged from before.

## Measured

`scripts/sort-placed-local-run.ts` (local stack, `next build` + `start`, Edge; see the
docs/ui-decisions.md entry for the figures). The first run read the selected chip's border and fill
as the pool's while its ring was present: the read came within `transition-colors`' 150 ms (the ring,
a box-shadow, is not transitioned). With a 400 ms settle every state read as intended.

## Revisit if

The selection needs its own announced state (for example a non-dnd-kit tap path), or the sort
renderer's chips move to the drag-gaps' 2px borders.
