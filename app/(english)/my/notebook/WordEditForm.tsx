"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { noteLength } from "@/lib/notebook/noteForm";
import { phraseError, phraseWordCount, VOCAB_NOTE_MAX, VOCAB_PHRASE_MAX_CHARS, VOCAB_PHRASE_MAX_WORDS, vocabPhrase } from "@/lib/vocabulary/phrase";
import { translationError, type WordError } from "@/lib/vocabulary/wordForm";
import { OFFSET_CTA_CLASS } from "../../surfaceClasses";
import { editWord, type WordActionState } from "./vocabActions";
import type { WordStrings } from "./wordCopy";

/**
 * VOC-006 (docs/decisions/0340) — Edit and "Shorten it" on a Vocabulary row: the phrase under the
 * word rule (counted as 136 counts it, lib/vocabulary/phrase), the translation, the note, saved
 * through `vocab_edit`. "Shorten it" is the same form for an imported own note over the rule (the
 * VIS-009 canvas): it shows the old text, keeps it as the note unless the word has one, and asks
 * for up to 5 words, which brings the word into the Quiz (0332 4.2). The phrase may also be saved
 * unchanged, so the note can be edited without shortening.
 */
const INITIAL: WordActionState = { error: null, done: 0 };
const FIELD_CLASS = "paper-input w-full rounded-xl px-3 py-2.5 text-base";
const ERROR_CLASS = "rounded-xl bg-destructive-subtle px-3 py-2 text-sm text-destructive-text";
const CANCEL_CLASS =
  "inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-ink bg-card px-4 py-2 text-sm font-semibold text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";
const PHRASE_ERRORS = new Set<WordError>(["empty", "too_long", "too_many_words", "duplicate"]);

export type EditableWord = { id: string; phrase: string; translation: string | null; note: string | null; fitsRule: boolean };

export function WordEditForm({
  strings,
  word,
  shorten,
  onDone,
  onCancel,
}: {
  strings: WordStrings;
  word: EditableWord;
  /** The canvas's "Shorten it" form, for a word over the rule. */
  shorten: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [state, action, pending] = useActionState(editWord, INITIAL);
  const [phrase, setPhrase] = useState(word.phrase);
  const [translation, setTranslation] = useState(word.translation ?? "");
  const [note, setNote] = useState(word.note ?? (shorten ? word.phrase : ""));
  const [local, setLocal] = useState<WordError | null>(null);
  const uid = useId();
  const doneRef = useRef(state.done);

  useEffect(() => {
    if (state.done !== doneRef.current) {
      doneRef.current = state.done;
      onDone();
    }
  }, [state.done, onDone]);

  const check = (): WordError | null =>
    (phrase !== word.phrase ? phraseError(vocabPhrase(phrase)) : null) ??
    (noteLength(note) > VOCAB_NOTE_MAX ? "note_too_long" : null) ??
    (shorten ? null : translationError(translation));

  const error = local ?? (pending ? null : state.error);
  const phraseBad = error !== null && PHRASE_ERRORS.has(error);
  const words = phraseWordCount(phrase);
  const chars = [...phrase.trim()].length;
  const over = words > VOCAB_PHRASE_MAX_WORDS || chars > VOCAB_PHRASE_MAX_CHARS;

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        const err = check();
        setLocal(err);
        if (err) e.preventDefault();
      }}
      className="flex flex-col gap-3 rounded-xl border-2 border-ink/30 bg-card p-3 sm:p-4"
      data-notebook={shorten ? "shorten-form" : "edit-form"}
    >
      <input type="hidden" name="id" value={word.id} />
      <input type="hidden" name="original" value={word.phrase} />
      {shorten && (
        <>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold text-muted-foreground">{strings.yourNote}</p>
            <p className="whitespace-pre-line break-words text-sm text-foreground">{word.phrase}</p>
          </div>
          <p className="text-sm text-foreground">{strings.shortenHelp}</p>
        </>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-phrase`} className="text-sm font-semibold text-foreground">
          {strings.phraseLabel}
        </label>
        <input
          id={`${uid}-phrase`}
          name="phrase"
          lang="en"
          autoComplete="off"
          autoFocus
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          aria-invalid={phraseBad || undefined}
          aria-describedby={`${uid}-phrase-count${phraseBad ? ` ${uid}-error` : ""}`}
          className={`${FIELD_CLASS} ${phraseBad ? "!border-destructive-border" : ""}`}
        />
        <span id={`${uid}-phrase-count`} className={`text-xs tabular-nums ${over ? "text-destructive-text" : "text-muted-foreground"}`}>
          {strings.phraseCounter.replace("{words}", String(words)).replace("{chars}", String(chars))}
        </span>
      </div>
      {!shorten && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-tr`} className="text-sm font-semibold text-foreground">
            {strings.translationLabel}
          </label>
          <input
            id={`${uid}-tr`}
            name="translation"
            autoComplete="off"
            value={translation}
            onChange={(e) => setTranslation(e.target.value)}
            aria-describedby={`${uid}-tr-hint`}
            className={FIELD_CLASS}
          />
          <p id={`${uid}-tr-hint`} className="text-xs text-muted-foreground">
            {strings.translationHint}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${uid}-note`} className="text-sm font-semibold text-foreground">
            {strings.noteLabel}
          </label>
          <span className={`text-xs tabular-nums ${noteLength(note) > VOCAB_NOTE_MAX ? "text-destructive-text" : "text-muted-foreground"}`}>
            {noteLength(note)} / {VOCAB_NOTE_MAX}
          </span>
        </div>
        <textarea
          id={`${uid}-note`}
          name="note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className={`${FIELD_CLASS} min-h-24 resize-none [field-sizing:content]`}
        />
      </div>
      <div aria-live="polite">
        {error && (
          <p id={`${uid}-error`} className={ERROR_CLASS} data-notebook="form-error">
            {strings.errors[error] ?? strings.errors.failed}
          </p>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className={CANCEL_CLASS}>
          {strings.cancel}
        </button>
        <button type="submit" disabled={pending} className={`${OFFSET_CTA_CLASS} disabled:pointer-events-none disabled:opacity-60`}>
          {pending ? strings.saving : strings.save}
        </button>
      </div>
    </form>
  );
}
