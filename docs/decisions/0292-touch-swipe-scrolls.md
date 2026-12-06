# 0292 — Phone: a swipe that starts on a drag chip scrolls the page

Date: 2026-12-06. Card PLAY-023 (#368), proposed in 0288. Code:
`app/components/lesson-player/practice/useLessonPlayerSensors.ts`, the draggables in
`SlotsRenderer`, `MatchingRenderer`, `BucketRenderer`, `OrderingRenderer`.
Run: `scripts/touch-swipe-local-run.ts` (local stack, `next build` + `start`, Chromium Pixel 7 at 360, CDP touch).

## Context

The sensor hook said a normal swipe scrolls and only a 200 ms hold drags. 0288 measured otherwise
on a placed gap word. Reproduced before any change on all four (60 px swipe up, 6 steps of 16 ms, no hold):

| target | captured | scrollY | card |
|---|---|---|---|
| placed drag-gaps word | pointerdown → PointerSensor | 1106 → 1106 | changed (word moved) |
| drag-gaps bank chip | pointerdown → PointerSensor | 952 → 952 | changed (drag started) |
| ordering handle | pointerdown → PointerSensor | 2326 → 2326 | changed (drag started) |
| matching bank chip | pointerdown → PointerSensor | 3766 → 3766 | changed (drag started) |

## Cause (re-derived from source)

`@dnd-kit/core` 6.3.1 `PointerSensor.activators` (`core.esm.js`, `onPointerDown`) checks only
`isPrimary` and `button === 0`, not `pointerType`. A touch press is a primary pointer, so the
PointerSensor (distance 5) armed on touch before the TouchSensor's 200 ms hold. Separately, every
draggable had `touch-action: none` (`touch-none` on the ordering handle), so the browser could not
pan from it whichever sensor won.

## Decision

1. `PointerSensor` becomes `MouseSensor` (same `distance: 5`). Touch no longer reaches a distance
   sensor; mouse and pen (which fire mouse events) are unchanged. Keyboard unchanged.
2. Draggables use `touch-action: manipulation` (`touch-manipulation`), so a swipe pans the page. The
   TouchSensor's hold (`delay: 200, tolerance: 5`) is the only way a touch drags; once armed, dnd-kit
   prevents the touchmove.
3. The Studio block list's own `PointerSensor` (BlockList.tsx) is not touched: not a learner chip.

## Measured (after; same script)

Swipe, no hold: captured `touchstart → TouchSensor` on all four, scrollY +45 on each
(1106→1151, 952→997, 2326→2371, 3766→3811), card unchanged. Positive control, 300 ms hold then move
onto a target: TouchSensor, scrollY unchanged, card changed on all four. Quick tap on a placed word:
bank chips 1 → 2 (0288 still holds). Edge mouse at 1280, drag past 5 px: word placed. jsdom: the
"click after a drag is swallowed" test now drives mouse events (the sensor a mouse uses).
`npm run viewport360` on the four-type lesson: 360/360 and 1280/1280. `npm run check && npm test`
exit 0 (3154 tests).

Not measured: WebKit (no touch-move API, e2e/touchDrag.ts; taps only, covered by existing
specs), a real phone, the bucket ("sort") renderer in a browser (same class change), pen input.
`npm run budget:local` not run: no new code, one import swapped.

## Revisit if

A phone shows a hold-drag scrolling the page (Safari treats `manipulation` and a lifted finger
differently), or dnd-kit adds a `pointerType` filter.
