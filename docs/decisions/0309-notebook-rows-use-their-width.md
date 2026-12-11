# 0309 — Notebook rows use their width

Status: built, 2026-12-11, ad hoc (owner). No migration, no new dependency, no copy change.
Changes 0300 Decision 7 from `lg` up only; below `lg` its fold stands.

## Context

Owner, 2026-12-11, on the Fixes tab of `/my/notebook` on a desktop: the card has odd proportions, the
"Why?" text is small for the card, and most of the card is blank. Everything in a row stood in one
column, with a 44px line for "Why?" and another for Delete, in a card 992px wide.

## Owner's call (2026-12-11, on the plan in the session)

All six steps below, including the explanation standing open on a desktop. The log entry for
PROG-025 said not to show it open, because the partner asked for "tap and open, like the feedback".
The other option was to keep the fold everywhere and put the fixes in a grid of smaller cards.

## Decisions

1. **From `lg`, a fix has two columns:** what was said and the correction on the left, the
   explanation on the right, open. The English column only widens at `lg` (`columnLayout.ts`), so
   there is no spare width below it.
2. **Below `lg` the "Why?" fold stays**, closed on load.
3. **The explanation is in the HTML twice**, one copy `display: none` at every width. A closed
   `<details>` cannot be opened by a plain width rule, and opening it with a script would cost client
   JS. A hidden copy is not read aloud by a screen reader.
4. **Explanation and "Why?" are 14px**, the explanation in the normal text colour (12px muted before).
5. **The source and the row's buttons share a line.** The source takes its own line when less than
   10rem is left for it, and Edit and Delete always stay together. The summary card keeps its layout.
6. **The correction marks its changed words and the quote is struck through**, as the feedback card
   does (0302), with the same `changedWords`.
7. **To try is two phrases to a line from `lg`.**

## Revisit if

- The partner wants the explanation behind a tap on a desktop too.
- Real explanations run long: one near the 600-character cap makes a row taller than the old closed one.
