"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Check, RotateCcw, X } from "lucide-react";
import { OUTLINE_CTA_CLASS } from "@/app/(english)/surfaceClasses";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { PROMPT_TEXT_CLASS, SUBMIT_BUTTON_CLASS } from "./practiceClasses";
import { resolveExplanations, scoreItem } from "@/lib/items";
import type { ItemScoreResult, SlotsItem } from "@/lib/items";
import { shuffleForItem } from "@/lib/items/shuffle";
import {
  buildSlotsResponse,
  buildSlotsResponseFromChips,
  clearGapAnswer,
  firstEmptyGapId,
  gapInputWidthCh,
  moveChipToBank,
  moveChipToGap,
  setGapAnswer,
  splitPromptOnGaps,
} from "@/lib/lessonPlayer/slotsResponse";
import { splitSlotsLead } from "@/lib/lessonPlayer/slotsLead";
import { ExplanationDisclosure } from "./ExplanationDisclosure";
import { useLessonPlayerSensors } from "./useLessonPlayerSensors";
import { LineBreaks } from "../LineBreaks";
import type { Restored } from "@/lib/lessonPlayer/restore";

type SubResultById = Map<string, ItemScoreResult["subResults"][number]>;

/**
 * PLAY-004/0032 — `slots` renderer (cloze / word insertion; lib/items/slots.ts).
 * `payload.input` picks the interaction per item — this component dispatches
 * to `TypedSlots` or `DragSlots`, never re-implements normalisation (that
 * stays in slots.ts's `score`, per this card's own acceptance line).
 *
 * Both sub-renderers interleave `gaps` into `payload.prompt`'s text via
 * `splitPromptOnGaps` (docs/decisions/0031) when the authored prompt carries
 * exactly one literal `"___"` per gap; otherwise they fall back to a
 * non-inline gap list (same "renders something usable even for a malformed
 * item" discipline as PracticeBlockPlaceholder) rather than misplacing a gap
 * against the wrong point in the sentence.
 *
 * `drag` is now an ACTUAL pointer/touch drag (`@dnd-kit/core`), reversing
 * 0031's "tap-to-place only" call the same way docs/decisions/0032 reverses
 * 0030 Decision 1 for `ordering` — see 0032 for why that reversal is safe.
 * The full tap flow (tap a gap, then a chip; tap a chip with no gap selected
 * to fill the first empty one) is KEPT, not replaced — it is still the
 * keyboard/no-pointer-gesture path, and both flows go through the identical
 * `moveChipToGap`/`moveChipToBank` pair in lib/lessonPlayer/slotsResponse.ts,
 * so no placement logic is duplicated between them. Unlike matching's
 * REUSABLE right-side pool (0013 many-to-one), a slots chip is CONSUMED once
 * placed: each gap is authored with its own primary word
 * (`acceptedAnswers[0]`) and there are exactly as many chips as gaps, a 1:1
 * assignment, not a many-to-one one — unchanged by this card.
 */
export function SlotsRenderer({
  item,
  attemptId,
  onScore,
  restored,
}: {
  item: SlotsItem;
  attemptId: string;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  /** PLAY-025 (docs/decisions/0298): start checked. Typed: gap id → text;
   * drag: gap id → chip id (lib/lessonPlayer/restore/slots.ts). */
  restored?: Restored<"slots">;
}) {
  const segments = useMemo(
    () => splitPromptOnGaps(item.payload.prompt, item.payload.gaps.length),
    [item.payload.prompt, item.payload.gaps.length],
  );

  return item.payload.input === "drag" ? (
    <DragSlots item={item} attemptId={attemptId} onScore={onScore} segments={segments} restored={restored} />
  ) : (
    <TypedSlots item={item} onScore={onScore} segments={segments} restored={restored} />
  );
}

