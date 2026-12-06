import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";

/**
 * The one dnd-kit sensor configuration shared by every drag-capable practice
 * renderer (`OrderingRenderer`, `DragSlots` in SlotsRenderer.tsx,
 * `MatchingRenderer`) — extracted verbatim from the three places it was
 * duplicated (docs/decisions/0032 Decision 1 for the first two; 0039 added
 * the third copy, in matching, and noted the duplication was deliberate at
 * the time, matching the repo's own precedent). The values themselves are
 * unchanged by this extraction — this hook only removes the copy-paste, not
 * the reasoning:
 *
 * `distance: 5` on `MouseSensor` keeps a plain tap/click from arming a
 * drag. It is the MouseSensor, not the PointerSensor, on purpose (PLAY-023,
 * docs/decisions/0292): `PointerSensor.activators` has no `pointerType` check, so a
 * touch `pointerdown` armed it after 5px, before the TouchSensor's hold, and a swipe
 * on a chip dragged it instead of scrolling the page. `delay: 200, tolerance: 5` on `TouchSensor` is the touch-scroll
 * answer: a touch has to stay within `tolerance` px for `delay` ms before a
 * drag is armed, so a normal vertical swipe scrolls the page as always and
 * only a deliberate press-and-hold-then-move gesture starts a drag.
 *
 * `KeyboardSensor` takes an optional `coordinateGetter` — `OrderingRenderer`
 * passes `sortableKeyboardCoordinates` (from `@dnd-kit/sortable`) because it
 * operates over a `SortableContext`; `DragSlots` and `MatchingRenderer` have
 * no sortable list, just independent droppables, so they call this hook with
 * no argument and get dnd-kit's own default arrow-key coordinate stepping.
 */
export function useLessonPlayerSensors(coordinateGetter?: KeyboardCoordinateGetter) {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, coordinateGetter ? { coordinateGetter } : undefined),
  );
}
