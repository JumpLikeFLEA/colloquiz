"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { noteLength } from "@/lib/notebook/noteForm";
import { VOCAB_NOTE_MAX, VOCAB_PHRASE_MAX_CHARS } from "@/lib/vocabulary/phrase";
import { wordFormError, type WordError } from "@/lib/vocabulary/wordForm";
import { OFFSET_CTA_CLASS } from "../../../surfaceClasses";
import { addLessonWord, type WordActionState } from "./lessonWordAction";

/**
 * VOC-005 (docs/decisions/0338) — the "Add a phrase" dialog's form: a phrase under the Vocabulary
 * word rule (40 characters, up to 5 words; lib/vocabulary/phrase mirrors 136's
 * `vocab_phrase_error`) and an optional note up to 500, with counters, checked before sending.
 * `vocab_add` decides. The fields keep what was typed when a save is refused.
 *
 * NoteForm (PROG-016, PROG-022) drew this dialog until now; it stays the notebook page's own-note
 * form, which VOC-006 retires. Same field classes and layout, so the dialog looks as it did.
 */
const INITIAL: WordActionState = { error: null, done: 0 };
const FIELD_CLASS = "paper-input w-full rounded-xl px-3 py-2.5 text-base";
const ERROR_CLASS = "rounded-xl bg-destructive-subtle px-3 py-2 text-sm text-destructive-text";
const PHRASE_ERRORS = new Set<WordError>(["empty", "too_long", "too_many_words"]);

export type WordFormStrings = {
  phraseLabel: string;
  phraseHint: string;
  noteLabel: string;
  noteHint: string;
  save: string;
  saving: string;
  errors: Partial<Record<WordError, string>> & { failed: string };
};

function Counter({ value, max, id }: { value: string; max: number; id: string }) {
  const n = noteLength(value);
  return (
    <span id={id} className={`text-xs tabular-nums ${n > max ? "text-destructive-text" : "text-muted-foreground"}`}>
      {n} / {max}
    </span>
  );
}

export function WordForm({
  strings,
  lessonId,
  onDone,
  errorExtra,
  autoFocus,
}: {
  strings: WordFormStrings;
  lessonId: string;
  /** Called after each successful save; `existing` when the phrase was already saved. */
  onDone: (existing: boolean) => void;
  /** Drawn after a refusal's message (the expired session's sign-in link). */
  errorExtra?: Partial<Record<WordError, ReactNode>>;
  autoFocus?: boolean;
}) {
  const [state, action, pending] = useActionState(addLessonWord, INITIAL);
  const [phrase, setPhrase] = useState("");
  const [note, setNote] = useState("");
  const [local, setLocal] = useState<WordError | null>(null);
  const uid = useId();
  const doneRef = useRef(state.done);

  useEffect(() => {
    if (state.done !== doneRef.current) {
      doneRef.current = state.done;
      onDone(state.existing === true);
    }
  }, [state.done, state.existing, onDone]);

  const error = local ?? (pending ? null : state.error);
  const phraseBad = error !== null && PHRASE_ERRORS.has(error);
  const noteBad = error === "note_too_long";

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        const err = wordFormError(phrase, note);
        setLocal(err);
        if (err) e.preventDefault();
      }}
      className="flex flex-col gap-3"
      data-notebook="add-form"
    >
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-phrase`} className="text-sm font-semibold text-foreground">
            {strings.phraseLabel}
          </label>
          <Counter value={phrase} max={VOCAB_PHRASE_MAX_CHARS} id={`${uid}-phrase-count`} />
        </div>
        <input
          id={`${uid}-phrase`}
          name="phrase"
          lang="en"
          autoComplete="off"
          autoFocus={autoFocus}
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          aria-invalid={phraseBad || undefined}
          aria-describedby={`${uid}-phrase-hint ${uid}-phrase-count${phraseBad ? ` ${uid}-error` : ""}`}
          className={`${FIELD_CLASS} ${phraseBad ? "!border-destructive-border" : ""}`}
        />
        <p id={`${uid}-phrase-hint`} className="text-xs text-muted-foreground">
          {strings.phraseHint}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-note`} className="text-sm font-semibold text-foreground">
            {strings.noteLabel}
          </label>
          <Counter value={note} max={VOCAB_NOTE_MAX} id={`${uid}-note-count`} />
        </div>
        <textarea
          id={`${uid}-note`}
          name="note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={noteBad || undefined}
          aria-describedby={`${uid}-note-hint ${uid}-note-count${noteBad ? ` ${uid}-error` : ""}`}
          className={`${FIELD_CLASS} min-h-24 resize-none [field-sizing:content] ${noteBad ? "!border-destructive-border" : ""}`}
        />
        <p id={`${uid}-note-hint`} className="text-xs text-muted-foreground">
          {strings.noteHint}
        </p>
      </div>
      <div aria-live="polite">
        {error && (
          <p id={`${uid}-error`} className={ERROR_CLASS} data-notebook="form-error">
            {strings.errors[error] ?? strings.errors.failed}
            {errorExtra?.[error]}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={`${OFFSET_CTA_CLASS} disabled:pointer-events-none disabled:opacity-60`}>
          {pending ? strings.saving : strings.save}
        </button>
      </div>
    </form>
  );
}
