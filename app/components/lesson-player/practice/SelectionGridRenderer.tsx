"use client";

import { useId, useState } from "react";
import { Check, X } from "lucide-react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "../LessonCopyContext";
import { PRACTICE_TEXT_CLASS, PROMPT_TEXT_CLASS, SUBMIT_BUTTON_CLASS } from "./practiceClasses";
import { resolveExplanations, scoreItem } from "@/lib/items";
import type { ItemScoreResult, SelectionGridItem } from "@/lib/items";
import {
  buildSelectionGridResponse,
  setGridRowAnswer,
} from "@/lib/lessonPlayer/selectionResponse";
import { ExplanationDisclosure } from "./ExplanationDisclosure";
import { LineBreaks } from "../LineBreaks";
import type { Restored } from "@/lib/lessonPlayer/restore";

/**
 * PLAY-002 — `selection_grid` renderer (inline True/False over N
 * independent statements; lib/items/selectionGrid.ts). Rows never reorder —
 * there is no `shuffleForItem` call here on purpose: the acceptance line
 * only requires shuffled PRESENTATION for `selection`'s options, and a
 * grid's rows are read top-to-bottom as one statement list, not a set of
 * interchangeable choices.
 *
 * A row left untouched submits as "unanswered", which `selectionGridModule.
 * score` scores incorrect rather than excluding — see that module's header.
 * This renderer does not block Submit on every row being answered, matching
 * that "does not throw and does not score as unattempted" contract.
 *
 * PLAY-008 — rows are visibly numbered 1, 2, 3 … in display order. Safe
 * because rows are never shuffled (previous paragraph): display order is
 * always authored order, the same numbers authored content (e.g. a
 * self_check referencing "items 1, 4 and 7") already assumes. Each wrong row
 * also gets a collapsed-by-default "Why?" (`ExplanationDisclosure`) directly
 * beneath it, replacing the block-level explanation list `LessonPlayer` used
 * to render below the whole item.
 */
export function SelectionGridRenderer({
  item,
  onScore,
  restored,
}: {
  item: SelectionGridItem;
  onScore: (result: ItemScoreResult, response: unknown) => void;
  /** PLAY-025 (docs/decisions/0298): start checked, with these answers. */
  restored?: Restored<"selection_grid">;
}) {
  const player = useLessonCopy("player", alliengllCopy.player);
  const [answers, setAnswers] = useState<Map<string, boolean>>(() => restored?.state ?? new Map());
  const [result, setResult] = useState<ItemScoreResult | null>(() => restored?.result ?? null);
  const submitted = result !== null;
  const idBase = useId();

  const correctByRow = new Map(result?.subResults.map((r) => [r.id, r.correct]));
  const explanationByRowId = new Map(
    result ? resolveExplanations(item, result).map((e) => [e.subResultId, e.explanation]) : [],
  );

  function submit() {
    const response = buildSelectionGridResponse(answers);
    const scored = scoreItem(item, response);
    setResult(scored);
    onScore(scored, response);
  }

  return (
    <div>
      <p className={`mb-3 ${PROMPT_TEXT_CLASS}`}><LineBreaks text={item.payload.prompt} /></p>
      <div className="flex flex-col gap-2">
        {item.payload.rows.map((row, index) => {
          const answer = answers.get(row.id);
          const rowCorrect = correctByRow.get(row.id);
          const explanation = !rowCorrect ? explanationByRowId.get(row.id) : undefined;
          return (
            <div
              key={row.id}
              className={`flex flex-col gap-2 rounded-lg border px-3 py-2 ${
                submitted
                  ? rowCorrect
                    ? "border-success-border bg-success-subtle"
                    : "border-destructive-border bg-destructive-subtle"
                  : "border-border bg-background"
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span id={`${idBase}-${row.id}`} className={`flex-1 ${PRACTICE_TEXT_CLASS} text-foreground`}>
                  <span className="mr-1 text-muted-foreground">{index + 1}.</span>
                  <LineBreaks text={row.statement} />
                </span>
                {/* PLAY-018: the group is named by the row's statement, so a
                    screen reader hears it on entering the True / False pair
                    instead of eight bare "True, toggle button"s. */}
                <div role="group" aria-labelledby={`${idBase}-${row.id}`} className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={submitted}
                    aria-pressed={answer === true}
                    onClick={() => setAnswers((prev) => setGridRowAnswer(prev, row.id, true))}
                    className={choiceClassName(answer === true)}
                  >
                    {player.true}
                  </button>
                  <button
                    type="button"
                    disabled={submitted}
                    aria-pressed={answer === false}
                    onClick={() => setAnswers((prev) => setGridRowAnswer(prev, row.id, false))}
                    className={choiceClassName(answer === false)}
                  >
                    {player.false}
                  </button>
                  {/* The marker's slot is reserved before Check, so the
                      statement doesn't narrow and re-wrap when ✓/✗ appears
                      (docs/ui-decisions.md, 2026-10-12). */}
                  {!submitted ? (
                    <span className="size-4 shrink-0" aria-hidden="true" />
                  ) : rowCorrect ? (
                    <Check className="size-4 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <X className="size-4 shrink-0 text-destructive-text" aria-hidden="true" />
                  )}
                </div>
              </div>
              {submitted && !rowCorrect && (
                <span className="text-xs text-muted-foreground">
                  {player.correctAnswerPrefix}:{" "}
                  {row.correct ? player.true : player.false}
                </span>
              )}
              {explanation && <ExplanationDisclosure explanation={explanation} />}
            </div>
          );
        })}
      </div>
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

function choiceClassName(active: boolean): string {
  return `min-h-11 min-w-16 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
    active
      ? "border-brand bg-brand-subtle text-brand-text"
      : "border-border bg-background text-muted-foreground hover:border-brand/40"
  }`;
}