/** Renders `prompt` with each gap's control interleaved at its `"___"`
 * position (`segments` from `splitPromptOnGaps`), or falls back to the full
 * prompt text followed by a labeled list of gaps when the split failed.
 * `lineClassName` lets a caller widen the line-height around taller/shorter
 * gap controls (docs/decisions/0032 — `TypedSlots` needs more room than
 * `DragSlots`' default so wrapped lines don't collide) without every caller
 * re-declaring the shared text styling. */
/** The prompt's own line style. The drag variant's instruction (its lead) keeps
 * it whatever `lineClassName` the text with the gaps gets: a two-line
 * instruction at the gaps' 44px line height reads as spaced out. */
const LEAD_LINE_CLASS = "mb-3 text-sm leading-8 text-foreground lg:text-base";

/** A 44px line, so a 32px drag gap box, or a typed gap's tap padding, fits its
 * line with room to spare: about 12px between boxes on neighbouring lines. */
const GAP_LINE_CLASS = "mb-3 text-sm leading-[44px] text-foreground lg:text-base";

function GapLayout({
  prompt,
  segments,
  gapCount,
  renderGap,
  lineClassName = LEAD_LINE_CLASS,
  bank,
}: {
  prompt: string;
  segments: string[] | null;
  gapCount: number;
  renderGap: (index: number) => ReactNode;
  lineClassName?: string;
  /** The drag variant's word bank, drawn above the text with the gaps: after
   * the instruction (the prompt's first paragraph, else its first line, before
   * the first gap; `splitSlotsLead`) when there is one, else above the whole
   * prompt. */
  bank?: ReactNode;
}) {
  if (segments) {
    const { lead, segments: body } = bank ? splitSlotsLead(segments) : { lead: null, segments };
    return (
      <>
        {lead !== null && (
          <p className={LEAD_LINE_CLASS}>
            <LineBreaks text={lead} />
          </p>
        )}
        {bank}
        <p className={lineClassName}>
          {body.map((segment, index) => (
            <span key={index}>
              <LineBreaks text={segment} />
              {index < gapCount && renderGap(index)}
            </span>
          ))}
        </p>
      </>
    );
  }

  return (
    <>
      <p className={`mb-3 ${PROMPT_TEXT_CLASS}`}><LineBreaks text={prompt} /></p>
      {bank}
      <div className="mb-3 flex flex-col gap-2">
        {Array.from({ length: gapCount }, (_, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-xs text-muted-foreground">
              {alliengllCopy.player.gapLabel} {index + 1}
            </span>
            {renderGap(index)}
          </div>
        ))}
      </div>
    </>
  );
}

/** PLAY-008 — a gap's sub-part is a few characters inline in a running
 * sentence, not a row of its own, so its "Why?" can't expand directly inside
 * the text without breaking the sentence's reading flow. Instead, every
 * wrong gap gets its own numbered line in a small list directly beneath the
 * whole prompt — as close to "beneath that sub-part" as an inline gap
 * permits, and still one disclosure per gap rather than one for the whole
 * item. */
function GapExplanations({
  gaps,
  subResultById,
  explanationByGapId,
}: {
  gaps: readonly { id: string; acceptedAnswers: readonly string[] }[];
  subResultById: SubResultById;
  explanationByGapId: ReadonlyMap<string, string>;
}) {
  // PLAY-015: every wrong gap is listed with an accepted answer, whether or
  // not it also has an explanation.
  const wrongGaps: Array<{ id: string; index: number; answer: string; explanation: string | undefined }> = [];
  gaps.forEach((gap, index) => {
    if (subResultById.get(gap.id)?.correct === false) {
      wrongGaps.push({
        id: gap.id,
        index,
        answer: gap.acceptedAnswers[0],
        explanation: explanationByGapId.get(gap.id),
      });
    }
  });

  if (wrongGaps.length === 0) return null;

  return (
    <div className="mb-3 flex flex-col gap-1">
      {wrongGaps.map(({ id, index, answer, explanation }) => (
        <div key={id} className="flex items-start gap-2 text-xs text-muted-foreground">
          <span className="mt-4 shrink-0">
            {alliengllCopy.player.gapLabel} {index + 1}: {alliengllCopy.player.correctAnswerPrefix}: {answer}
          </span>
          {explanation !== undefined && <ExplanationDisclosure explanation={explanation} />}
        </div>
      ))}
    </div>
  );
}

