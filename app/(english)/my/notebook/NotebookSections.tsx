import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Bookmark, ChevronDown, Download, Mic, Plus, Sparkles } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { notebookHref } from "@/lib/notebook/href";
import type { NotebookView } from "@/lib/notebook/notebookView";
import type { RecordingRow } from "@/lib/notebook/recordings";
import { openLessonHref, rowSource, type SourceRow } from "@/lib/notebook/source";
import type { SummaryCard as Card } from "@/lib/notebook/summaryCard";
import { NOTEBOOK_TABS } from "@/lib/notebook/tabs";
import type { FixEntry, SummaryKind } from "@/lib/notebook/types";
import { cursorParam, translationState, type VocabWord } from "@/lib/notebook/vocabulary";
import { soundState } from "@/lib/vocabulary/speech/soundState";
import { VocabPlayButton } from "@/app/components/VocabPlayButton";
import { phraseError, vocabPhrase } from "@/lib/vocabulary/phrase";
import { changedWords } from "@/lib/voice/analysis/changedWords";
import { recordingFormat } from "@/lib/voice/download";
import { LocalDateTime } from "../../LocalDateTime";
import { OFFSET_CTA_CLASS, PAPER_EMPTY_BOX_CLASS, PAPER_LINK_CLASS, PAPER_LINK_INLINE_CLASS, PAPER_PANEL_CLASS } from "../../surfaceClasses";
import { myCopy } from "../myCopy";
import { AddWord } from "./AddWord";
import { EntryActions } from "./EntryActions";
import { FixToVocabulary } from "./FixToVocabulary";
import { notebookCopy } from "./notebookCopy";
import { noteFormCopy, type NoteFormStrings } from "./noteFormCopy";
import { TypeTranslation } from "./TypeTranslation";
import { WordActions } from "./WordActions";
import { wordCopy } from "./wordCopy";

/**
 * The notebook page's sections (PROG-014, docs/decisions/0240). Server Components: the tabs and the
 * course chips are links, the recordings fold in a native `<details>`. Nothing is filtered or
 * decided here; `notebookView` (lib/notebook) already did. No audio player (0120 Decision 3).
 *
 * Copied text is the learner's English or the model's, so it carries `lang="en"`; a word's phrase
 * and sentence are English too; a translation and a note can be in any language and do not.
 *
 * VOC-006 (docs/decisions/0340): two parts, Fixes and Vocabulary (the VIS-009 canvas). Said
 * phrases, To try and own notes are gone from the page.
 */
type Props = { lang: SurfaceLang; view: NotebookView };

/** One language's form strings, without the confirmation builders: what a client component gets. */
function formStrings(lang: SurfaceLang): NoteFormStrings {
  const { confirm: _confirm, ...strings } = noteFormCopy[lang];
  return strings;
}

const SMALL_PILL_CLASS = "inline-flex w-fit items-center rounded-full bg-brand-subtle px-2 py-0.5 text-xs font-medium text-brand-text";
const FOCUS_CLASS = "outline-none focus-visible:ring-2 focus-visible:ring-brand";

const localeFor = (lang: SurfaceLang) => (lang === "ru" ? "ru-RU" : "en-GB");

function kindLabel(kind: SummaryKind, lang: SurfaceLang): string {
  const m = myCopy[lang];
  return kind === "final" ? m.aiFinal : kind === "interim" ? m.aiInterim : m.aiFirst;
}

/** "Course · Lesson", a link where the lesson has a page for this learner. */
function Source({ row, view }: { row: SourceRow; view: NotebookView }) {
  const { courseTitle, lessonTitle, href } = rowSource(row, view.sources);
  const text = [courseTitle, lessonTitle].filter(Boolean).join(" · ");
  if (!text) return null;
  return (
    <p className="break-words text-xs text-muted-foreground">
      {href ? (
        <Link href={href} prefetch={false} className={`rounded underline-offset-4 hover:underline ${FOCUS_CLASS}`}>
          {text}
        </Link>
      ) : (
        text
      )}
    </p>
  );
}

