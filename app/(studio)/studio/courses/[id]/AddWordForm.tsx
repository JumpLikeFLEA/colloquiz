"use client";

import { useState } from "react";
import { toast } from "sonner";
import { INPUT, LABEL, PRIMARY_BUTTON } from "@/app/(studio)/studio/studioClasses";
import { postJson } from "./postJson";

// AUTH-031 (docs/decisions/0337) — add one word to the course's list. A phrase already in the
// list is refused; one deleted in Studio comes back with what is typed here
// (studio_course_word_add, 139). The phrase is normalised on the server route, as a learner's is.
export function AddWordForm({ courseId, onAdded }: { courseId: string; onAdded: (restored: boolean) => Promise<void> }) {
  const [phrase, setPhrase] = useState("");
  const [translation, setTranslation] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    try {
      const r = await postJson("/api/studio/course-words", { courseId, phrase, translation, note });
      setPhrase("");
      setTranslation("");
      setNote("");
      await onAdded(Boolean(r.restored));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the word.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-3"
    >
      <label className="block space-y-1">
        <span className={LABEL}>Phrase (up to 5 words)</span>
        <input value={phrase} onChange={(e) => setPhrase(e.target.value)} maxLength={40} required className={`${INPUT} min-h-11`} />
      </label>
      <label className="block space-y-1">
        <span className={LABEL}>Translation</span>
        <input value={translation} onChange={(e) => setTranslation(e.target.value)} maxLength={100} className={`${INPUT} min-h-11`} />
      </label>
      <label className="block space-y-1">
        <span className={LABEL}>Note (optional)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={`${INPUT} min-h-11`} />
      </label>
      <div className="sm:col-span-3">
        <button type="submit" disabled={busy || phrase.trim() === ""} className={`${PRIMARY_BUTTON} min-h-11`}>
          {busy ? "Adding…" : "Add"}
        </button>
      </div>
    </form>
  );
}