function submitButtonClassName(): string {
  return `mt-2 ${SUBMIT_BUTTON_CLASS}`;
}

/** A drag gap's box. Before Check: empty is a dashed violet outline (it is
 * the gap's only boundary, so it must read on the card), filled is the violet
 * fill, selected adds a soft ring (the matching slots' states, 0258), and a
 * chip held over it a solid ring. After Check: green or red. */
function gapControlClassName({
  submitted,
  correct,
  filled,
  active,
  over,
}: {
  submitted: boolean;
  correct: boolean | undefined;
  filled: boolean;
  active: boolean;
  over: boolean;
}): string {
  const base =
    "relative mx-0.5 inline-flex min-h-8 min-w-20 items-center justify-center rounded-md border-2 px-2 py-0 text-sm font-normal transition-colors align-middle lg:text-base";
  if (!submitted) {
    const fill = filled
      ? "border-brand bg-brand-subtle text-brand-text"
      : active
        ? "border-dashed border-brand bg-brand-subtle text-muted-foreground"
        : "border-dashed border-brand bg-card text-muted-foreground";
    const ring = over ? "ring-2 ring-brand" : active ? "ring-2 ring-brand/30" : "";
    return `${base} ${fill} ${ring} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`;
  }
  return correct
    ? `${base} border-success-border bg-success-subtle text-success`
    : `${base} border-destructive-border bg-destructive-subtle text-destructive-text`;
}

/** Compact inline underline style — docs/decisions/0032's typed-gap sizing
 * rule. `py-2.5 -my-2.5` extends the actual (padding-box) touch/click target
 * a few pixels beyond the input's visible underline without the padding
 * enlarging the surrounding line's rendered height: the matching negative
 * margin pulls the box's layout footprint back to where it would sit
 * unpadded, while the padding itself still counts for hit-testing. This is
 * "the touch target can extend via padding/negative margin rather than
 * visual height" — the input LOOKS compact; it is not smaller to tap. */
function typedGapInputClassName({ submitted, correct }: { submitted: boolean; correct: boolean | undefined }): string {
  const base =
    "inline-block max-w-full rounded-sm border-0 border-b-2 bg-transparent px-1 py-2.5 -my-2.5 text-center text-sm leading-none align-baseline lg:text-base transition-colors focus:outline-none disabled:cursor-not-allowed";
  if (!submitted) {
    // The underline is the gap's only visible boundary, so it uses
    // muted-foreground (~5.4:1 on the card), not `border-border`, which is
    // 10% black and left an empty gap nearly invisible (docs/ui-decisions.md,
    // 2026-10-12).
    return `${base} border-muted-foreground text-foreground focus:border-brand`;
  }
  return correct
    ? `${base} border-success-border bg-success-subtle/60 text-success`
    : `${base} border-destructive-border bg-destructive-subtle/60 text-destructive-text`;
}

/**
 * `input: 'typed'` — the ✓/✗ after a checked gap is absolutely positioned
 * (PLAY-013), so it takes no inline space and the sentence's line breaks
 * don't move on Check. A real `<input>` inline at each gap, sized to its own
 * longest accepted answer (`gapInputWidthCh`) so the sentence reads as one
 * flowing line instead of N identical wide boxes forcing ragged wraps. State
 * only ever holds gap ids read off `item.payload.gaps` (via `setGapAnswer`),
 * so `readResponse`'s `unknown_id` is unreachable from here by construction.
 */
