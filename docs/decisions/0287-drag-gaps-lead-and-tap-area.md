# 0287 — Drag gaps: the instruction ends at a line break; the empty gap alone gets a 44px tap area

Date: 2026-12-04. Ad hoc, owner. Code: `lib/lessonPlayer/slotsLead.ts`,
`app/components/lesson-player/practice/SlotsRenderer.tsx`. UI record:
docs/ui-decisions.md, "Drag gaps: word bank above the text, gap states".

## Context

A "Drag words into gaps" exercise (`slots`, `input: "drag"`) draws its word
bank after the exercise's instruction and before the text with the gaps. The
instruction is not a field of its own: it is the start of the authored prompt.
`splitSlotsLead` took as the instruction only the text before a BLANK line.
The owner's exercise ("Max and Kate argue. Complete the dialogue.", 6 gaps,
`authored/courses/can-men-and-women-be-friends.json`, block `gaps-1`) has a
single line break after its instruction, so its bank sat above the whole
prompt. The course files' drag prompts are written that way: an instruction
line, then the text, separated by one "\n". The data is left as it is.

Separately, the gap boxes were 44px tall (`min-h-11`, the tap-target size) on a
32px line (`leading-8`), so each line grew to the box's height and boxes on
neighbouring lines touched. The fix draws the box 32px tall on a 44px line,
which leaves the tap area to be made 44px some other way.

## Decision

1. **The instruction ends at the first blank line, else at the first line
   break, before the first gap; with neither, there is no instruction.** A
   blank line still wins over an earlier single line break, so an instruction
   of two lines followed by a blank line stays whole.

   Trade-off: a prompt with no instruction that opens with dialogue
   ("Max: Hi.\nKate: I ___ ...") has its first line taken as the instruction,
   and the bank sits after that line. Accepted: the bank still sits above every
   gap, and the authored drag prompts open with an instruction line.

2. **Only the EMPTY gap's button gets a tap area larger than its box**: a
   `::before` on the button, 10px out sideways (the box's padding and border)
   and 8px up and down, so 28px + 16px = 44px tall. The placed chip
   (`DraggableChip`) gets none. It carries `touch-action: none` so it can be
   dragged; a larger hit area would take a scroll that starts near it as a
   drag. Most visitors are on phones, where that costs more than a smaller
   target. The placed chip's target is the box's inside: 28px tall, and the
   box's width less its padding and border (20px), at least 60px for the
   80px-minimum box. WCAG 2.5.8 asks for 24px.

## Measured

Local stack, `npm run dev` under the memory guard, Edge, a scratch course with the
owner's exercise and a two-gap control whose first gap is on its first line (removed
after); the same figures at 360 and 1280:

- Before (the renderer without this change): box 44.0px, line pitch 44px, 0.0px
  between boxes on neighbouring lines; the empty gap's button 60.0x24.0px, because
  `h-full` did not resolve in the box, so taps on the box's padding missed it.
- After: box 32.0px, line pitch 44px, 12.0px between boxes on neighbouring lines.
  Empty gap: tap area 80x44.0px; neighbouring rows' tap areas 0.0px apart (touching,
  not overlapping); 5px above or below each of six boxes hits that gap, 7px out hits
  the text or the neighbouring row's gap. Placed chip: button 28.0px tall (76.9px
  wide for "attractive"), 16.0px between rows.
- Order: instruction, then bank, then "Max: Okay ..." (435 / 447-561 / 573 at 360);
  the control has its bank above the text, with only the "Exercise 2 of 2" pill above.
- `scrollWidth/innerWidth` 360/360 and 1280/1280; `npm run viewport360` 360/360.

Not measured: a phone, dark mode, a drag (taps only), a scroll that starts beside a
placed chip.

## Revisit if

- A drag prompt that opens with dialogue and has no instruction line is
  authored (the bank would land after its first line); the fix then is an
  instruction field, not a cleverer split.
- Learners report missing a placed chip when tapping it, or scrolls taken as
  drags near an empty gap (its extension has no `touch-action: none`, so it
  should not).
