"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { ERROR_BOX, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/app/(studio)/studio/studioClasses";
import { parseWordsTable, WORDS_IMPORT_MAX_ROWS, type WordsTable } from "@/lib/courseWords/wordsTable";
import { refusedRowMessage, type WordsImportResult } from "@/lib/courseWords/studioWords";
import { postJson } from "./postJson";

// AUTH-031 (docs/decisions/0337) — import a CSV or TSV file of words. The browser reads the
// file (lib/courseWords/wordsTable.ts) and asks the server for a preview: what would be added,
// brought back, changed and left alone, and every refused row with its line and reason. "Import"
// then sends the same rows once more to write. Refused rows are skipped (owner, 2026-12-20).
export function WordsImportDialog({
  courseId,
  open,
  onOpenChange,
  onImported,
}: {
  courseId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [table, setTable] = useState<WordsTable | null>(null);
  const [preview, setPreview] = useState<WordsImportResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function reset() {
    setTable(null);
    setPreview(null);
    setProblem(null);
  }

  async function pick(file: File | undefined) {
    reset();
    if (!file) return;
    const t = parseWordsTable(await file.text());
    if (t.rows.length === 0) return setProblem("The file has no words in it.");
    if (t.rows.length > WORDS_IMPORT_MAX_ROWS) {
      return setProblem(`The file has ${t.rows.length.toLocaleString("en")} rows; the most is 10,000. Split it and import each part.`);
    }
    setTable(t);
    setBusy(true);
    try {
      setPreview(await postJson("/api/studio/course-words/import", { courseId, words: t.rows, dryRun: true }));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Could not read the file.");
    } finally {
      setBusy(false);
    }
  }

  async function write() {
    if (!table) return;
    setBusy(true);
    try {
      const r: WordsImportResult = await postJson("/api/studio/course-words/import", { courseId, words: table.rows, dryRun: false });
      toast.success(`Imported: ${r.added} new, ${r.restored} brought back, ${r.updated} changed.`);
      onOpenChange(false);
      reset();
      onImported();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not import the file.");
    } finally {
      setBusy(false);
    }
  }

  const writes = preview ? preview.added + preview.restored + preview.updated : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import words from a file</DialogTitle>
          <DialogDescription>
            A CSV or TSV file, one word per row: phrase, translation, note, meaning, example (the last four may be empty). A
            phrase already in the list is updated, never added twice. An empty cell keeps what the word has.
          </DialogDescription>
        </DialogHeader>

        <input
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          onChange={(e) => pick(e.target.files?.[0])}
          disabled={busy}
          aria-label="Word list file"
          className="block w-full min-w-0 text-sm text-foreground file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:text-sm file:font-medium file:text-foreground"
        />

        {problem && <p className={ERROR_BOX}>{problem}</p>}
        {busy && !preview && <p className="text-sm text-muted-foreground">Checking the file…</p>}

        {preview && table && (
          <div className="space-y-3 text-sm">
            <ul className="space-y-0.5 text-foreground">
              <li>{preview.added} new</li>
              {preview.restored > 0 && <li>{preview.restored} brought back (they had been deleted)</li>}
              <li>{preview.updated} changed (they will be marked checked)</li>
              <li>{preview.unchanged} unchanged</li>
              <li>{preview.refused} refused</li>
            </ul>
            {table.extraCells.length > 0 && (
              <p className="break-words text-xs text-muted-foreground">
                Lines {table.extraCells.slice(0, 10).join(", ")}
                {table.extraCells.length > 10 ? "…" : ""} have more than five cells; the extra cells are ignored.
              </p>
            )}
            {preview.refused_rows.length > 0 && (
              <div className="space-y-1">
                <p className="font-medium text-foreground">Refused rows, skipped:</p>
                <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                  {preview.refused_rows.map((r) => (
                    <li key={r.position} className="break-words text-xs">
                      <span className="tabular-nums text-muted-foreground">Line {table.lines[r.position - 1] ?? r.position}</span>
                      {r.phrase ? <span className="text-foreground"> · {r.phrase}</span> : null}
                      <span className="text-muted-foreground"> · {refusedRowMessage(r.error)}</span>
                    </li>
                  ))}
                </ul>
                {preview.refused > preview.refused_rows.length && (
                  <p className="text-xs text-muted-foreground">
                    And {preview.refused - preview.refused_rows.length} more.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <button type="button" onClick={() => onOpenChange(false)} disabled={busy} className={`${SECONDARY_BUTTON} min-h-11`}>
            Cancel
          </button>
          <button type="button" onClick={write} disabled={busy || !preview || writes === 0} className={`${PRIMARY_BUTTON} min-h-11`}>
            {busy && preview ? "Importing…" : `Import ${writes} word${writes === 1 ? "" : "s"}`}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