function TypedSlots({
  item,
  onScore,
  segments,
  restored,
}: {
  item: SlotsItem;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  segments: string[] | null;
  restored?: Restored<"slots">;
}) {
  const { gaps, prompt } = item.payload;
  const [answers, setAnswers] = useState<Map<string, string>>(() => restored?.state ?? new Map());
  const [result, setResult] = useState<ItemScoreResult | null>(() => restored?.result ?? null);
  const submitted = result !== null;
  const subResultById: SubResultById = new Map(result?.subResults.map((r) => [r.id, r]));
  const explanationByGapId = new Map(
    result ? resolveExplanations(item, result).map((e) => [e.subResultId, e.explanation]) : [],
  );

  function submit() {
    const response = buildSlotsResponse(answers);
    const scored = scoreItem(item, response);
    setResult(scored);
    onScore(scored, response);
  }

  return (
    <div>
      <GapLayout
        prompt={prompt}
        segments={segments}
        gapCount={gaps.length}
        lineClassName={GAP_LINE_CLASS}
        renderGap={(index) => {
          const gap = gaps[index];
          const subResult = subResultById.get(gap.id);
          return (
            <span className="relative mx-0.5 inline-flex items-baseline align-baseline">
              <input
                type="text"
                aria-label={`Gap ${index + 1}`}
                disabled={submitted}
                value={answers.get(gap.id) ?? ""}
                onChange={(e) =>
                  setAnswers((prev) =>
                    e.target.value === "" ? clearGapAnswer(prev, gap.id) : setGapAnswer(prev, gap.id, e.target.value),
                  )
                }
                style={{ width: `${gapInputWidthCh(gap.acceptedAnswers)}ch`, maxWidth: "100%" }}
                className={typedGapInputClassName({ submitted, correct: subResult?.correct })}
              />
              {submitted &&
                (subResult?.correct ? (
                  <Check className="absolute -right-1 top-0.5 size-3.5 text-success" aria-hidden="true" />
                ) : (
                  <X className="absolute -right-1 top-0.5 size-3.5 text-destructive-text" aria-hidden="true" />
                ))}
            </span>
          );
        }}
      />
      {submitted && (
        <GapExplanations gaps={gaps} subResultById={subResultById} explanationByGapId={explanationByGapId} />
      )}
      {!submitted && (
        <button type="button" onClick={submit} className={submitButtonClassName()}>
          {alliengllCopy.player.submit}
        </button>
      )}
    </div>
  );
}

/** A droppable target that isn't any authored gap — where a dragged chip
 * returns to the bank. Authored gap ids come from `SlotGapSchema` (min-1
 * strings an author chooses), so this sentinel only needs to not collide
 * with one in practice; it is never compared against authored content. */
const BANK_DROPPABLE_ID = "__slots_bank__";

/**
 * `input: 'drag'` — the option bank is ALWAYS visible above the sentence with
 * the gaps, after the instruction (`GapLayout`'s `bank`; not gated behind
 * selecting a gap), and every chip and every gap is a
 * `@dnd-kit/core` draggable/droppable. Tap flow is kept alongside it: tap an
 * empty gap to select it (highlighted), then tap a bank chip to fill it; or
 * tap a bank chip with no gap selected to fill the first empty gap
 * (`firstEmptyGapId`). One tap (or Delete / Backspace) on a placed word sends
 * it back to the bank and selects its gap, so the next bank tap refills the
 * same gap; "Clear all" empties every gap (docs/decisions/0288). Only an EMPTY
 * gap is ever selected. Both flows, and every drag drop (chip-to-gap,
 * chip-to-bank, gap-to-gap), resolve through `moveChipToGap`/
 * `moveChipToBank` — this component only ever decides WHICH chip/gap ids to
 * pass in, never how the placement map changes.
 *
 * A drag never also removes the word it moved: once a pointer or touch drag
 * starts, dnd-kit swallows the click that follows (a capture-phase listener on
 * the document, removed 50 ms after the drag ends; @dnd-kit/core 6.3.1,
 * `AbstractPointerSensor.handleStart`/`detach`), and a keyboard drag's Space /
 * Enter keydown is `preventDefault`ed by its activator.
 */
