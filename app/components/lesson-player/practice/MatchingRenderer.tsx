"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Check, X } from "lucide-react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "../LessonCopyContext";
import { PRACTICE_TEXT_CLASS, PROMPT_TEXT_CLASS, SUBMIT_BUTTON_CLASS } from "./practiceClasses";
import { resolveExplanations, scoreItem } from "@/lib/items";
import type { ItemScoreResult, MatchingItem } from "@/lib/items";
import type { MatchingContent, MatchingElement } from "@/lib/items/matching";
import { shuffleForItem } from "@/lib/items/shuffle";
import {
  buildMatchingResponse,
  clearMatchingPair,
  firstEmptyLeftId,
  moveMatchingPair,
  setMatchingPair,
} from "@/lib/lessonPlayer/matchingResponse";
import { BucketRenderer } from "./BucketRenderer";
import { ExplanationDisclosure } from "./ExplanationDisclosure";
import { MatchingContentView } from "./MatchingContentView";
import { useLessonPlayerSensors } from "./useLessonPlayerSensors";
import { LineBreaks } from "../LineBreaks";
import type { Restored } from "@/lib/lessonPlayer/restore";

/**
 * PLAY-003/0039 — `matching` renderer (pairs between a left and right side;
 * lib/items/matching.ts). Reworked from the original expand-and-choose
 * layout (docs/decisions/0030 Decision 2) to row slots + an always-visible
 * shared bank, the same "no expand/collapse, bank is a permanent droppable
 * region" shape 0032 gave `DragSlots`. See docs/decisions/0039 for why
 * (layout shift, hidden options) and for what stayed duplicated vs. shared
 * with `DragSlots` rather than extracted into one component.
 *
 * The right side is a REUSABLE pool — a bank chip is never removed or
 * disabled after being placed — because matching.ts (docs/decisions/0013
 * Decision 2) makes many-to-one legal both authored and answered. This is
 * the one structural difference from `DragSlots`' chip pool (consumed 1:1):
 * here a chip can be the drag SOURCE from the bank *and* simultaneously sit,
 * dragged from, in one or more filled rows — two different dnd-kit draggable
 * ids per right element (`bank:<rightId>` in the bank, `slot:<leftId>` for
 * the copy placed at a row), never one node reused in two places.
 *
 * State (`pairs`) only ever maps a left id to a right id read off
 * `item.payload.right` — never an id typed or guessed — so `unknown_id` is
 * unreachable, and `pairs` is a Map keyed by left id so `duplicate_id` (two
 * answers for the same left) is unreachable too. Same "unreachable by
 * construction" discipline as PLAY-002's renderers.
 *
 * PLAY-008 — left rows are visibly numbered 1, 2, 3 … in display order. Safe
 * because, like `selection_grid`, the left side is never shuffled: only
 * `rightOptions` goes through `shuffleForItem` above — `item.payload.left`
 * renders directly in authored order. Each wrong pair also gets a
 * collapsed-by-default "Why?" (`ExplanationDisclosure`) beneath its row.
 *
 * PLAY-011b/0060 — `presentation: "sort"` items dispatch to `BucketRenderer`
 * instead: a categorisation item looks like sorting into visible groups, not
 * "tap to match" rows (partner review note 5). See that file's header for
 * the topology this inverts. This stays a plain `if`, not a new lazy chunk —
 * `presentation` is a rendering variant of `matching`, not a new item type,
 * so it shares this component's already-lazy chunk (0057).
 */

const BANK_DROPPABLE_ID = "__matching_bank__";

/**
 * Thin dispatcher, deliberately holding no hooks of its own: the "sort"
 * branch must return before `PairsMatchingRenderer`'s hooks ever run, and a
 * conditional early return ahead of hooks in the SAME component would break
 * the Rules of Hooks the moment an item's `presentation` differed across
 * renders (e.g. swapping items without a remount).
 */
