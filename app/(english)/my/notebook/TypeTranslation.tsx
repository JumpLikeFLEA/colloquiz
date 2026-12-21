"use client";

import { useActionState, useId, useState } from "react";
import { translationError, type WordError } from "@/lib/vocabulary/wordForm";
import { editWord, type WordActionState } from "./vocabActions";
import type { WordStrings } from "./wordCopy";

/**
 * VOC-006 (docs/decisions/0340) — the VIS-009 pick for a word with no translation: an always-open
 * field to type one (not a "Type one" link), with a Save button once something is typed (0338
 * item 5: Enter alone is not discoverable on a phone). Saved through `vocab_edit` with the phrase
 * and the note as stored, so only the translation changes; a typed translation wins over a later
 * sweep (`vocab_fill_translation` writes only into NULL, 138).
 */
const INITIAL: WordActionState = { error: null, done: 0 };
/** The Save chip's own Save (SavedWordPanel, VOC-005), so a typed translation saves the same way. */
const SAVE_CLASS =
  "inline-flex min-h-11 flex-none cursor-pointer items-center rounded-xl border-2 border-ink bg-brand px-4 text-sm font-semibold text-white shadow-offset outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-default disabled:opacity-70";

export function TypeTranslation({
  strings,
  word,
}: {
  strings: WordStrings;
  word: { id: string; phrase: string; note: string | null };
}) {
  const [state, action, pending] = useActionState(editWord, INITIAL);
  const [value, setValue] = useState("");
  const [local, setLocal] = useState<WordError | null>(null);
  const uid = useId();
  const error = local ?? (pending ? null : state.error);

  return (
    <form
      action={action}
      noValidate
      onSubmit={(e) => {
        const err = value.trim() === "" ? "empty" : translationError(value);
        setLocal(err === "empty" ? null : err);
        if (err) e.preventDefault();
      }}
      className="flex flex-col gap-1.5"
      data-notebook="type-translation"
    >
      <input type="hidden" name="id" value={word.id} />
      <input type="hidden" name="original" value={word.phrase} />
      <input type="hidden" name="phrase" value={word.phrase} />
      <input type="hidden" name="note" value={word.note ?? ""} />
      <label htmlFor={`${uid}-tr`} className="text-sm font-semibold text-foreground">
        {strings.typeTranslation}
      </label>
      <div className="flex gap-2">
        <input
          id={`${uid}-tr`}
          name="translation"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error !== null || undefined}
          aria-describedby={error ? `${uid}-error` : undefined}
          className="paper-input min-w-0 flex-1 rounded-xl px-3 py-2 text-base"
        />
        {value.trim() !== "" && (
          <button type="submit" disabled={pending} className={SAVE_CLASS}>
            {pending ? strings.saving : strings.save}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {error && (
          <p id={`${uid}-error`} className="text-sm text-destructive-text">
            {strings.errors[error] ?? strings.errors.failed}
          </p>
        )}
      </div>
    </form>
  );
}
