"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, X } from "lucide-react";
import { noteLength } from "@/lib/notebook/noteForm";
import { VOCAB_NOTE_MAX, VOCAB_TRANSLATION_MAX } from "@/lib/vocabulary/phrase";
import type { SavedWord, WordError } from "@/lib/vocabulary/wordForm";
import { VocabPlayButton } from "@/app/components/VocabPlayButton";
import { PAPER_LINK_INLINE_CLASS } from "../../../surfaceClasses";
import { CHIP_BUTTON } from "./chipClasses";
import { editSavedWord, savedWordAudio } from "./selectionSaveAction";
import { savedWordCopy } from "./savedWordCopy";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import { useLessonCopy } from "@/app/components/lesson-player/LessonCopyContext";

/**
 * VOC-005 (docs/decisions/0338) — the Save chip once a word is saved, as the VIS-009 canvas draws
 * it: "Saved to Vocabulary" and Close; a violet-tinted box with the phrase and its translation, or
 * "Translation on its way" until the lookup answers; while it is pending, an always-open field to
 * type one; then Add a note, Undo and Vocabulary. "Add a note" opens the note in place (the
 * canvas's note state), saved through `vocab_edit`.
 *
 * ▶ (VOC-004, docs/decisions/0350 Decision 7) sits at the right of the violet box once the word
 * has a clip. A new word is voiced after the save answers, so the panel looks again at about 2, 4
 * and 8 s (`savedWordAudio`, a read only), stops as soon as a clip arrives or the chip closes, and
 * shows nothing extra if none does: no spinner, no "No sound yet" (owner, 2026-12-22).
 *
 * A separate chunk (next/dynamic in SelectionSaveChip), fetched when a selection first becomes
 * saveable, so the signed-in lesson's first load does not carry it (the card's budget, 0338).
 *
 * Undo is offered only for a word this tap added: a phrase already in Vocabulary shows "Already in
 * your Vocabulary" and no Undo, since Undo would delete a word the learner saved before.
 */
const FIELD = "paper-input w-full rounded-xl px-3 py-2 text-base";
/** When the panel looks for a new word's clip, from its opening (owner, 2026-12-22: about 2, 4 and 8 s). */
const CLIP_LOOKS_MS = [2000, 4000, 8000];

const SMALL_CTA =
  "inline-flex min-h-11 flex-none cursor-pointer items-center rounded-xl border-2 border-ink bg-brand px-4 text-sm font-semibold text-white shadow-offset outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-default disabled:opacity-70";