export function MatchingRenderer({
  item,
  attemptId,
  onScore,
  restored,
}: {
  item: MatchingItem;
  attemptId: string;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  /** PLAY-025 (docs/decisions/0298): start checked, with these pairs. */
  restored?: Restored<"matching">;
}) {
  if (item.payload.presentation === "sort") {
    return <BucketRenderer item={item} attemptId={attemptId} onScore={onScore} restored={restored} />;
  }
  return <PairsMatchingRenderer item={item} attemptId={attemptId} onScore={onScore} restored={restored} />;
}

function PairsMatchingRenderer({
  item,
  attemptId,
  onScore,
  restored,
}: {
  item: MatchingItem;
  attemptId: string;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  restored?: Restored<"matching">;
}) {
  const player = useLessonCopy("player", alliengllCopy.player);
  const leftIds = useMemo(() => item.payload.left.map((element) => element.id), [item]);
  const rightOptions = useMemo(() => shuffleForItem(item.payload.right, attemptId, item.id), [item, attemptId]);
  const rightById = useMemo(() => new Map(item.payload.right.map((element) => [element.id, element])), [item]);
  const pairByLeftId = useMemo(() => new Map(item.payload.pairs.map((pair) => [pair.left, pair])), [item]);

  const [pairs, setPairs] = useState<Map<string, string>>(() => restored?.state ?? new Map());
  const [activeLeft, setActiveLeft] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [result, setResult] = useState<ItemScoreResult | null>(() => restored?.result ?? null);
  const submitted = result !== null;

  const subResultByPairId = new Map(result?.subResults.map((r) => [r.id, r]));
  const explanationByPairId = new Map(
    result ? resolveExplanations(item, result).map((e) => [e.subResultId, e.explanation]) : [],
  );
  const usedCountByRightId = new Map<string, number>();
  for (const rightId of pairs.values()) {
    usedCountByRightId.set(rightId, (usedCountByRightId.get(rightId) ?? 0) + 1);
  }

  // Shared sensor config (docs/decisions/0032, extracted to a hook by 0040)
  // — see useLessonPlayerSensors for what each constraint does and why.
  const sensors = useLessonPlayerSensors();

  function submit() {
    const response = buildMatchingResponse(pairs);
    const scored = scoreItem(item, response);
    setResult(scored);
    onScore(scored, response);
  }

  function fillFromChip(rightId: string) {
    const target = activeLeft ?? firstEmptyLeftId(leftIds, pairs);
    if (!target) return; // every slot already holds an answer -- nothing to do
    setPairs((prev) => setMatchingPair(prev, target, rightId));
    setActiveLeft(null);
  }

  function handleDragStart(event: DragStartEvent) {
    setDraggingId(event.active.id as string);
  }

  function handleDragEnd(event: DragEndEvent) {
    setDraggingId(null);
    const { active, over } = event;
    if (!over) return;
    const activeId = active.id as string;
    const overId = over.id as string;

    if (activeId.startsWith("bank:")) {
      const rightId = activeId.slice("bank:".length);
      if (overId === BANK_DROPPABLE_ID) return; // dropped back where it started
      setPairs((prev) => setMatchingPair(prev, overId, rightId));
      return;
    }

    if (activeId.startsWith("slot:")) {
      const fromLeftId = activeId.slice("slot:".length);
      if (overId === BANK_DROPPABLE_ID) {
        setPairs((prev) => clearMatchingPair(prev, fromLeftId));
      } else {
        setPairs((prev) => moveMatchingPair(prev, fromLeftId, overId));
      }
    }
  }

  const draggingContent = draggingId
    ? draggingId.startsWith("bank:")
      ? rightById.get(draggingId.slice("bank:".length))?.content
      : draggingId.startsWith("slot:")
        ? rightById.get(pairs.get(draggingId.slice("slot:".length)) ?? "")?.content
        : undefined
    : undefined;

  return (
    <div>
      <p className={`mb-3 ${PROMPT_TEXT_CLASS}`}><LineBreaks text={item.payload.prompt} /></p>
      <DndContext
        id={`matching-${attemptId}:${item.id}`}
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingId(null)}
      >
        {/* Rows and bank share this wrapper so the sticky bank's containing
            block starts below the prompt: it can ride up over the rows it
            serves, never over the prompt (docs/ui-decisions.md, 2026-10-12). */}
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start lg:gap-4">
          <div className="flex flex-col gap-2">
            {item.payload.left.map((leftElement, index) => {
              const pairedRightId = pairs.get(leftElement.id);
              const pairedRight = pairedRightId ? rightById.get(pairedRightId) : undefined;
              const scoredPair = pairByLeftId.get(leftElement.id);
              const subResult = scoredPair ? subResultByPairId.get(scoredPair.id) : undefined;
              const explanation =
                subResult && !subResult.correct ? explanationByPairId.get(subResult.id) : undefined;

              return (
                <div
                  key={leftElement.id}
                  className={`flex flex-col gap-1 rounded-lg border px-3 py-2 transition-colors ${rowBorderClassName({
                    submitted,
                    correct: subResult?.correct,
                  })}`}
                >
                  <div className="flex min-h-11 items-center gap-2">
                    {/* Number and content are one centred unit, the number on
                        the content's first line, not centred on a wrapped
                        statement (docs/ui-decisions.md, 2026-10-12). */}
                    <div className="flex min-w-0 flex-1 items-start gap-2">
                      <span className={`shrink-0 ${PRACTICE_TEXT_CLASS} tabular-nums text-muted-foreground`}>{index + 1}.</span>
                      <MatchingContentView content={leftElement.content} className={`min-w-0 flex-1 ${PRACTICE_TEXT_CLASS} text-foreground`} />
                    </div>
                    {!pairedRightId && (
                      <SlotTarget
                        leftId={leftElement.id}
                        pairedRightId={pairedRightId}
                        pairedContent={pairedRight?.content}
                        submitted={submitted}
                        active={activeLeft === leftElement.id}
                        onTapToggle={() => setActiveLeft((prev) => (prev === leftElement.id ? null : leftElement.id))}
                        onClear={() => {
                          setPairs((prev) => clearMatchingPair(prev, leftElement.id));
                          setActiveLeft(null);
                        }}
                      />
                    )}
                    {submitted &&
                      subResult &&
                      (subResult.correct ? (
                        <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
                      ) : (
                        <X className="size-4 shrink-0 text-destructive-text" aria-hidden="true" />
                      ))}
                  </div>
                  {pairedRightId && (
                    <SlotTarget
                      leftId={leftElement.id}
                      pairedRightId={pairedRightId}
                      pairedContent={pairedRight?.content}
                      submitted={submitted}
                      active={activeLeft === leftElement.id}
                      onTapToggle={() => setActiveLeft((prev) => (prev === leftElement.id ? null : leftElement.id))}
                      onClear={() => {
                        setPairs((prev) => clearMatchingPair(prev, leftElement.id));
                        setActiveLeft(null);
                      }}
                    />
                  )}
                  {subResult && !subResult.correct && scoredPair && rightById.get(scoredPair.right) && (
                    <div className="flex flex-wrap items-baseline gap-1 text-xs text-muted-foreground">
                      <span>{player.correctAnswerPrefix}:</span>
                      <MatchingContentView
                        content={rightById.get(scoredPair.right)!.content}
                        inline
                        className="min-w-0"
                      />
                    </div>
                  )}
                  {explanation && <ExplanationDisclosure explanation={explanation} />}
                </div>
              );
            })}
          </div>
          <Bank
            options={rightOptions}
            usedCountByRightId={usedCountByRightId}
            submitted={submitted}
            onTapChip={fillFromChip}
          />
        </div>
        <DragOverlay>
          {draggingContent ? <ChipPreview content={draggingContent} /> : null}
        </DragOverlay>
      </DndContext>
      {!submitted && (
        <button
          type="button"
          onClick={submit}
          className={`mt-4 ${SUBMIT_BUTTON_CLASS}`}
        >
          {player.submit}
        </button>
      )}
    </div>
  );
}

