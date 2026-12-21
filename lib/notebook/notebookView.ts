import { courseChips, parseCourse, type CourseChip } from "./courseChips";
import { emptyState, type EmptyState } from "./emptyState";
import { fixRows } from "./fixes";
import { notebookRecord, type CompletionRow, type NotebookRecord } from "./record";
import { recordingRows, type RecordingRow } from "./recordings";
import { sourceIndex, type SourceIndex } from "./source";
import { summaryCard, type SummaryCard } from "./summaryCard";
import { parseTab, type NotebookTab } from "./tabs";
import type { FixEntry, NotebookEntry, NotebookSummary, NotebookTake, ReadableCourse, ReadableLesson } from "./types";
import type { VocabCourse, VocabCursor, VocabWord } from "./vocabulary";

/**
 * Everything `/my/notebook` draws, from rows already read (PROG-013, docs/decisions/0239; two
 * parts since VOC-006, 0340). The tab and the course chip filter the list and its counts only: the
 * summary card, the record and the recordings are the learner's whole notebook.
 *
 * Vocabulary arrives as SQL paged it: `vocabAll` is the unfiltered first page's `total` and
 * `courses` (what the chips, the counts and the record need), `vocabPage` the page shown, read for
 * the chosen course and cursor, or null on Fixes.
 */
export type NotebookInput = {
  entries: readonly NotebookEntry[];
  summaries: readonly NotebookSummary[];
  takes: readonly NotebookTake[];
  completion: readonly CompletionRow[];
  courses: readonly ReadableCourse[];
  lessons: readonly ReadableLesson[];
  vocabAll: { total: number; courses: readonly VocabCourse[] };
  vocabPage: { words: readonly VocabWord[]; next: VocabCursor | null } | null;
  /** Whether `vocabPage` is a later page (a `?before=` cursor was read). */
  laterPage: boolean;
  /** `?tab=` and `?course=`, as they came. */
  tab: unknown;
  course: unknown;
};

export type NotebookView = {
  tab: NotebookTab;
  /** The chosen course, or null for All courses. */
  courseId: string | null;
  chips: CourseChip[];
  counts: Record<NotebookTab, number>;
  fixes: FixEntry[];
  /** The page shown on Vocabulary; empty on Fixes. */
  words: VocabWord[];
  /** The next (older) page, or null when this is the last. */
  next: VocabCursor | null;
  laterPage: boolean;
  empty: EmptyState;
  record: NotebookRecord;
  recordings: RecordingRow[];
  summary: SummaryCard | null;
  /** For `rowSource`: titles and links. */
  sources: SourceIndex;
};

/**
 * The chosen course, from what the first reads return: the loader needs it before it reads the
 * Vocabulary page, so it is decided on the ids alone (a chip's title does not change the choice).
 */
export function chosenCourse(entries: readonly NotebookEntry[], vocabCourses: readonly VocabCourse[], raw: unknown): string | null {
  return parseCourse(raw, courseChips(fixRows(entries), vocabCourses, new Map()));
}

export function notebookView(input: NotebookInput): NotebookView {
  const sources = sourceIndex(input.courses, input.lessons);
  const allFixes = fixRows(input.entries);
  const totals = { fixes: allFixes.length, vocabulary: input.vocabAll.total };

  const chips = courseChips(allFixes, input.vocabAll.courses, sources.courses);
  const courseId = parseCourse(input.course, chips);
  const tab = parseTab(input.tab);

  const fixes = allFixes.filter((row) => courseId === null || row.courseId === courseId);
  const counts = {
    fixes: fixes.length,
    vocabulary: courseId === null ? totals.vocabulary : (input.vocabAll.courses.find((c) => c.courseId === courseId)?.count ?? 0),
  };
  const recordings = recordingRows(input.takes, input.entries, input.summaries);
  const summary = summaryCard(input.summaries);
  // Own notes are not shown (they move into Vocabulary, 0332 4.2), so they do not keep the
  // notebook out of its empty state.
  const notebookEmpty = totals.fixes === 0 && totals.vocabulary === 0 && recordings.length === 0 && summary === null;
  const page = tab === "vocabulary" ? input.vocabPage : null;

  return {
    tab,
    courseId,
    chips,
    counts,
    fixes,
    words: page ? [...page.words] : [],
    next: page?.next ?? null,
    laterPage: page !== null && input.laterPage,
    empty: emptyState({ notebookEmpty, shown: counts[tab], inAllCourses: totals[tab] }),
    record: notebookRecord(input.completion, input.takes, totals.vocabulary),
    recordings,
    summary,
    sources,
  };
}