function DragSlots({
  item,
  attemptId,
  onScore,
  segments,
  restored,
}: {
  item: SlotsItem;
  attemptId: string;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  segments: string[] | null;
  restored?: Restored<"slots">;
}) {
  const { gaps, prompt } = item.payload;
  const gapIds = useMemo(() => gaps.map((gap) => gap.id), [gaps]);
  const chips = useMemo(() => gaps.map((gap) => ({ id: gap.id, text: gap.acceptedAnswers[0] })), [gaps]);
  const chipTextById = useMemo(() => new Map(chips.map((chip) => [chip.id, chip.text])), [chips]);
  const shuffledChips = useMemo(() => shuffleForItem(chips, attemptId, item.id), [chips, attemptId, item.id]);

  const [placedChip, setPlacedChip] = useState<Map<string, string>>(() => restored?.state ?? new Map());
  const [activeGap, setActiveGap] = useState<string | null>(null);
  const [draggingChipId, setDraggingChipId] = useState<string | null>(null);
  const [result, setResult] = useState<ItemScoreResult | null>(() => restored?.result ?? null);
  const submitted = result !== null;
  const subResultById: SubResultById = new Map(result?.subResults.map((r) => [r.id, r]));
  const explanationByGapId = new Map(
    result ? resolveExplanations(item, result).map((e) => [e.subResultId, e.explanation]) : [],
  );
  const usedChipIds = new Set(placedChip.values());

  // The empty gap's buttons, by gap id, and the gap to focus after the next
  // render: removing a word unmounts its button (focus would fall to <body>),
  // and "Clear all" disables itself once the bank is full again.
  const gapButtons = useRef(new Map<string, HTMLButtonElement>());
  const pendingFocusGap = useRef<string | null>(null);
  useEffect(() => {
    const gapId = pendingFocusGap.current;
    if (gapId === null) return;
    pendingFocusGap.current = null;
    gapButtons.current.get(gapId)?.focus();
  });

  // Shared sensor config (docs/decisions/0032, extracted to a hook by 0040)
  // — see useLessonPlayerSensors for what each constraint does and why.
  const sensors = useLessonPlayerSensors();

  function submit() {
    const response = buildSlotsResponseFromChips(placedChip, chipTextById);
    const scored = scoreItem(item, response);
    setResult(scored);
    onScore(scored, response);
  }

  function fillFromChip(chipId: string) {
    const targetGap = activeGap ?? firstEmptyGapId(gapIds, placedChip);
    if (!targetGap) return; // every gap already holds a chip -- nothing to do
    setPlacedChip((prev) => moveChipToGap(prev, chipId, targetGap));
    setActiveGap(null);
  }

  function removeChipAt(gapId: string) {
    const chipId = placedChip.get(gapId);
    if (!chipId) return;
    setPlacedChip((prev) => moveChipToBank(prev, chipId));
    setActiveGap(gapId);
    pendingFocusGap.current = gapId;
  }

  function clearAll() {
    setPlacedChip(new Map());
    setActiveGap(null);
    pendingFocusGap.current = gapIds[0] ?? null;
  }

  function handleDragStart(event: DragStartEvent) {
    setDraggingChipId(event.active.id as string);
  }

  function handleDragEnd(event: DragEndEvent) {
    setDraggingChipId(null);
    const { active, over } = event;
    if (!over) return;
    const chipId = active.id as string;
    if (over.id === BANK_DROPPABLE_ID) {
      setPlacedChip((prev) => moveChipToBank(prev, chipId));
    } else {
      setPlacedChip((prev) => moveChipToGap(prev, chipId, over.id as string));
      // A selected gap is always an empty one: filling it by a drop ends the
      // selection, as filling it by a tap does.
      setActiveGap((prev) => (prev === over.id ? null : prev));
    }
  }

  return (
    <div>
      <DndContext
        id={`slots-${attemptId}:${item.id}`}
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingChipId(null)}
      >
        <GapLayout
          prompt={prompt}
          segments={segments}
          gapCount={gaps.length}
          lineClassName={GAP_LINE_CLASS}
          renderGap={(index) => {
            const gap = gaps[index];
            const chipId = placedChip.get(gap.id);
            const subResult = subResultById.get(gap.id);
            return (
              <GapDropTarget
                gapId={gap.id}
                index={index}
                chipId={chipId}
                chipText={chipId ? chipTextById.get(chipId) : undefined}
                submitted={submitted}
                correct={subResult?.correct}
                active={activeGap === gap.id}
                onTapEmpty={() => setActiveGap((prev) => (prev === gap.id ? null : gap.id))}
                onRemove={() => removeChipAt(gap.id)}
                emptyButtonRef={(element) => {
                  if (element) gapButtons.current.set(gap.id, element);
                  else gapButtons.current.delete(gap.id);
                }}
              />
            );
          }}
          bank={
            <ChipBank
              chips={shuffledChips}
              usedChipIds={usedChipIds}
              submitted={submitted}
              onTapChip={fillFromChip}
            />
          }
        />
        <DragOverlay>
          {draggingChipId ? <ChipPreview text={chipTextById.get(draggingChipId) ?? ""} /> : null}
        </DragOverlay>
      </DndContext>
      {submitted && (
        <GapExplanations gaps={gaps} subResultById={subResultById} explanationByGapId={explanationByGapId} />
      )}
      {!submitted && (
        // Check on the left, as in every renderer; "Clear all" at the far
        // right, never beside it. Disabled (not hidden) while nothing is
        // placed, so the row keeps its shape.
        <div className="mt-2 flex items-center justify-between gap-3">
          <button type="button" onClick={submit} className={SUBMIT_BUTTON_CLASS}>
            {alliengllCopy.player.submit}
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={placedChip.size === 0}
            className={`${OUTLINE_CTA_CLASS} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {alliengllCopy.player.clearAll}
          </button>
        </div>
      )}
    </div>
  );
}

/** A gap in the sentence: a droppable zone always, and (when filled) also
 * the draggable chip sitting in it — dragging that chip back out reads as
 * "move", handled by the same `onDragEnd` as every other drop. */
function GapDropTarget({
  gapId,
  index,
  chipId,
  chipText,
  submitted,
  correct,
  active,
  onTapEmpty,
  onRemove,
  emptyButtonRef,
}: {
  gapId: string;
  index: number;
  chipId: string | undefined;
  chipText: string | undefined;
  submitted: boolean;
  correct: boolean | undefined;
  active: boolean;
  onTapEmpty: () => void;
  onRemove: () => void;
  emptyButtonRef: (element: HTMLButtonElement | null) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: gapId, disabled: submitted });

  return (
    <span
      ref={setNodeRef}
      className={gapControlClassName({ submitted, correct, filled: Boolean(chipId && chipText), active, over: isOver })}
    >
      {chipId && chipText ? (
        <DraggableChip id={chipId} text={chipText} index={index} submitted={submitted} onRemove={onRemove} />
      ) : (
        // The box is 32px tall (28px inside its border) on a 44px line. The
        // ::before reaches the box's edges sideways and 8px past it up and
        // down, so the empty gap's tap area is the box's width by 44px
        // without the box filling its line. On the button, not the span: a
        // click on the span's pseudo-element would not reach the button.
        <button
          ref={emptyButtonRef}
          type="button"
          disabled={submitted}
          aria-label={`Gap ${index + 1}, empty`}
          aria-pressed={submitted ? undefined : active}
          onClick={onTapEmpty}
          className="relative flex w-full cursor-pointer items-center justify-center self-stretch before:absolute before:-inset-x-2.5 before:-inset-y-2 before:content-[''] disabled:cursor-not-allowed"
        />
      )}
      {submitted &&
        (correct ? (
          <Check className="absolute -right-1.5 -top-1.5 size-4 rounded-full bg-card text-success" aria-hidden="true" />
        ) : (
          <X className="absolute -right-1.5 -top-1.5 size-4 rounded-full bg-card text-destructive-text" aria-hidden="true" />
        ))}
    </span>
  );
}

/** A chip already placed at a gap — draggable (to move it), and tappable or
 * Delete / Backspace (to send it back to the bank). Space and Enter belong to
 * dnd-kit's keyboard drag, so removing by keyboard needs keys of its own. No tap-area
 * extension past its box, unlike the empty gap: a larger hit area would take a press
 * near it as a tap on the word (docs/decisions/0287). Its `touch-action` is
 * `manipulation` (PLAY-023, 0292): a swipe scrolls the page, a 200 ms hold drags. */
function DraggableChip({
  id,
  text,
  index,
  submitted,
  onRemove,
}: {
  id: string;
  text: string;
  index: number;
  submitted: boolean;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled: submitted });
  const style = { transform: CSS.Translate.toString(transform), touchAction: "manipulation" };

  // dnd-kit's own keydown first (it starts a keyboard drag on Space / Enter),
  // then Delete / Backspace, which it ignores. Not while a keyboard drag is
  // under way: its keys are handled on the document then.
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    listeners?.onKeyDown?.(event);
    if (submitted || isDragging) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove();
    }
  }

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      disabled={submitted}
      aria-label={`"${text}" in gap ${index + 1}. Tap to remove, or drag to move`}
      aria-keyshortcuts={submitted ? undefined : "Delete Backspace"}
      onClick={onRemove}
      className={`flex w-full cursor-grab items-center justify-center self-stretch disabled:cursor-not-allowed ${
        isDragging ? "opacity-40" : ""
      }`}
      {...attributes}
      {...listeners}
      onKeyDown={handleKeyDown}
    >
      {text}
    </button>
  );
}

/** The always-visible word bank. Only unplaced chips render here — a placed
 * chip renders once, inline at its gap (`DraggableChip`), never duplicated. */
function ChipBank({
  chips,
  usedChipIds,
  submitted,
  onTapChip,
}: {
  chips: Array<{ id: string; text: string }>;
  usedChipIds: Set<string>;
  submitted: boolean;
  onTapChip: (chipId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: BANK_DROPPABLE_ID, disabled: submitted });
  const available = chips.filter((chip) => !usedChipIds.has(chip.id));

  return (
    <div
      ref={setNodeRef}
      className={`mb-3 flex min-h-14 flex-wrap items-center gap-2 rounded-lg border p-2 transition-colors ${
        !submitted && isOver ? "border-brand bg-brand-subtle/30" : "border-border bg-background"
      }`}
    >
      {available.length === 0 && submitted === false && (
        <span className="px-1 text-xs text-muted-foreground">{alliengllCopy.player.allWordsPlaced}</span>
      )}
      {available.map((chip) => (
        <BankChip key={chip.id} id={chip.id} text={chip.text} submitted={submitted} onTap={() => onTapChip(chip.id)} />
      ))}
    </div>
  );
}

function BankChip({
  id,
  text,
  submitted,
  onTap,
}: {
  id: string;
  text: string;
  submitted: boolean;
  onTap: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled: submitted });
  const style = { transform: CSS.Translate.toString(transform), touchAction: "manipulation" };

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      disabled={submitted}
      onClick={onTap}
      className={`min-h-11 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-normal transition-colors cursor-grab lg:text-base hover:border-brand/40 disabled:cursor-not-allowed ${
        isDragging ? "opacity-40" : ""
      }`}
      {...attributes}
      {...listeners}
    >
      {text}
    </button>
  );
}

/** The floating clone `DragOverlay` renders at the pointer while a chip is
 * lifted, from either the bank or a gap. */
function ChipPreview({ text }: { text: string }) {
  return (
    <div className="min-h-11 rounded-md border border-brand bg-card px-3 py-1.5 text-sm text-foreground shadow-lg lg:text-base">
      {text}
    </div>
  );
}
