"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, Plus } from "lucide-react";
import { selectionWord } from "@/lib/vocabulary/selectionWord";
import type { WordError } from "@/lib/vocabulary/wordForm";
import { PAPER_LINK_INLINE_CLASS } from "../../surfaceClasses";
import { addFixWord } from "./vocabActions";
import type { WordStrings } from "./wordCopy";

/**
 * VOC-006 (docs/decisions/0340) — a fix's Better line into Vocabulary, through
 * `vocab_add_from_fix` (136: the phrase must be in the fix's correction; the word is private,
 * origin `fix`).
 *
 * - `plus`: the whole Better line fits the word rule, so a "+" beside it adds it (the VIS-009
 *   canvas's pill).
 * - `highlight`: it does not, so no "+", only the canvas's hint; highlighting part of the line
 *   offers that part, cut by the Save chip's rule (`selectionWord`, VOC-005): whole words, up to 5
 *   words and 40 characters. The button stays after the selection collapses, since tapping it
 *   collapses the selection on a phone.
 */
const PILL_CLASS =
  "inline-flex min-h-11 flex-none items-center gap-1 rounded-full border-2 border-ink bg-card px-3 text-sm font-bold text-brand-text outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-60";
const HINT_CLASS = "w-fit rounded-lg bg-muted px-2.5 py-1.5 text-xs text-foreground sm:text-sm";

type Mode = { kind: "plus"; phrase: string; label: string } | { kind: "highlight"; hint: string };
type Outcome = { ok: true; existing: boolean } | { ok: false; error: WordError } | null;

export function FixToVocabulary({
  strings,
  entryId,
  mode,
  vocabularyHref,
  children,
}: {
  strings: WordStrings;
  entryId: string;
  mode: Mode;
  vocabularyHref: string;
  /** The Better line, rendered on the server. */
  children: ReactNode;
}) {
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<{ phrase: string } | { over: true } | null>(null);
  const line = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode.kind !== "highlight") return;
    const read = () => {
      const el = line.current;
      const sel = document.getSelection();
      if (!el || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      if (!el.contains(range.commonAncestorContainer)) return;
      const head = document.createRange();
      head.setStart(el, 0);
      head.setEnd(range.startContainer, range.startOffset);
      const tail = document.createRange();
      tail.setStart(range.endContainer, range.endOffset);
      tail.setEnd(el, el.childNodes.length);
      const word = selectionWord({ text: range.toString(), before: head.toString(), after: tail.toString() });
      setOutcome(null);
      setPicked(word.ok ? { phrase: word.phrase } : word.reason === "over_limit" ? { over: true } : null);
    };
    document.addEventListener("selectionchange", read);
    return () => document.removeEventListener("selectionchange", read);
  }, [mode.kind]);

  const save = async (phrase: string) => {
    setBusy(true);
    const result = await addFixWord(entryId, phrase).catch((): Outcome => ({ ok: false, error: "failed" }));
    setBusy(false);
    setOutcome(result);
    if (result?.ok) setPicked(null);
  };

  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-notebook="fix-to-vocabulary">
      {mode.kind === "plus" ? (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">{children}</div>
          <button type="button" disabled={busy} aria-label={mode.label} onClick={() => save(mode.phrase)} className={PILL_CLASS}>
            <Plus className="size-4" strokeWidth={3} aria-hidden="true" />
            {strings.addFromFix}
          </button>
        </div>
      ) : (
        <>
          <div ref={line} className="min-w-0">
            {children}
          </div>
          {picked && "phrase" in picked ? (
            <button type="button" disabled={busy} onClick={() => save(picked.phrase)} className={`${PILL_CLASS} w-fit max-w-full`}>
              <Plus className="size-4 flex-none" strokeWidth={3} aria-hidden="true" />
              <span lang="en" className="min-w-0 truncate">
                {strings.saveSelection.replace("{phrase}", picked.phrase)}
              </span>
            </button>
          ) : (
            <p className={HINT_CLASS}>{picked ? strings.errors.too_many_words : mode.hint}</p>
          )}
        </>
      )}
      <div aria-live="polite">
        {outcome?.ok && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-foreground" data-notebook="fix-added">
            <CheckCircle2 className="size-4 flex-none text-success" aria-hidden="true" />
            {outcome.existing ? strings.already : strings.added}
            <Link href={vocabularyHref} scroll={false} prefetch={false} className={`${PAPER_LINK_INLINE_CLASS} inline-flex min-h-11 items-center rounded-lg`}>
              {strings.openVocabulary}
            </Link>
          </p>
        )}
        {outcome && !outcome.ok && <p className="text-sm text-destructive-text">{strings.errors[outcome.error] ?? strings.errors.failed}</p>}
      </div>
    </div>
  );
}
