"use client";

import { useActionState, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pencil, Scissors, Trash2 } from "lucide-react";
import { deleteWord, type WordActionState } from "./vocabActions";
import { WordEditForm, type EditableWord } from "./WordEditForm";
import type { WordStrings } from "./wordCopy";

/**
 * VOC-006 (docs/decisions/0340) — a Vocabulary row's Edit (or "Shorten it", for an imported note
 * over the rule) and Delete, beside the row's source, as EntryActions lays out a fix's Delete
 * (0309). Delete opens a confirmation in place that names the word; nothing goes on the first tap.
 */
const INITIAL: WordActionState = { error: null, done: 0 };
const ACTION_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand";
const SHORTEN_CLASS =
  "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-brand-text outline-none transition-colors hover:underline focus-visible:ring-2 focus-visible:ring-brand";
const CONFIRM_YES_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-destructive px-4 py-2 text-sm font-semibold text-white outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-60";
const CONFIRM_NO_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

type Mode = "idle" | "edit" | "confirm";

export function WordActions({ strings, word, lead }: { strings: WordStrings; word: EditableWord; lead?: ReactNode }) {
  const [mode, setMode] = useState<Mode>("idle");
  const [state, action, pending] = useActionState(deleteWord, INITIAL);
  const editButton = useRef<HTMLButtonElement>(null);
  const closeEdit = useCallback(() => {
    setMode("idle");
    editButton.current?.focus();
  }, []);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (mode === "confirm") yes.current?.focus();
  }, [mode]);

  const shorten = !word.fitsRule;
  const editLabel = shorten ? strings.shorten : strings.edit;

  return (
    <div className="flex flex-col gap-2" data-notebook-actions="word">
      {/* The last row's 44px target already leaves air under its text, so a closed row gives 8px back. */}
      <div className={`flex flex-wrap items-center justify-end gap-x-2 ${lead && mode === "idle" ? "-mb-2" : ""}`}>
        {lead && <div className="min-w-0 flex-[1_1_10rem]">{lead}</div>}
        <div className="flex flex-none gap-1">
          <button
            ref={editButton}
            type="button"
            aria-expanded={mode === "edit"}
            aria-label={`${editLabel}: ${word.phrase}`}
            onClick={() => setMode(mode === "edit" ? "idle" : "edit")}
            className={shorten ? SHORTEN_CLASS : ACTION_CLASS}
          >
            {shorten ? <Scissors className="size-4" aria-hidden="true" /> : <Pencil className="size-4" aria-hidden="true" />}
            {editLabel}
          </button>
          <button
            type="button"
            aria-expanded={mode === "confirm"}
            aria-label={`${strings.delete}: ${word.phrase}`}
            onClick={() => setMode(mode === "confirm" ? "idle" : "confirm")}
            className={ACTION_CLASS}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {strings.delete}
          </button>
        </div>
      </div>
      {mode === "edit" && <WordEditForm strings={strings} word={word} shorten={shorten} onDone={closeEdit} onCancel={closeEdit} />}
      {mode === "confirm" && (
        <form
          action={action}
          role="alertdialog"
          aria-labelledby={`confirm-${word.id}`}
          className="flex flex-col gap-3 rounded-xl border-2 border-destructive-border bg-destructive-subtle p-3 sm:p-4"
          data-notebook="confirm"
        >
          <input type="hidden" name="id" value={word.id} />
          <p id={`confirm-${word.id}`} className="break-words text-sm font-semibold text-foreground">
            {strings.confirmTitle.replace("{phrase}", word.phrase)}
          </p>
          <p className="break-words text-sm text-muted-foreground">{strings.confirmBody}</p>
          {state.error && !pending && (
            <p className="text-sm text-destructive-text" aria-live="polite">
              {strings.errors[state.error] ?? strings.errors.failed}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button ref={yes} type="submit" disabled={pending} className={CONFIRM_YES_CLASS}>
              {pending ? strings.deleting : strings.confirmYes}
            </button>
            <button type="button" onClick={() => setMode("idle")} className={CONFIRM_NO_CLASS}>
              {strings.cancel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
