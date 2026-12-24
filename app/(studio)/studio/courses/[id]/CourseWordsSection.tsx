"use client";

import { useRef, useState } from "react";
import { CheckCheck, ChevronLeft, ChevronRight, Download, Plus, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/app/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import { WriteArea } from "@/app/(studio)/studio/StudioWriteLock";
import { SECONDARY_BUTTON } from "@/app/(studio)/studio/studioClasses";
import { markableIds, WORDS_FILTERS, type StudioWord, type WordsFilter, type WordsPage } from "@/lib/courseWords/studioWords";
import { AddWordForm } from "./AddWordForm";
import { CourseWordRow, type WordValues } from "./CourseWordRow";
import { WordsImportDialog } from "./WordsImportDialog";
import { postJson } from "./postJson";

// AUTH-031 (docs/decisions/0331 input 5, 0337) — the course's word list. It may hold thousands
// of words, so the server pages (50), searches and filters it (studio_course_words_page, 139);
// this component holds one page and never the list. The first page arrives with the course
// page; the rest are fetched from /api/studio/course-words. Search and the filter stay usable
// on a lapsed seat (TCH-008); every control that writes sits in a WriteArea.

const FILTER_LABEL: Record<WordsFilter, string> = {
  all: "All words",
  missing: "Missing translation",
  unchecked: "Not checked yet",
};

const NAV_BUTTON =
  "cursor-pointer inline-flex items-center justify-center min-h-11 min-w-11 px-3 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-accent transition-colors disabled:cursor-not-allowed disabled:opacity-40";

export function CourseWordsSection({ courseId, initial }: { courseId: string; initial: WordsPage }) {
  const [data, setData] = useState<WordsPage>(initial);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<WordsFilter>("all");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [confirm, setConfirm] = useState<StudioWord | null>(null);
  const [confirmPage, setConfirmPage] = useState(false);
  const [marking, setMarking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const seq = useRef(0);

  async function load(next: { query?: string; filter?: WordsFilter; page?: number }) {
    const q = next.query ?? query;
    const f = next.filter ?? filter;
    const p = next.page ?? data.page;
    const mine = ++seq.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ courseId, q, filter: f, page: String(p) });
      const res = await fetch(`/api/studio/course-words?${params}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not load the words.");
      if (mine === seq.current) {
        setData(body as WordsPage);
        setQuery(q);
        setFilter(f);
      }
    } catch (e) {
      if (mine === seq.current) toast.error(e instanceof Error ? e.message : "Could not load the words.");
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }

  // VOC-014 (docs/decisions/0359): the whole list as the CSV the import reads back, whatever the
  // search or the filter shows. Fetched, then saved as a blob (DataPrivacySettings' pattern), so a
  // failure is a toast and never a page of JSON saved as a file.
  async function download() {
    setDownloading(true);
    try {
      const res = await fetch(`/api/studio/course-words/export?${new URLSearchParams({ courseId })}`);
      if (!res.ok) throw new Error(String(res.status));
      const match = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "");
      const url = URL.createObjectURL(await res.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = match?.[1] ?? "course-words.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      toast.error("Could not download the words. Try again.");
    } finally {
      setDownloading(false);
    }
  }

  async function save(word: StudioWord, values: WordValues): Promise<boolean> {
    setBusyId(word.id);
    try {
      const r = await postJson("/api/studio/course-words", { courseId, wordId: word.id, ...values }, "PATCH");
      setData((d) => ({ ...d, rows: d.rows.map((w) => (w.id === word.id ? (r.word as StudioWord) : w)) }));
      toast.success("Saved.");
      // The counts, and under a filter the page itself, may have changed.
      await load({});
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the word.");
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(word: StudioWord) {
    setBusyId(word.id);
    try {
      await fetch(`/api/studio/course-words?${new URLSearchParams({ courseId, wordId: word.id })}`, { method: "DELETE" }).then(
        async (res) => {
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not delete the word.");
        },
      );
      toast.success(`Deleted "${word.phrase}".`);
      await load({});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the word.");
    } finally {
      setBusyId(null);
    }
  }

  const { counts, rows, page, pages, page_size: size, matching } = data;
  const narrowed = query !== "" || filter !== "all";
  // 140: the page's unchecked words with a translation, the ones "Mark this page checked" marks.
  const markable = markableIds(rows);

  async function markPage(ids: string[]) {
    setMarking(true);
    try {
      const r = await postJson("/api/studio/course-words/check", { courseId, wordIds: ids });
      toast.success(`Marked ${r.marked} word${r.marked === 1 ? "" : "s"} checked.`);
      await load({});
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not mark the words.");
    } finally {
      setMarking(false);
    }
  }
  const from = matching === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, matching);

  return (
    <section className="mt-8 space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">Words</h2>
        <p className="text-xs text-muted-foreground">
          The course&apos;s word list. When a learner saves one of these phrases, it arrives with this translation. Edit a
          word, or tick it, to mark it checked.
        </p>
        <p className="text-sm text-foreground">
          {counts.all.toLocaleString("en")} word{counts.all === 1 ? "" : "s"} · {counts.missing.toLocaleString("en")} missing a
          translation · {counts.unchecked.toLocaleString("en")} not checked yet
        </p>
      </div>

      {/* WriteArea is a bare fragment unless the seat is frozen, so the layout is the div's. */}
      <div className="flex flex-wrap gap-2">
        <WriteArea className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAdding((a) => !a)} className={`${SECONDARY_BUTTON} min-h-11`}>
            <Plus className="size-4" /> Add word
          </button>
          <button type="button" onClick={() => setImporting(true)} className={`${SECONDARY_BUTTON} min-h-11`}>
            <Upload className="size-4" /> Import file
          </button>
        </WriteArea>
        {/* Outside the WriteArea: reading stays open on a lapsed seat (0337 item 9). */}
        {counts.all > 0 && (
          <button type="button" onClick={() => void download()} disabled={downloading} className={`${SECONDARY_BUTTON} min-h-11`}>
            <Download className="size-4" /> {downloading ? "Downloading…" : "Download CSV"}
          </button>
        )}
      </div>

      {adding && (
        <WriteArea>
          <AddWordForm
            courseId={courseId}
            onAdded={async (restored) => {
              toast.success(restored ? "Added back to the list." : "Added.");
              await load({});
            }}
          />
        </WriteArea>
      )}

      {counts.all > 0 && (
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                load({ query: text.trim(), page: 1 });
              }}
              className="flex min-w-0 flex-1 gap-2"
            >
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Search phrase or translation"
                aria-label="Search phrase or translation"
                enterKeyHint="search"
                maxLength={100}
                className="min-h-11 min-w-0 flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-brand"
              />
              <button
                type="submit"
                aria-label="Search"
                className="cursor-pointer inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <Search className="size-4" />
              </button>
            </form>
            <Select value={filter} onValueChange={(v) => load({ filter: v as WordsFilter, page: 1 })}>
              <SelectTrigger className="min-h-11 w-full sm:w-56" aria-label="Show">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WORDS_FILTERS.map((f) => (
                  <SelectItem key={f} value={f}>
                    {FILTER_LABEL[f]} ({counts[f].toLocaleString("en")})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {narrowed && (
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span>
                Showing {matching.toLocaleString("en")} of {counts.all.toLocaleString("en")}
              </span>
              <button
                type="button"
                onClick={() => {
                  setText("");
                  load({ query: "", filter: "all", page: 1 });
                }}
                className="inline-flex min-h-11 cursor-pointer items-center text-brand-text hover:underline"
              >
                Clear filters
              </button>
            </p>
          )}
        </div>
      )}

      {counts.all === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No words yet. They arrive with the course file, or add them here or from a file.
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No word matches.
        </p>
      ) : (
        <ul className={`divide-y divide-border rounded-2xl border border-border ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {rows.map((w) => (
            <CourseWordRow
              key={`${w.id}:${w.updated_at}`}
              word={w}
              busy={busyId === w.id}
              onSave={(v) => save(w, v)}
              onDelete={() => setConfirm(w)}
            />
          ))}
        </ul>
      )}

      {/* Under the list, above the arrows: read the page, mark it, turn the page. */}
      {markable.length > 0 && (
        <div className="flex">
          <WriteArea>
            <button
              type="button"
              onClick={() => setConfirmPage(true)}
              disabled={loading || marking}
              className={`${SECONDARY_BUTTON} min-h-11`}
            >
              <CheckCheck className="size-4" /> {marking ? "Marking…" : `Mark this page checked (${markable.length})`}
            </button>
          </WriteArea>
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2" aria-label="Word pages">
          <button type="button" onClick={() => load({ page: page - 1 })} disabled={loading || page <= 1} className={NAV_BUTTON} aria-label="Previous page">
            <ChevronLeft className="size-4" />
          </button>
          <span className="text-center text-xs tabular-nums text-muted-foreground">
            {from.toLocaleString("en")}–{to.toLocaleString("en")} of {matching.toLocaleString("en")} · page {page} of {pages}
          </span>
          <button type="button" onClick={() => load({ page: page + 1 })} disabled={loading || page >= pages} className={NAV_BUTTON} aria-label="Next page">
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}

      <WordsImportDialog courseId={courseId} open={importing} onOpenChange={setImporting} onImported={() => load({ page: 1 })} />

      <AlertDialog open={confirmPage} onOpenChange={setConfirmPage}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Mark {markable.length} word{markable.length === 1 ? "" : "s"} on this page checked?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Only the words on this page that have a translation and aren&apos;t checked yet. Do it once you&apos;ve read
              them. Words without a translation stay under Missing translation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                markPage(markable);
                setConfirmPage(false);
              }}
              className="rounded-xl cursor-pointer"
            >
              Mark checked
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Delete &ldquo;{confirm?.phrase}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              It leaves the list, and a new import of the course file won&apos;t bring it back. Adding it here, or importing a
              file with it, will. Words learners already saved keep their translation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl cursor-pointer">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirm) remove(confirm);
                setConfirm(null);
              }}
              className="rounded-xl cursor-pointer"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