/** A row's answer slot: a droppable box, either an empty placeholder button
 * (tap to select, or a drag target), rendered inline (`w-28`) next to the
 * left content, or the placed answer (itself draggable as `slot:<leftId>`)
 * plus a ✕ that clears it directly — clearing never requires selecting the
 * slot first — rendered full-width on its own line below the left content.
 * The two states are two different call sites in the row JSX, not one box
 * that resizes: `w-28` was found to still wrap a long placed answer onto
 * multiple lines (docs/decisions/0055, correcting 0039 Decision 1's "row
 * height never moves" claim, which held only for the empty state — the box
 * was always `min-h-11`, not `h-11`). Every placed answer moves to the
 * full-width line, not only long ones — a length threshold would need
 * recalibrating as new courses are authored; this doesn't. */
function SlotTarget({
  leftId,
  pairedRightId,
  pairedContent,
  submitted,
  active,
  onTapToggle,
  onClear,
}: {
  leftId: string;
  pairedRightId: string | undefined;
  pairedContent: MatchingContent | undefined;
  submitted: boolean;
  active: boolean;
  onTapToggle: () => void;
  onClear: () => void;
}) {
  const player = useLessonCopy("player", alliengllCopy.player);
  const { setNodeRef, isOver } = useDroppable({ id: leftId, disabled: submitted });
  const filled = Boolean(pairedRightId && pairedContent);

  return (
    <span
      ref={setNodeRef}
      className={`flex min-h-11 items-center justify-between gap-1 rounded-md border px-2 py-1 transition-[color,background-color,border-color,box-shadow] ${PRACTICE_TEXT_CLASS} ${
        filled ? "w-full" : "w-28 shrink-0"
      } ${slotStateClassName({ submitted, active, filled, isOver })}`}
    >
      {pairedRightId && pairedContent ? (
        <>
          <DraggableSlotChip leftId={leftId} content={pairedContent} submitted={submitted} onTap={onTapToggle} />
          {!submitted && (
            <button
              type="button"
              aria-label={player.clearAnswer}
              onClick={onClear}
              className="shrink-0 cursor-pointer rounded-sm p-0.5 text-muted-foreground hover:text-destructive-text"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </>
      ) : (
        <button
          type="button"
          disabled={submitted}
          aria-label={player.emptySlot}
          onClick={onTapToggle}
          className="flex h-full w-full cursor-pointer items-center justify-center text-xs text-muted-foreground disabled:cursor-not-allowed"
        >
          {player.tapToMatch}
        </button>
      )}
    </span>
  );
}

/** The placed answer, shown inline in its row — draggable back to the bank
 * or onto another slot, and tappable (selects this slot, same as tapping the
 * empty-slot button does). */
function DraggableSlotChip({
  leftId,
  content,
  submitted,
  onTap,
}: {
  leftId: string;
  content: MatchingContent;
  submitted: boolean;
  onTap: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `slot:${leftId}`,
    disabled: submitted,
  });
  const style = { transform: CSS.Translate.toString(transform), touchAction: "manipulation" };

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      disabled={submitted}
      onClick={onTap}
      className={`min-w-0 flex-1 cursor-grab overflow-hidden text-left font-normal disabled:cursor-not-allowed ${PRACTICE_TEXT_CLASS} ${
        isDragging ? "opacity-40" : ""
      }`}
      {...attributes}
      {...listeners}
    >
      <MatchingContentView content={content} inline className="pointer-events-none" />
    </button>
  );
}