export function SavedWordPanel({
  word,
  existing,
  undoing,
  vocabularyHref,
  onWordChange,
  onUndo,
  onClose,
  onEditing,
}: {
  word: SavedWord;
  /** The phrase was already in Vocabulary: no Undo. */
  existing: boolean;
  undoing: boolean;
  vocabularyHref: string;
  onWordChange: (word: SavedWord) => void;
  onUndo: () => void;
  onClose: () => void;
  /** The note is open: the chip's idle timer waits. */
  onEditing: (editing: boolean) => void;
}) {
  const t = useLessonCopy("savedWord", savedWordCopy);
  const uid = useId();
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState(word.note ?? "");
  const [translation, setTranslation] = useState("");
  const [busy, setBusy] = useState<"note" | "translation" | null>(null);
  const [error, setError] = useState<WordError | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (noteOpen) noteRef.current?.focus();
  }, [noteOpen]);

  // The clip's three looks; unmounting (the chip closes) cancels the rest.
  const latest = useRef(word);
  useEffect(() => {
    latest.current = word;
  });
  const hasClip = word.audioKey !== null;
  useEffect(() => {
    if (hasClip) return;
    let stopped = false;
    const timers = CLIP_LOOKS_MS.map((ms) =>
      setTimeout(async () => {
        if (stopped) return;
        const { audioKey } = await savedWordAudio(word.id).catch(() => ({ audioKey: null }));
        if (stopped || !audioKey) return;
        stopped = true;
        timers.forEach(clearTimeout);
        onWordChange({ ...latest.current, audioKey });
      }, ms),
    );
    return () => {
      stopped = true;
      timers.forEach(clearTimeout);
    };
    // One series per word: a note or translation edit must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id, hasClip]);

  function openNote(open: boolean) {
    setNoteOpen(open);
    setError(null);
    onEditing(open);
  }

  async function save(kind: "note" | "translation") {
    const typed = kind === "translation" ? translation.trim() : null;
    if (kind === "translation" && !typed) return;
    if (kind === "note" && noteLength(note) > VOCAB_NOTE_MAX) return setError("note_too_long");
    if (typed !== null && noteLength(typed) > VOCAB_TRANSLATION_MAX) return setError("translation_too_long");
    setBusy(kind);
    setError(null);
    const nextNote = kind === "note" ? note : (word.note ?? "");
    const result = await editSavedWord(word.id, word.phrase, nextNote, typed).catch(() => ({ ok: false as const, error: "failed" as const }));
    setBusy(null);
    if (!result.ok) return setError(result.error);
    onWordChange(result.word);
    if (kind === "note") openNote(false);
    else setTranslation("");
  }

  const errorText = error ? (t.editRefusals[error as keyof typeof t.editRefusals] ?? t.editRefusals.failed) : null;
  const pending = word.translation === null;
  const noteCount = noteLength(note);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex min-w-0 items-center gap-2">
        <div role="status" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-2 text-sm font-semibold text-foreground">
          <CheckCircle2 className="size-5 flex-none text-success" aria-hidden="true" />
          <span className="min-w-0 truncate">{existing ? t.alreadySaved : t.saved}</span>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className={`${CHIP_BUTTON} ml-auto size-11 justify-center px-0`}>
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex min-w-0 items-center gap-2 rounded-lg bg-brand-subtle py-2 pr-2 pl-3" data-selection-save="word">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span lang="en" className="break-words text-base font-bold text-brand-text">
            {word.phrase}
          </span>
          {pending ? (
            <span className="text-sm text-muted-foreground" data-selection-save="pending">
              {t.pending}
            </span>
          ) : (
            <span className="break-words text-sm text-foreground" data-selection-save="translation">
              {word.translation}
            </span>
          )}
        </div>
        <VocabPlayButton audioKey={word.audioKey} label={fillTemplate(t.play, { phrase: word.phrase })} />
      </div>

      {pending && !noteOpen && (
        <form
          className="flex flex-col gap-1 px-2 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            void save("translation");
          }}
        >
          <label htmlFor={`${uid}-tr`} className="text-sm font-semibold text-foreground">
            {t.typeTranslation}
          </label>
          <div className="flex min-w-0 gap-2">
            <input
              id={`${uid}-tr`}
              lang="ru"
              autoComplete="off"
              value={translation}
              placeholder={t.translationPlaceholder}
              onChange={(e) => setTranslation(e.target.value)}
              className={`${FIELD} min-w-0 flex-1`}
            />
            {translation.trim() !== "" && (
              <button type="submit" disabled={busy !== null} className={SMALL_CTA}>
                {busy === "translation" ? t.savingNote : t.saveTranslation}
              </button>
            )}
          </div>
        </form>
      )}

      {noteOpen && (
        <form
          className="flex flex-col gap-1 px-2 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            void save("note");
          }}
        >
          <label htmlFor={`${uid}-note`} className="text-sm font-semibold text-foreground">
            {t.noteLabel}
          </label>
          <textarea
            ref={noteRef}
            id={`${uid}-note`}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-describedby={`${uid}-count`}
            className={`${FIELD} resize-none`}
          />
          <span id={`${uid}-count`} className={`text-xs tabular-nums ${noteCount > VOCAB_NOTE_MAX ? "text-destructive-text" : "text-muted-foreground"}`}>
            {noteCount} / {VOCAB_NOTE_MAX}
          </span>
          <div className="flex justify-end gap-1 pb-1">
            <button type="button" onClick={() => openNote(false)} className={CHIP_BUTTON}>
              {t.cancel}
            </button>
            <button type="submit" disabled={busy !== null} className={SMALL_CTA}>
              {busy === "note" ? t.savingNote : t.saveNote}
            </button>
          </div>
        </form>
      )}

      {errorText && (
        <p role="alert" className="px-2 text-sm text-destructive-text" data-selection-save="edit-refused">
          {errorText}
        </p>
      )}

      {!noteOpen && (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-1">
          <button type="button" disabled={undoing} onClick={() => openNote(true)} className={`${CHIP_BUTTON} text-brand-text`}>
            {t.addNote}
          </button>
          {!existing && (
            <button type="button" disabled={undoing} onClick={onUndo} className={CHIP_BUTTON}>
              {undoing ? t.undoing : t.undo}
            </button>
          )}
          <Link href={vocabularyHref} className={`inline-flex min-h-11 flex-none items-center rounded-lg px-2 text-sm ${PAPER_LINK_INLINE_CLASS}`}>
            {t.vocabulary}
          </Link>
        </div>
      )}
    </div>
  );
}