export function SummarySection({ lang, view, card }: Props & { card: Card }) {
  const m = notebookCopy[lang];
  const { summary, text, follow } = card;
  return (
    <section className={`${PAPER_PANEL_CLASS} flex flex-col gap-3 p-4 sm:p-5`} data-notebook="summary">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 flex-none text-brand-text" aria-hidden="true" />
        <h2 className="text-base font-semibold text-foreground">{m.summaryTitle}</h2>
        <span className={SMALL_PILL_CLASS}>{kindLabel(summary.kind, lang)}</span>
      </div>
      {text && (
        <p lang="en" className="break-words text-sm text-foreground sm:text-base">
          {text}
        </p>
      )}
      {follow.kind === "none" ? (
        <p className="text-sm text-muted-foreground">{m.noFollow}</p>
      ) : (
        <div className="rounded-xl bg-brand-subtle p-3">
          <p className="text-xs font-semibold text-brand-text">{follow.kind === "goal" ? m.goal : m.nextStep}</p>
          <p lang="en" className="break-words text-sm text-foreground">
            {follow.text}
          </p>
        </div>
      )}
      <Source row={summary} view={view} />
      <p className="text-xs text-muted-foreground">{myCopy[lang].aiLead}</p>
      <EntryActions
        strings={formStrings(lang)}
        kind="summary"
        id={summary.submissionId}
        confirm={noteFormCopy[lang].confirm.summary()}
        label={m.summaryTitle}
      />
    </section>
  );
}