/** The always-visible, NON-consumable option bank: every right-side element
 * renders here always, whether or not it is currently placed at a slot
 * (0013 Decision 2's many-to-one case — a chip stays available after being
 * used). A chip placed at least once shows a small used-count badge; it is
 * never hidden or disabled, unlike `DragSlots`' bank, which filters a placed
 * chip out entirely. */
function Bank({
  options,
  usedCountByRightId,
  submitted,
  onTapChip,
}: {
  options: MatchingElement[];
  usedCountByRightId: Map<string, number>;
  submitted: boolean;
  onTapChip: (rightId: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: BANK_DROPPABLE_ID, disabled: submitted });

  return (
    <div
      ref={setNodeRef}
      className={`${
        submitted ? "" : "sticky bottom-0 lg:bottom-auto lg:top-16 lg:max-h-[calc(100svh-5rem)] lg:overflow-y-auto "
      }mt-3 flex min-h-14 flex-wrap items-center gap-2 border-t bg-card p-2 transition-colors lg:mt-0 lg:flex-col lg:items-stretch lg:rounded-lg lg:border ${
        !submitted && isOver ? "border-brand bg-brand-subtle/30" : "border-border"
      }`}
    >
      {options.map((option) => (
        <BankChip
          key={option.id}
          rightId={option.id}
          content={option.content}
          usedCount={usedCountByRightId.get(option.id) ?? 0}
          submitted={submitted}
          onTap={() => onTapChip(option.id)}
        />
      ))}
    </div>
  );
}

