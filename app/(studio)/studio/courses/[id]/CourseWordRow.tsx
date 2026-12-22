"use client";

import { useState } from "react";
import { Check, Pencil, Trash2 } from "lucide-react";
import { WriteArea } from "@/app/(studio)/studio/StudioWriteLock";
import { ICON_BUTTON, INPUT, LABEL, PILL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/app/(studio)/studio/studioClasses";
import type { StudioWord } from "@/lib/courseWords/studioWords";
import { VOCAB_EXAMPLE_MAX, VOCAB_MEANING_MAX } from "@/lib/vocabulary/extras";

/** What Save writes: every field, '' for an empty one (the meaning and example then clear). */
export type WordValues = { translation: string; note: string; meaning: string; example: string };

// AUTH-031 (docs/decisions/0337) — one word of the course's list. Reading shows the phrase,
// the translation (or "No translation"), the note, and since VOC-013 (0346) the English meaning
// and the second example when the word has them; "Not checked" marks a word no one has saved in
// Studio yet. Edit opens every field but the phrase in place; Save writes them and marks the word
// checked. The tick saves it unchanged, which is how a correct draft is checked.
export function CourseWordRow({
  word,
  busy,
  onSave,
  onDelete,
}: {
  word: StudioWord;
  busy: boolean;
  onSave: (values: WordValues) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [translation, setTranslation] = useState(word.translation ?? "");
  const [note, setNote] = useState(word.note ?? "");
  const [meaning, setMeaning] = useState(word.meaning ?? "");
  const [example, setExample] = useState(word.example ?? "");
  const stored = (): WordValues => ({
    translation: word.translation ?? "",
    note: word.note ?? "",
    meaning: word.meaning ?? "",
    example: word.example ?? "",
  });

  function open() {
    setTranslation(word.translation ?? "");
    setNote(word.note ?? "");
    setMeaning(word.meaning ?? "");
    setExample(word.example ?? "");
    setEditing(true);
  }

  async function save() {
    if (await onSave({ translation, note, meaning, example })) setEditing(false);
  }

  if (editing) {
    return (
      <li className="space-y-2 px-4 py-3">
        <p className="break-words text-sm font-medium text-foreground">{word.phrase}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          className="space-y-2"
        >
          <label className="block space-y-1">
            <span className={LABEL}>Translation</span>
            <input
              value={translation}
              onChange={(e) => setTranslation(e.target.value)}
              maxLength={100}
              autoFocus
              className={`${INPUT} min-h-11`}
            />
          </label>
          <label className="block space-y-1">
            <span className={LABEL}>Note (optional)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={`${INPUT} min-h-11`} />
          </label>
          <label className="block space-y-1">
            <span className={LABEL}>Meaning in English (optional)</span>
            <input
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              maxLength={VOCAB_MEANING_MAX}
              className={`${INPUT} min-h-11`}
            />
          </label>
          <label className="block space-y-1">
            <span className={LABEL}>Example sentence (optional)</span>
            <input
              value={example}
              onChange={(e) => setExample(e.target.value)}
              maxLength={VOCAB_EXAMPLE_MAX}
              className={`${INPUT} min-h-11`}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={`${PRIMARY_BUTTON} min-h-11`}>
              {busy ? "Saving…" : "Save"}
            </button>
            <button type="button" onClick={() => setEditing(false)} disabled={busy} className={`${SECONDARY_BUTTON} min-h-11`}>
              Cancel
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="flex min-w-0 flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:gap-2">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="min-w-0 break-words text-sm font-medium text-foreground">{word.phrase}</span>
          {!word.checked && <span className={`${PILL} bg-muted text-muted-foreground`}>Not checked</span>}
        </p>
        <p className={`break-words text-sm ${word.translation ? "text-foreground" : "italic text-muted-foreground"}`}>
          {word.translation ?? "No translation"}
        </p>
        {word.meaning && (
          <p className="break-words text-xs text-muted-foreground">
            <span className="font-medium">Meaning:</span> {word.meaning}
          </p>
        )}
        {word.example && (
          <p className="break-words text-xs text-muted-foreground">
            <span className="font-medium">Example:</span> <span className="italic">{word.example}</span>
          </p>
        )}
        {word.note && <p className="break-words text-xs text-muted-foreground">{word.note}</p>}
      </div>
      {/* Under the text on a phone (three 44px buttons beside it left ~130px for the phrase at
          360px), beside it from sm. -ml-3 lines the first icon up with the text. */}
      <div className="-ml-3 flex shrink-0 items-center sm:ml-0">
        {/* WriteArea is a bare fragment unless the seat is frozen, so the layout is the div's. */}
        <WriteArea className="flex items-center">
          {!word.checked && word.translation && (
            <button
              type="button"
              onClick={() => onSave(stored())}
              disabled={busy}
              aria-label={`Mark "${word.phrase}" checked`}
              title="The translation is right: mark it checked"
              className={`${ICON_BUTTON} min-h-11 min-w-11`}
            >
              <Check className="size-4" />
            </button>
          )}
          <button type="button" onClick={open} disabled={busy} aria-label={`Edit "${word.phrase}"`} className={`${ICON_BUTTON} min-h-11 min-w-11`}>
            <Pencil className="size-4" />
          </button>
          <button type="button" onClick={onDelete} disabled={busy} aria-label={`Delete "${word.phrase}"`} className={`${ICON_BUTTON} min-h-11 min-w-11`}>
            <Trash2 className="size-4" />
          </button>
        </WriteArea>
      </div>
    </li>
  );
}