/** The three numbers, in one row at every width (0235; VOC-006: words saved, no phrases said). */
export function RecordRow({ lang, view }: Props) {
  const m = notebookCopy[lang];
  const cells = [
    [view.record.lessonsCompleted, m.lessonsCompleted],
    [view.record.recordingsSent, m.recordingsSent],
    [view.record.wordsSaved, m.wordsSaved],
  ] as const;
  return (
    <dl aria-label={m.recordLabel} className={`${PAPER_PANEL_CLASS} grid grid-cols-3 divide-x divide-border`} data-notebook="record">
      {cells.map(([value, label]) => (
        <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-0.5 px-0.5 py-3 text-center sm:px-2">
          <dt className="text-[11px] leading-tight text-muted-foreground sm:text-xs">{label}</dt>
          <dd className="font-display text-xl font-extrabold text-foreground sm:text-2xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const CHIP_CLASS = `inline-flex min-h-11 max-w-full items-center rounded-full border-2 border-ink px-4 py-1.5 text-sm font-semibold transition-colors ${FOCUS_CLASS}`;
const CHIP_ON_CLASS = "bg-highlight text-highlight-foreground";
const CHIP_OFF_CLASS = "bg-card text-foreground hover:bg-muted";

function CourseChips({ lang, view }: Props) {
  const m = notebookCopy[lang];
  if (view.chips.length === 0) return null;
  const chips = [{ courseId: null, title: m.allCourses }, ...view.chips];
  return (
    <nav aria-label={m.coursesLabel} className="flex flex-wrap gap-2" data-notebook="chips">
      {chips.map((c) => {
        const on = c.courseId === view.courseId;
        return (
          <Link
            key={c.courseId ?? "all"}
            href={notebookHref(view.tab, c.courseId)}
            scroll={false}
            prefetch={false}
            aria-current={on ? "true" : undefined}
            className={`${CHIP_CLASS} ${on ? CHIP_ON_CLASS : CHIP_OFF_CLASS}`}
          >
            <span className="min-w-0 break-words">{c.title ?? m.untitledCourse}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Tabs({ lang, view }: Props) {
  const m = notebookCopy[lang];
  return (
    <nav aria-label={m.tabsLabel} className="flex border-b-2 border-ink" data-notebook="tabs">
      {NOTEBOOK_TABS.map((tab) => {
        const on = tab === view.tab;
        return (
          <Link
            key={tab}
            href={notebookHref(tab, view.courseId)}
            scroll={false}
            prefetch={false}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 min-w-0 flex-auto flex-wrap items-center justify-center gap-x-1.5 border-b-4 px-1 py-2 text-sm font-semibold sm:flex-none sm:px-5 ${FOCUS_CLASS} ${on ? "border-brand text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {m.tabs[tab]}
            <span className="text-xs font-medium tabular-nums">{view.counts[tab]}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Row({ id, children }: { id: string; children: ReactNode }) {
  return (
    <li className="flex min-w-0 gap-3 p-4" data-row={id}>
      {children}
    </li>
  );
}

/** The correction with the words that differ from the quote marked, as the AI feedback card marks them (0302). */
function Correction({ quote, correction }: { quote: string; correction: string }) {
  return (
    <span lang="en">
      {changedWords(quote, correction).map((run, i) =>
        run.changed ? (
          <span key={i} className="rounded bg-brand-subtle px-1 py-0.5 text-brand-text">
            {run.text}
          </span>
        ) : (
          <span key={i}>{run.text}</span>
        ),
      )}
    </span>
  );
}

/** The Better line, with "+" or the highlight hint (VOC-006) when it can go into Vocabulary. */
function BetterLine({ lang, view, fix }: Props & { fix: FixEntry }) {
  const m = notebookCopy[lang];
  const line = (
    <p className="break-words text-base font-semibold leading-7 text-foreground">
      <span className="font-medium text-brand-text">{m.better}:</span> <Correction quote={fix.quote} correction={fix.correction} />
    </p>
  );
  // "+" adds the whole line when it fits the word rule (0332 section 3); otherwise the learner
  // highlights part of it. vocab_add_from_fix checks the same rule and that the phrase is in the line.
  const whole = vocabPhrase(fix.correction);
  const fits = phraseError(whole) === null;
  return (
    <FixToVocabulary
      strings={wordCopy[lang]}
      entryId={fix.id}
      mode={fits ? { kind: "plus", phrase: whole, label: m.addsHint.replace("{phrase}", whole) } : { kind: "highlight", hint: m.highlightHint }}
      vocabularyHref={notebookHref("vocabulary", view.courseId)}
    >
      {line}
    </FixToVocabulary>
  );
}

function FixRows({ lang, view }: Props) {
  const m = notebookCopy[lang];
  return view.fixes.map((f) => (
    <Row key={f.id} id={f.id}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className={f.explanation ? "grid gap-x-6 gap-y-1 lg:grid-cols-2 lg:items-start" : undefined}>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="break-words text-sm text-muted-foreground">
              {m.youSaid}:{" "}
              <del>
                <q lang="en">{f.quote}</q>
              </del>
            </p>
            <BetterLine lang={lang} view={view} fix={f} />
          </div>
          {f.explanation && (
            <>
              {/* PROG-025 (0300): why it was a mistake, in a native fold like the lesson's "Why?"
                  (no client JS). Model text, so lang="en" on the panel. From `lg` the row has an
                  empty right half, so the same text stands open there instead (0309); display:none
                  keeps the other copy from a screen reader. */}
              <details className="group/why min-w-0 lg:hidden" data-notebook="why">
                <summary
                  className={`-ml-2 inline-flex min-h-11 cursor-pointer list-none items-center rounded-md px-2 text-sm font-medium text-muted-foreground underline decoration-dotted underline-offset-2 transition-colors hover:text-foreground ${FOCUS_CLASS} [&::-webkit-details-marker]:hidden`}
                >
                  <span className="group-open/why:hidden">{m.why}</span>
                  <span className="hidden group-open/why:inline">{m.hideWhy}</span>
                </summary>
                <p lang="en" className="mb-1 whitespace-pre-line break-words rounded-xl bg-muted px-3 py-2 text-sm text-foreground">
                  {f.explanation}
                </p>
              </details>
              <div className="hidden min-w-0 rounded-xl bg-muted px-3 py-2 text-sm text-foreground lg:block" data-notebook="why-open">
                <span className="font-semibold">{m.why}</span>{" "}
                <span lang="en" className="whitespace-pre-line break-words">
                  {f.explanation}
                </span>
              </div>
            </>
          )}
        </div>
        <EntryActions
          lead={<Source row={f} view={view} />}
          strings={formStrings(lang)}
          kind="entry"
          id={f.id}
          label={f.correction}
          confirm={noteFormCopy[lang].confirm.fix(f.quote, f.correction)}
        />
      </div>
    </Row>
  ));
}

const NOT_IN_QUIZ_CLASS =
  "inline-flex w-fit items-center rounded-full border-2 border-dashed border-ink/40 px-2.5 py-0.5 text-xs font-semibold text-muted-foreground";

/**
 * One word (the VIS-009 canvas's row): the phrase and its translation on the left, from `sm` a
 * column of its own; the sentence it came from, the note, the source and the actions on the right.
 * VOC-004 (0350): ▶ beside the phrase once it has a clip, "No sound yet" while it could have one,
 * neither for a long own note or a Russian phrase (soundState).
 */
function WordRow({ lang, view, word }: Props & { word: VocabWord }) {
  const m = notebookCopy[lang];
  const state = translationState(word);
  const sound = soundState(word);
  return (
    <Row id={word.id}>
      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:gap-6">
        <div className="flex min-w-0 items-start gap-2.5 sm:w-64 sm:flex-none">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p lang="en" className={`break-words text-base font-bold leading-snug ${word.fitsRule ? "text-brand-text" : "text-foreground"}`}>
              {word.phrase}
            </p>
            {state === "ready" && <p className="break-words text-base text-foreground">{word.translation}</p>}
            {state === "pending" && <p className="text-sm text-muted-foreground">{m.trPending}</p>}
            {state === "none" && <p className="text-sm text-muted-foreground">{m.trNone}</p>}
            {state === "outside" && <span className={`${NOT_IN_QUIZ_CLASS} mt-1`}>{m.notInQuiz}</span>}
          </div>
          {sound === "play" && <VocabPlayButton audioKey={word.audioKey} label={`${m.play}: ${word.phrase}`} />}
          {sound === "none" && (
            <span className="w-16 flex-none text-right text-xs leading-tight text-muted-foreground" data-notebook="no-sound">
              {m.noSound}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(state === "pending" || state === "none") && <TypeTranslation strings={wordCopy[lang]} word={word} />}
          {word.context && (
            <p lang="en" className="break-words text-sm italic leading-relaxed text-foreground">
              {word.context}
            </p>
          )}
          {word.note && (
            <p className="whitespace-pre-line break-words rounded-lg bg-muted px-2.5 py-1.5 text-sm text-foreground">
              <span className="font-semibold">{m.note}</span> {word.note}
            </p>
          )}
          <WordActions strings={wordCopy[lang]} word={word} lead={<Source row={word} view={view} />} />
        </div>
      </div>
    </Row>
  );
}

/** Older and newer pages, as links (the filters' rule: no client JS). Keyset paged, so no page numbers. */
function Pager({ lang, view }: Props) {
  const m = notebookCopy[lang];
  if (!view.laterPage && view.next === null) return null;
  return (
    <nav aria-label={m.pagerLabel} className="flex flex-wrap items-center justify-between gap-2" data-notebook="pager">
      {view.laterPage ? (
        <Link href={notebookHref("vocabulary", view.courseId)} scroll={false} prefetch={false} className={PAPER_LINK_CLASS}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          {m.newestWords}
        </Link>
      ) : (
        <span />
      )}
      {view.next && (
        <Link href={notebookHref("vocabulary", view.courseId, cursorParam(view.next))} scroll={false} prefetch={false} className={PAPER_LINK_CLASS}>
          {m.olderWords}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}

/** Vocabulary with no word at all: the canvas's invitation (no Quiz link until VOC-007). */
function EmptyVocabulary({ lang }: { lang: SurfaceLang }) {
  const m = notebookCopy[lang];
  return (
    <section className={`${PAPER_EMPTY_BOX_CLASS} flex flex-col items-start gap-3 px-5 py-6`} data-notebook="empty-vocabulary">
      <Bookmark className="size-8 text-brand-text" aria-hidden="true" />
      <h2 className="text-lg font-bold text-foreground">{m.vocabEmptyTitle}</h2>
      <p className="max-w-xl text-sm text-foreground sm:text-base">{m.vocabEmptyBody}</p>
      <Link href="/courses" className={OFFSET_CTA_CLASS}>
        {m.chooseCourse}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

export function ListSection({ lang, view }: Props) {
  const m = notebookCopy[lang];
  const vocabulary = view.tab === "vocabulary";
  return (
    <section className="flex flex-col gap-4" aria-label={m.tabs[view.tab]}>
      <CourseChips lang={lang} view={view} />
      <Tabs lang={lang} view={view} />
      {view.empty === null ? (
        <>
          {vocabulary && view.words.length === 0 ? (
            // A stale cursor (words deleted since the link was made) past the last word.
            <p className={`${PAPER_EMPTY_BOX_CLASS} p-6 text-center text-sm text-muted-foreground`} data-notebook="no-older">
              {m.noOlder}
            </p>
          ) : (
            <ul className={`${PAPER_PANEL_CLASS} divide-y divide-border`} data-notebook="list">
              {vocabulary ? view.words.map((w) => <WordRow key={w.id} lang={lang} view={view} word={w} />) : <FixRows lang={lang} view={view} />}
            </ul>
          )}
          {vocabulary && <Pager lang={lang} view={view} />}
        </>
      ) : vocabulary && view.empty === "tab" ? (
        <EmptyVocabulary lang={lang} />
      ) : (
        <p className={`${PAPER_EMPTY_BOX_CLASS} p-6 text-center text-sm text-muted-foreground`} data-notebook={`empty-${view.empty}`}>
          {view.empty === "course" ? m.emptyCourse : m.emptyTab[view.tab]}
        </p>
      )}
    </section>
  );
}

/** What the audio's state reads as. The kept-until date is the UTC date of the purge moment. */
function AudioState({ lang, row, now }: { lang: SurfaceLang; row: RecordingRow; now: Date }) {
  const m = notebookCopy[lang];
  if (row.audio.state === "deleted") return row.hasNotes ? m.audioDeletedNotesKept : m.audioDeleted;
  const { until } = row.audio;
  if (until === null) return null;
  // The purge is a daily cron, so a take can be past its date and still here.
  if (Date.parse(until) <= now.getTime()) return m.deletedSoon;
  const date = new Date(until).toLocaleDateString(localeFor(lang), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <>
      {m.keptUntil} <time dateTime={until}>{date}</time>
    </>
  );
}

export function RecordingsSection({ lang, view, now }: Props & { now: Date }) {
  const m = notebookCopy[lang];
  if (view.recordings.length === 0) return null;
  return (
    <details className={`${PAPER_PANEL_CLASS} group`} data-notebook="recordings">
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-foreground sm:text-base ${FOCUS_CLASS} [&::-webkit-details-marker]:hidden`}
      >
        <Mic className="size-4 flex-none text-brand-text" aria-hidden="true" />
        {m.recordingsTitle}
        <span className="text-xs font-medium tabular-nums text-muted-foreground">{view.recordings.length}</span>
        <ChevronDown className="ml-auto size-4 flex-none transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <ul className="divide-y divide-border border-t border-border">
        {view.recordings.map((row) => {
          const { courseTitle, lessonTitle } = rowSource(row.take, view.sources);
          const href = row.audio.state === "kept" ? openLessonHref(row.take, view.sources) : null;
          return (
            <li key={row.take.id} className="flex flex-col gap-1.5 p-4" data-recording={row.take.id}>
              <p className="break-words text-sm font-semibold text-foreground">
                {[courseTitle, lessonTitle].filter(Boolean).join(" · ") || m.recording}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {row.kind && <span className={SMALL_PILL_CLASS}>{kindLabel(row.kind, lang)}</span>}
                <LocalDateTime iso={row.take.submittedAt} locale={localeFor(lang)} />
              </div>
              <p className="text-xs text-muted-foreground">
                <AudioState lang={lang} row={row} now={now} />
              </p>
              {row.audio.state === "kept" && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {href && (
                    <Link href={href} prefetch={false} className={`${PAPER_LINK_INLINE_CLASS} inline-flex min-h-11 w-fit items-center rounded-lg text-sm`}>
                      {m.listen}
                    </Link>
                  )}
                  <DownloadRecording lang={lang} takeId={row.take.id} contentType={row.take.contentType} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * PROG-019 (0243): the owner's take as a file, through the route that checks the owner before it
 * signs. A plain link, no client JS. The container is stated beside it, never a device claim (0097
 * left phones, Safari and in-app browsers untested).
 */
function DownloadRecording({ lang, takeId, contentType }: { lang: SurfaceLang; takeId: string; contentType: string | null }) {
  const m = notebookCopy[lang];
  const format = recordingFormat(contentType);
  const formatText = format ? m.fileFormat.replace("{format}", format.toUpperCase()) : m.unknownFormat;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <a
        href={`/api/voice/submissions/${takeId}/download`}
        className={`${PAPER_LINK_INLINE_CLASS} inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg text-sm`}
        data-download="recording"
      >
        <Download className="size-4 flex-none" aria-hidden="true" />
        {m.download}
      </a>
      <span className="text-xs text-muted-foreground" data-download-format>
        {formatText}
      </span>
    </span>
  );
}

/** Nothing in the notebook at all (0235 input 8): an invitation and one button. */
export function EmptyNotebook({ lang }: { lang: SurfaceLang }) {
  const m = notebookCopy[lang];
  return (
    <section className={`${PAPER_EMPTY_BOX_CLASS} flex flex-col items-center gap-4 p-6 text-center sm:p-10`} data-notebook="empty-notebook">
      <h2 className="text-lg font-semibold text-foreground">{m.emptyTitle}</h2>
      <p className="max-w-md text-sm text-muted-foreground sm:text-base">{m.emptyBody}</p>
      <Link href="/courses" className={OFFSET_CTA_CLASS}>
        {m.chooseCourse}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}

/**
 * PROG-016 — "Add a phrase": a native `<details>`, closed on every load. VOC-006: it saves to
 * Vocabulary (`vocab_add` with no lesson), through the lesson dialog's WordForm.
 */
export function AddNote({ lang }: { lang: SurfaceLang }) {
  const w = wordCopy[lang];
  return (
    <details className={`${PAPER_PANEL_CLASS} group`} data-notebook="add">
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-foreground sm:text-base ${FOCUS_CLASS} [&::-webkit-details-marker]:hidden`}
      >
        <Plus className="size-4 flex-none text-brand-text" aria-hidden="true" />
        {w.addTitle}
        <ChevronDown className="ml-auto size-4 flex-none transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3 border-t border-border p-4">
        <p className="text-sm text-muted-foreground">{w.addLead}</p>
        <AddWord
          strings={{
            phraseLabel: w.phraseLabel,
            phraseHint: w.addPhraseHint,
            noteLabel: w.noteLabel,
            noteHint: w.addNoteHint,
            save: w.save,
            saving: w.saving,
            errors: w.errors,
          }}
          added={w.added}
          already={w.already}
        />
      </div>
    </details>
  );
}