function BankChip({
  rightId,
  content,
  usedCount,
  submitted,
  onTap,
}: {
  rightId: string;
  content: MatchingContent;
  usedCount: number;
  submitted: boolean;
  onTap: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `bank:${rightId}`,
    disabled: submitted,
  });
  const style = { transform: CSS.Translate.toString(transform), touchAction: "manipulation" };

  return (
    <button
      ref={setNodeRef}
      style={style}
      type="button"
      disabled={submitted}
      onClick={onTap}
      className={`flex min-h-11 items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-left font-normal transition-colors cursor-grab hover:border-brand/40 disabled:cursor-not-allowed ${PRACTICE_TEXT_CLASS} ${
        isDragging ? "opacity-40" : ""
      }`}
      {...attributes}
      {...listeners}
    >
      <MatchingContentView content={content} inline />
      {usedCount > 0 && (
        <span
          aria-label={`used ${usedCount} time${usedCount === 1 ? "" : "s"}`}
          className="rounded-full bg-brand-subtle px-1.5 text-xs text-brand-text"
        >
          {usedCount}
        </span>
      )}
    </button>
  );
}

/** The floating clone `DragOverlay` renders at the pointer while a chip
 * (from either the bank or a filled slot) is lifted. */
function ChipPreview({ content }: { content: MatchingContent }) {
  return (
    <div className={`min-h-11 rounded-md border border-brand bg-card px-3 py-1.5 text-foreground shadow-lg ${PRACTICE_TEXT_CLASS}`}>
      <MatchingContentView content={content} inline />
    </div>
  );
}

/** A slot's state, before Check (docs/decisions/0258): the slot the learner
 * tapped, waiting for a chip, has a brand outline, fill and a soft brand halo;
 * a filled slot keeps a thin brand outline on a faint fill, so a matched row
 * reads apart from an unmatched one; a drag hovering over it draws the full
 * ring. After Check the row's own success / destructive tint carries the
 * result and the slot goes neutral. */
function slotStateClassName({
  submitted,
  active,
  filled,
  isOver,
}: {
  submitted: boolean;
  active: boolean;
  filled: boolean;
  isOver: boolean;
}): string {
  if (submitted) return "border-border bg-background";
  if (isOver) return "border-brand bg-brand-subtle ring-2 ring-brand";
  if (active) return "border-brand bg-brand-subtle ring-2 ring-brand/30";
  if (filled) return "border-brand bg-brand-subtle/40";
  return "border-border bg-background";
}

/** Border/background only — the row's outer container also holds the
 * (optional) explanation disclosure beneath the flex row proper, so the
 * `flex items-center` layout classes live on that inner row instead. */
function rowBorderClassName({ submitted, correct }: { submitted: boolean; correct: boolean | undefined }): string {
  if (!submitted) return "border-border bg-background";
  if (correct === undefined) return "border-border bg-background opacity-70";
  return correct ? "border-success-border bg-success-subtle" : "border-destructive-border bg-destructive-subtle";
}
