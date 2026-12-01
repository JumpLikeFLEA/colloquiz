"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { WriteArea } from "@/app/(studio)/studio/StudioWriteLock";
import {
  CHIP_LABEL_MAX_LENGTH,
  MAX_COURSE_PHRASES,
  PHRASE_MAX_LENGTH,
  phraseErrors,
  toPhrasePayload,
  type CoursePhrase,
  type PhraseDraft,
  type PhraseError,
} from "@/lib/coursePhrases/phrases";
import { postJson } from "./postJson";

// docs/decisions/0277 — the course's signature phrases: short English lines a learner can
// say after the course. The landing's talking dino says them and links to this course; the
// dino game uses them too. set_course_phrases (117) decides who may save and re-checks every
// rule; the row errors here are the same rules shown before the round trip.

const ROW_ERRORS: Record<PhraseError, string> = {
  empty: "Write the phrase, or remove the row.",
  too_long: `Keep it to one line of at most ${PHRASE_MAX_LENGTH} characters.`,
  label_too_long: `Keep the chip label to at most ${CHIP_LABEL_MAX_LENGTH} characters.`,
  duplicate: "This phrase is already in the list.",
};

const INPUT_CLASS =
  "w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-brand focus:outline-none aria-[invalid=true]:border-destructive-border";
const ICON_BUTTON =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40";

function toDrafts(phrases: readonly CoursePhrase[]): PhraseDraft[] {
  return phrases.map((p) => ({ text: p.text, label: p.chipLabel ?? "" }));
}

export function CoursePhrasesSection({ courseId, phrases }: { courseId: string; phrases: CoursePhrase[] }) {
  const router = useRouter();
  const saved = toDrafts(phrases);
  const [rows, setRows] = useState<PhraseDraft[]>(saved);
  const [busy, setBusy] = useState(false);

  const errors = phraseErrors(rows);
  const dirty = JSON.stringify(toPhrasePayload(rows)) !== JSON.stringify(toPhrasePayload(saved));
  const valid = errors.every((e) => e === null);

  function update(i: number, patch: Partial<PhraseDraft>) {
    setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  }
  function move(i: number, by: -1 | 1) {
    setRows((r) => {
      const next = [...r];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  }
  function remove(i: number) {
    setRows((r) => r.filter((_, j) => j !== i));
  }

  async function save() {
    setBusy(true);
    try {
      await postJson("/api/studio/course-phrases", { courseId, phrases: toPhrasePayload(rows) });
      toast.success("Phrases saved.");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the phrases.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold text-foreground">Signature phrases</h2>
      <p className="text-xs text-muted-foreground">
        Short English lines a learner can say after this course, such as “No way! You bought a food truck?”.
        On the home page a little dinosaur says them and links here. Two to five work best. A course with
        none doesn’t appear there.
      </p>
      <WriteArea>
        {rows.length > 0 && (
          <ol className="space-y-3">
            {rows.map((row, i) => {
              const err = errors[i];
              const textId = `phrase-${i}`;
              const labelId = `phrase-label-${i}`;
              const errId = `phrase-error-${i}`;
              const textLen = row.text.trim().length;
              const labelLen = row.label.trim().length;
              return (
                <li key={i} className="rounded-xl border border-border p-3">
                  <div className="flex items-start gap-2">
                    <span className="mt-2.5 w-5 shrink-0 text-sm font-semibold tabular-nums text-muted-foreground">{i + 1}.</span>
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_12rem]">
                      <div className="min-w-0">
                        <label htmlFor={textId} className="text-xs font-medium text-foreground">
                          Phrase
                        </label>
                        <input
                          id={textId}
                          className={INPUT_CLASS}
                          value={row.text}
                          maxLength={PHRASE_MAX_LENGTH + 20}
                          aria-invalid={err === "empty" || err === "too_long" || err === "duplicate"}
                          aria-describedby={err ? errId : undefined}
                          onChange={(e) => update(i, { text: e.target.value })}
                        />
                        <p
                          className={`mt-1 text-right text-xs tabular-nums ${textLen > PHRASE_MAX_LENGTH ? "text-destructive-text" : "text-muted-foreground"}`}
                        >
                          {textLen} / {PHRASE_MAX_LENGTH}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor={labelId} className="text-xs font-medium text-foreground">
                          Chip label (optional)
                        </label>
                        <input
                          id={labelId}
                          className={INPUT_CLASS}
                          value={row.label}
                          maxLength={CHIP_LABEL_MAX_LENGTH + 10}
                          aria-invalid={err === "label_too_long"}
                          aria-describedby={err === "label_too_long" ? errId : undefined}
                          onChange={(e) => update(i, { label: e.target.value })}
                        />
                        <p
                          className={`mt-1 text-right text-xs tabular-nums ${labelLen > CHIP_LABEL_MAX_LENGTH ? "text-destructive-text" : "text-muted-foreground"}`}
                        >
                          {labelLen} / {CHIP_LABEL_MAX_LENGTH}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pl-7">
                    {err ? (
                      <p id={errId} className="text-xs text-destructive-text">
                        {ROW_ERRORS[err]}
                      </p>
                    ) : (
                      <span />
                    )}
                    <div className="flex">
                      <button type="button" className={ICON_BUTTON} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move phrase ${i + 1} up`}>
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={ICON_BUTTON}
                        disabled={i === rows.length - 1}
                        onClick={() => move(i, 1)}
                        aria-label={`Move phrase ${i + 1} down`}
                      >
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={`${ICON_BUTTON} hover:text-destructive-text`}
                        onClick={() => remove(i)}
                        aria-label={`Remove phrase ${i + 1}`}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setRows((r) => [...r, { text: "", label: "" }])}
            disabled={rows.length >= MAX_COURSE_PHRASES}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden="true" />
            Add phrase
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || !dirty || !valid}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save phrases"}
          </button>
          {rows.length >= MAX_COURSE_PHRASES && (
            <span className="text-xs text-muted-foreground">A course has at most {MAX_COURSE_PHRASES} phrases.</span>
          )}
        </div>
      </WriteArea>
      <p className="text-xs text-muted-foreground">
        The chip label is the short text on the home page’s phrase button. Leave it empty to show the whole phrase.
      </p>
    </section>
  );
}
