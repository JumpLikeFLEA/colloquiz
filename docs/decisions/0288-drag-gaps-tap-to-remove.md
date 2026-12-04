# 0288 — Drag gaps: one tap removes a placed word; "Clear all"

Date: 2026-12-04. Ad hoc, owner. Code:
`app/components/lesson-player/practice/SlotsRenderer.tsx` (`DragSlots`,
`GapDropTarget`, `DraggableChip`), `lib/alliengll/copy.ts` (`player.clearAll`).
UI record: docs/ui-decisions.md, "Drag gaps: one tap removes a word, Clear all".

## Context

In a "Drag words into gaps" exercise (`slots`, `input: "drag"`), removing a
placed word took two steps: tap the word (which selected its gap), then tap a
"Clear" button that appeared under the sentence only while a FILLED gap was
selected. The owner reported, on "Max and Kate argue", that the button was
barely visible (`text-xs text-muted-foreground`, a 1px `border-border`, which
is 1.25:1 on the card), sat right beside Check, and moved the card each time it
appeared or went.

## Decision

1. **One tap on a placed word sends it back to the bank and selects its gap**
   (owner). The next bank tap fills that same gap, so replacing a word is still
   two taps. A selected gap is therefore always an EMPTY one: a drop that fills
   the selected gap also ends the selection.
2. **"Clear all"** (owner) returns every word and ends the selection. It sits at
   the far right of the action row, Check at the left, so the two are never side
   by side. It is disabled, not hidden, while nothing is placed, and not rendered
   after Check. Style: `OUTLINE_CTA_CLASS` (2px ink border, `bg-card`,
   `text-foreground`), 48px tall beside Check's 44px; the 4px doesn't show with
   the two at opposite ends (owner).
3. **A keyboard user removes a word with Delete or Backspace** (owner), announced
   by `aria-keyshortcuts`. Space and Enter on a placed word already belong to
   dnd-kit's keyboard drag: its activator `preventDefault`s the keydown
   (@dnd-kit/core 6.3.1, `KeyboardSensor.activators`). Our `onKeyDown` calls
   dnd-kit's first, then handles the two keys it ignores.
4. **Focus after a removal goes to the emptied gap** (owner): the word's button
   unmounts, and focus would otherwise fall to `<body>`. **After "Clear all" it
   goes to the first gap** (chosen here over the first bank word): the bank's
   order is shuffled per attempt, while gap 1 is always the start of the text,
   and with every gap empty it is where a learner continues.
5. **No guard against a click after a drag**, because dnd-kit already swallows
   it. Once a pointer or touch drag has started, `AbstractPointerSensor.handleStart`
   adds a capture-phase `click` listener on the document that stops propagation,
   and `detach()` removes it 50 ms after the drag ends, so React's root listener
   never sees that click. A press that moves less than 5px never starts a drag, so it is a tap and removes the word, as
   intended. The jsdom test `SlotsRenderer.test.tsx` shows the swallowed click,
   with a sub-5px press as its control; the Space keyup is recorded under
   "Measured".
6. The empty gap's button now carries `aria-pressed` for its selection, which
   was shown by colour and ring alone.

Out of scope (owner): typed gaps, matching (its per-slot ✕ and "Return to pool")
and the bucket renderer. No card for them (owner); the card proposed below is
about the shared sensors, not about removing a word.

## Measured

Full figures in the docs/ui-decisions.md entry (`scripts/drag-gaps-remove-local-run.ts`,
local stack; `npm run budget:local`). The ones the decisions rest on:

- Space keyup (Edge, 1280): Space keydown on a placed word set dnd-kit's
  `aria-pressed` to true (a keyboard drag); after the keyup the word was still
  in its gap. No click leaked, so no guard was added. Enter: the same.
- Pointer drags (Edge): a drag onto another gap moved the word; a drag away and
  back onto its own gap left it placed.
- Touch, 360: a quick tap removed the word in WebKit (iPhone 13) and Chromium
  (Pixel 7). In Chromium a 350 ms press moved out and back onto its own gap
  removed nothing. A 60px swipe without a hold, starting on a placed word, was
  taken as a drag by the PointerSensor (the word moved to the gap under the
  finger's end and that gap's word went to the bank; the page did not scroll).
  That comes from the shared sensors and `touch-action: none`, which this change
  does not touch; it was not re-measured on the old code.
- WebKit long-press and swipe: not drivable (e2e/touchDrag.ts).

## Proposed card

"Phone: a swipe that starts on a drag chip scrolls the page". The shared
`useLessonPlayerSensors` has a `PointerSensor` (distance 5) that also takes
touch pointers: in the run above every touch press was captured by it
(`pointerdown → PointerSensor`), so on a `touch-action: none` chip a swipe drags
before the `TouchSensor`'s 200 ms hold is reached. Acceptance: in chromium-pixel at 360, a 60px swipe
without a hold starting on a placed word, a bank chip, an ordering handle and a
matching chip scrolls the page and leaves every placement unchanged, while a
300 ms hold then a move still drags.

## Revisit if

- Learners report removing words by accident when they meant to drag (a tap is
  a press that moves under 5px; on touch too, per "Measured").
- dnd-kit is upgraded: Decision 5 rests on `AbstractPointerSensor`'s
  click-swallowing listener and its 50 ms removal.
