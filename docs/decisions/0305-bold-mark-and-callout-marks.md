# 0305 — Bold in lessons, gap instructions in the prompt style, callout highlights in the callout's colour

Owner, 2026-12-10, ad hoc, with a screenshot of a gap exercise whose instruction looks like its text.

## Owner's calls (asked in the session)

1. Callout boxes keep their colours (Tip green, Note violet, Warning amber). Only the formatting
   inside follows the box.
2. A gap exercise's instruction is semibold by itself. No Bold button in exercise prompts: they are
   plain strings, and five of the six exercise layouts already drew the prompt semibold
   (`PROMPT_TEXT_CLASS`); only `SlotsRenderer` did not.

## Decisions

1. **A fifth inline mark, `strong`** (`lib/lessons/inline.ts`), widening the closed set of 0020 and
   0022. It combines with every other mark, A and B included. No migration: no SQL names a mark
   (`grep -i mark supabase/migrations/*.sql`). It is available wherever the rich-text field is.
   Headings, table headers and voice and writing prompts are already semibold, so there bold is only
   a step from 600 to 700.
2. **Ctrl/Cmd+B, and pasted bold is kept.** It used to be dropped. Bold is the effective weight, as
   in `lib/feedback/paste.ts`: an inline `font-weight` decides when there is one, so Google Docs'
   normal-weight `<b>` wrapper does not turn a whole paste bold.
3. **Highlight A's and B's buttons carry their own underline**, solid and dashed. The Bold icon is a
   "B" too, and the two buttons looked the same (seen in a screenshot of the first version).
4. **Gap instruction.** `splitSlotsLead` (0287) now runs for typed gaps as well as drag, and the
   lead is drawn in `PROMPT_TEXT_CLASS`. 0287's trade-off now costs more: a prompt that opens with
   dialogue and has no instruction gets its first line in semibold. In `authored/courses/*.json`, 495 of
   567 gap prompts have a lead; a pattern check of those (speaker name, opening quote, no closing
   punctuation, over 110 characters) found no dialogue.
5. **Callout highlights** (`app/globals.css`, "Callout highlights"). Rules on
   `[data-callout] [data-mark]`; the player's box and the Studio field both carry `data-callout`, so
   the author sees the learner's colours. A stays solid and B dashed (0024 Decision 2). The tint is the variant's
   `-border` token at 30%: computed for the warning text, 40% gives 4.49:1 in the light theme, under
   AA.

## Found while measuring

**The underscore.** The first version used Tailwind classes, `[&_[data-mark=mark_a]]`. Tailwind writes an underscore inside brackets as a
space: compiled with tailwindcss 4.3.0 it is `[data-mark=mark a]`, which matches nothing. The unit
test passed, because it only looked for the class name; the browser showed violet highlights. The
rules are now plain CSS, and the test runs their selectors.

**The budget.** The first version put both lesson routes over budget (`npm run budget:local`, local
stack): true-or-false 273,746 → 276,025 B of 274,432, applied-practice 302,503 → 304,782 B of 303,104.
Neither moving the classes to CSS (-148 B) nor dropping the Bold icon from Studio (0 B) fixed it.
Listing the route's chunks did: the build had split one chunk (19,695 B, 62,279 characters) into two
(12,559 + 8,128 B) with no new module in it. Making `InlineContent.tsx` smaller, which holds the same
behaviour in less code, put the chunk back together at 62,280 characters: 273,783 and 302,540 B, +37 B
each, every route within budget. That the bundler splits at a size threshold is an inference from
these runs, not read from its source. **The next few characters added to the player's first load may
split it again:** both routes have about 600 B left.

## Deploy order

A lesson published with `strong` does not parse on a build from before this commit. Deploy first,
then use bold. After that, rolling back past this commit breaks those lessons.

## Not done

The course import prompt (`prompts/course-import/system-v2.md`) still names four marks, and the
platform-script converter still maps the script's bold to emphasis.

## Revisit if

An author needs bold on single words in an exercise prompt: prompts would have to become inline
content, which is a schema change.
