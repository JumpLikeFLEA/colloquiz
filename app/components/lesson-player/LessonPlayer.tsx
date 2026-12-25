"use client";

import { Fragment, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Check, RotateCcw } from "lucide-react";
import type { LessonBlock, LessonDocument, LessonPracticeBlock } from "@/lib/lessons";
import { parseLessonDocument } from "@/lib/lessons";
import type { ItemScoreResult } from "@/lib/items";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { fillTemplate } from "@/lib/alliengll/fillTemplate";
import { recordAnonOpen } from "@/lib/lessonPlayer/anonOpens";
import { readListenedBlockIds } from "@/lib/lessonPlayer/listenedAtLoad";
import { createAttemptStore, uploadPendingAttempts, type AttemptStore, type StoredAttempt } from "@/lib/lessonPlayer/attemptStore";
import { earlierAnswers, withEarlierAnswers, type EarlierAnswers } from "@/lib/lessonPlayer/answeredBefore";
import { attemptsSince, latestAnswers, type RecordedAttempt, type RestoredAnswer } from "@/lib/lessonPlayer/restore";
import { markRetake, retakeSince } from "@/lib/lessonPlayer/retakeMarker";
import {
  scoreSession,
  sessionProgress,
  type LessonSessionResults,
} from "@/lib/lessonPlayer/session";
import { fireFunnelEvent } from "@/lib/funnelSource";
import { bestPercentForVersion, higherPercent } from "@/lib/lessonPlayer/previousBest";
import type { NextLessonLink } from "@/lib/publicLesson";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import type { VoiceTasksContext } from "@/lib/voice/taskContext";
import type { WritingTasksContext } from "@/lib/writing/state";
import type { WritingCheckContext } from "@/lib/writing/analysis/view";
import { withoutHiddenExamples } from "@/lib/writing/hiddenExample";
import {
  HEADING_WIDTH_CLASS,
  LESSON_COLUMN_CLASS,
  PRACTICE_CARD_CLASS,
  READING_WIDTH_CLASS,
} from "./columnLayout";
import { dropTitleHeading } from "@/lib/lessonPlayer/titleHeading";
import { exerciseAnchorId } from "@/lib/lessonPlayer/anchors";
import { reviewEntriesForSession } from "@/lib/lessonPlayer/reviewEntries";
import { LessonCompletion } from "./LessonCompletion";
import { LessonPlayerError } from "./LessonPlayerError";
import { PracticeBlockPlaceholder } from "./PracticeBlockPlaceholder";
import { TheoryBlockRenderer } from "./TheoryBlockRenderer";
import { groupImageRuns } from "@/lib/lessonPlayer/imageRuns";
import { groupChapters } from "@/lib/lessons/chapterGroups";
import { chapterOutline, type ChapterOutline } from "@/lib/lessonPlayer/contents";
import { clipProgress, withChapterClips } from "@/lib/lessonPlayer/steps";
import { ChapterSection } from "./ChapterSection";
import { ImageCarouselView } from "./blocks/ImageCarousel";
import { AudioBlockView } from "./blocks/AudioBlock";
import { CarouselStepButton } from "./blocks/CarouselStepButton";
import { useLessonCopy } from "./LessonCopyContext";

// VOICE-005 (docs/decisions/0111) — the voice block, its recorder and its
// strings are one chunk, loaded only when a lesson has a voice task. A
// lesson without one downloads none of it. The skeleton reserves the card's
// height for the moment the chunk is in flight, like the practice renderers'
// (0058 Decision 3).
const VoiceTaskBlockView = dynamic(() => import("./blocks/VoiceTaskBlock").then((m) => m.VoiceTaskBlockView), {
  loading: () => <div className={`${PRACTICE_CARD_CLASS} h-40 animate-pulse`} />,
});

// WRITE-001 (docs/decisions/0225): the writing card is its own chunk, loaded
// only by a lesson that has a writing task.
const WritingTaskBlockView = dynamic(() => import("./blocks/WritingTaskBlock").then((m) => m.WritingTaskBlockView), {
  loading: () => <div className={`${PRACTICE_CARD_CLASS} h-48 animate-pulse`} />,
});

/** Every block sits at reading width, tables included (docs/decisions/0258:
 * one column edge for the whole lesson; a wide table scrolls inside its own
 * frame). `heading` gets its own wrapper class (centred, not just
 * reading-width) — see `HEADING_WIDTH_CLASS`'s doc comment for why this lives
 * here rather than inside `HeadingBlockView`. */
function widthClassFor(block: LessonBlock): string {
  if (block.kind === "theory" && block.type === "heading") {
    return HEADING_WIDTH_CLASS;
  }
  return READING_WIDTH_CLASS;
}

export interface PracticeRendererProps {
  block: LessonPracticeBlock;
  /** Seeds `lib/items/shuffle.ts`'s per-attempt-and-item presentation order
   * (PLAY-002 acceptance). Passed straight through from `LessonPlayerProps.
   * attemptId` — see that field's doc comment for why `LessonPlayer` does not
   * generate this itself. */
  attemptId: string;
  /** Called by a real per-type renderer (PLAY-002..004) once the learner
   * submits a response. Always updates local session state; records the
   * attempt to the local store (ANON-013) and, for a signed-in learner,
   * makes a best-effort upload of it (ANON-005; see
   * `LessonPlayer`'s own doc comment) — nothing here awaits or surfaces that
   * network call. */
  onScore: (result: ItemScoreResult, response: unknown) => void;
  /** PLAY-025 (docs/decisions/0298) — the learner's latest answer on this
   * version, restored: the renderer starts checked, with this state and
   * result. Absent for an exercise with nothing to restore. */
  restored?: RestoredAnswer;
}

/** What `LessonPlayerProps.renderProgress` is handed (docs/decisions/0079
 * D5). PLAY-027 (docs/decisions/0310 Decision 6): `answered`/`total` count
 * steps, the exercises answered plus the clips listened, out of both.
 * `complete` means every step is done (0310 Decision 4); a lesson with
 * neither is never `complete` here, as before.
 * `lessonScore.status === "scored"` can't say that: it turns true on the
 * FIRST answer (0058 Decision 1). `percent` is the running lesson score, or
 * null before any answer. */
export type LessonProgress = {
  answered: number;
  total: number;
  complete: boolean;
  percent: number | null;
  /** One row per chapter (level-1 heading), for the lesson sidebar (docs/decisions/0265). Empty
   * for a lesson without chapters. */
  chapters: ChapterOutline[];
};

export interface LessonPlayerProps {
  /** PLAY-014 — the lesson's title, so a first level-1 heading that repeats
   * it (the band already shows it) is not rendered twice. Optional: the demo
   * has no lesson. */
  lessonTitle?: string;
  /** Raw, unparsed lesson document JSON — parsed here, on read, per
   * CNT-003/0018 Decision 2 ("the database is canonical", nothing reads a
   * pre-validated shape from elsewhere). */
  document: unknown;
  /** Seeds `lib/items/shuffle.ts` presentation order (docs/decisions/0029
   * Decision 1). MUST be unpredictable and distinct per learner/attempt —
   * `LessonPlayer` does not generate one itself (a prior version used
   * `useId()`, which is tree-position-derived, not random: every fresh
   * server-rendered load produced the SAME id for every visitor, making the
   * "shuffle" fixed per lesson rather than per attempt). The caller supplies
   * a fresh `crypto.randomUUID()` per page load — a shuffle seed only, never
   * the per-block `attempt_id` ANON-005's recording path generates
   * separately for `lesson_attempts`' own idempotency key. */
  attemptId: string;
  /** Renders one practice block and reports its score back. Defaults to a
   * placeholder — no item type has an interactive renderer until
   * PLAY-002..004 land. */
  practiceRenderer?: (props: PracticeRendererProps) => ReactNode;
  /** PLAY-007 — the completion screen's "next lesson" link needs the current
   * course's slug to build the destination path; both default to values that
   * render no completion footer content beyond the score/review, matching
   * pre-PLAY-007 behaviour for callers (tests, the demo page) that don't pass
   * them. */
  courseSlug?: string;
  nextLesson?: NextLessonLink | null;
  /** PROG-008 (docs/decisions/0209) — the course, so the completion card can
   * say "Course complete" and pick the next unfinished lesson. Only the public
   * lesson page passes it; the preview, the demo and tests keep the plain
   * "next lesson in course order" card. */
  course?: LessonCourseContext;
  /** ANON-005 — the currently played lesson_versions.id, what a recorded
   * attempt is keyed against server-side. Defaults to "" (no recording),
   * matching pre-ANON-005 behaviour for callers (tests, the demo page, the
   * author preview) that don't pass it — none of those are a real learner
   * attempt worth persisting. */
  lessonVersionId?: string;
  /** ANON-005 — whether the caller already resolved an authenticated session
   * server-side (`lib/publicLesson.ts`'s `authUserFrom`). Defaults to false.
   * Uploading never happens unless this is true AND `lessonVersionId` is set.
   * Recording to the local store needs only `lessonVersionId` (ANON-013), so
   * an anonymous learner's attempts are there to migrate at signup. */
  isSignedIn?: boolean;
  /** ANON-004 — this lesson's own path (`/courses/<courseSlug>/<lessonSlug>`),
   * threaded straight to the completion screen's registration offer so a
   * same-browser email confirmation or OAuth round trip returns here.
   * Defaults to "" (offer still renders, just returns to "/" on confirm). */
  lessonPath?: string;
  /** docs/decisions/0079 D5 — rendered immediately BEFORE the player's own
   * column, as a sibling of it, with the live answered/total counts. The
   * public lesson page passes its sticky progress strip here. The admin
   * preview, the demo and tests pass nothing and render nothing. */
  renderProgress?: (progress: LessonProgress) => ReactNode;
  /** docs/decisions/0265 — the lesson sidebar's rail, drawn left of the reading column from `xl` up
   * (a column laid out beside the reading column, `sticky` under the strip). Returns null when there is
   * nothing to show, and then nothing is laid out. Only the public lesson page passes it. */
  renderAside?: (progress: LessonProgress) => ReactNode;
  /** docs/decisions/0088 — the signed-in learner's best score on this
   * lesson as the server knows it (`get_course_attempt_summary`), or null.
   * Combined with the best from attempts still in the local store, which
   * the server can't see yet right after a sign-in from the lesson's end.
   * Defaults to null; the admin preview and the demo pass nothing. */
  previousBestPercent?: number | null;
  /** PLAY-019 (docs/decisions/0210) — the signed-in learner's attempts on
   * this version from the server. Joined with the local attempt store, they
   * are the exercises answered on an earlier visit, which the strip and the
   * completion card count. Defaults to none. */
  earlierAttempts?: readonly RecordedAttempt[];
  /** PLAY-027 (docs/decisions/0310) — the block ids of this version's clips the
   * signed-in learner has listened to, from the server (`lesson_listens`).
   * Joined with this browser's `alliengll.listens.v1`. Defaults to none. */
  earlierListens?: readonly string[];
  /** VOICE-005 — what the voice blocks may do (docs/decisions/0111). The
   * lesson page passes it when the lesson has a voice task; the admin
   * preview, the demo and tests pass nothing and get the placeholder. */
  voiceTasks?: VoiceTasksContext;
  /** WRITE-002 (docs/decisions/0225) — what the page read for the ticked writing tasks (signed in). */
  writingTasks?: WritingTasksContext;
  /** WRITE-010 (docs/decisions/0313) — the AI check on writing tasks. Present only while
   * WRITING_ANALYSIS_MODE is on and the lesson has a writing task; then the writing cards offer the
   * check and the `self_check` example directly after a writing task is not drawn (Decision 4). */
  writingCheck?: WritingCheckContext;
  /** docs/decisions/0276 — the author's preview on the learner's surface: no funnel events, and the
   * completion card's registration offer is drawn but inert. Absent everywhere else. */
  preview?: boolean;
}

const NEVER_CHANGES = () => () => {};
const NO_ATTEMPTS: readonly StoredAttempt[] = [];
const NO_RECORDED: readonly RecordedAttempt[] = [];
const NO_IDS: readonly string[] = [];
let localAttemptsCache: { attemptId: string; value: readonly StoredAttempt[] } | null = null;

/**
 * The local attempt store as it was when this page loaded, read ONCE per page
 * load (keyed on `attemptId`, which page.tsx makes fresh per request). Once is
 * the point: the mount-time upload below empties the store a moment later,
 * and neither the 0088 note nor the answered-before set (0210) may vanish
 * when it does. The upload is awaited behind a dynamic import and a network
 * call, so this first read, made while rendering, comes before it. A stable
 * value per key is also what `useSyncExternalStore`'s getSnapshot requires.
 */
function localAttemptsAtLoad(attemptId: string): readonly StoredAttempt[] {
  if (localAttemptsCache?.attemptId !== attemptId) {
    localAttemptsCache = { attemptId, value: createAttemptStore().getAll() };
  }
  return localAttemptsCache.value;
}

/** PLAY-025 (docs/decisions/0298) — the last "Retake lesson" of this version
 * in this browser, read once per page load like the attempts above. */
let retakeCache: { attemptId: string; value: string | null } | null = null;
function retakeAtLoad(attemptId: string, lessonVersionId: string): string | null {
  if (retakeCache?.attemptId !== attemptId) retakeCache = { attemptId, value: retakeSince(lessonVersionId) };
  return retakeCache.value;
}
const NO_RETAKE = () => null;

/** PLAY-027 (docs/decisions/0310) — this version's clips listened in this
 * browser, read once per page load like the attempts above: the signed-in
 * mount-time upload empties the store a moment later. Through the small
 * reader, not anonListens.ts, which stays out of the first load (0312). */
let listensCache: { attemptId: string; value: readonly string[] } | null = null;
function listensAtLoad(attemptId: string, lessonVersionId: string): readonly string[] {
  if (listensCache?.attemptId !== attemptId) {
    listensCache = { attemptId, value: readListenedBlockIds(lessonVersionId) };
  }
  return listensCache.value;
}

/**
 * PLAY-001 — the lesson player shell. Renders a parsed `LessonDocument`
 * block by block in authored order (docs/handoff.md: "structure inside a
 * lesson is short theory block, then a couple of exercises, repeated").
 * Holds per-item scores in local component state and rolls them into a
 * lesson-level result via `aggregateLessonScore` (0016, wrapped by
 * lib/lessonPlayer/session.ts). ANON-005 (below) adds persistence for a
 * signed-in learner; local state stays the source of truth for what's
 * rendered on this page load either way.
 *
 * PLAY-008 — per-sub-part explanations ("Why?", resolved via
 * `resolveExplanations`/0017) are rendered by each per-type renderer
 * directly beneath the wrong sub-part, not here. This shell no longer reads
 * `explanationsForSession` at all; that function (lib/lessonPlayer/
 * session.ts, still tested in session.test.ts) is what PLAY-007's
 * end-of-lesson explanation review will call instead, over the full
 * lesson's `results`.
 *
 * ANON-005 — a signed-in learner's score is also handed to
 * `lib/lessonPlayer/attemptStore.ts`'s already-built, already-tested store +
 * upload path (ANON-002/003): recorded locally, then immediately uploaded
 * through `record_lesson_attempts`. Reusing that path (rather than calling
 * the RPC straight from here) gets idempotent retry for free — a failed
 * upload simply leaves the attempt sitting in local storage, and the next
 * scored block's upload call retries the whole pending batch, not just the
 * new item (0063 Decision 4's "per-call failure handling", not a permanent
 * give-up flag). The Supabase browser client (`@supabase/ssr`) is imported
 * dynamically, only inside that upload call, so an anonymous visitor who
 * never triggers it never downloads it — the code path exists in this
 * bundle, but the chunk behind it doesn't ship unless `isSignedIn` is true
 * (docs/handoff.md's performance boundary: "no `@supabase/ssr` client JS on
 * the critical path" for an anonymous learner).
 *
 * ANON-004 — the same upload path also runs once on mount, not only from
 * `handleScore`, so a learner who finished a lesson anonymously and only
 * *then* gets a session (OAuth completing in this same browser, or a
 * same-browser email-confirmation click) has their already-scored local
 * attempts flushed too — see docs/decisions/0068 Decision 6. Idempotent on
 * `attemptId` either way, so this can never double-count against a
 * `handleScore`-triggered upload.
 *
 * ANON-013 — that flush, and RegistrationOffer's cross-browser
 * `pending_claims` stash, only have something to migrate because an
 * anonymous learner's scored blocks are recorded to the local store too
 * (`handleScore`). Until ANON-013 they were not, and both paths uploaded
 * nothing (docs/decisions/0082).
 */
export function LessonPlayer({
  document: documentProp,
  attemptId: attemptIdProp,
  practiceRenderer,
  courseSlug = "",
  nextLesson = null,
  course: courseProp,
  lessonVersionId = "",
  isSignedIn = false,
  lessonPath = "",
  renderProgress,
  renderAside,
  previousBestPercent: previousBestPercentProp = null,
  earlierAttempts: earlierAttemptsProp = NO_RECORDED,
  earlierListens: earlierListensProp = NO_IDS,
  voiceTasks,
  writingTasks,
  writingCheck,
  lessonTitle,
  preview = false,
}: LessonPlayerProps) {
  // docs/decisions/0364 (Behaviour 6): the EN/RU switch's Server Action re-renders the page in
  // place, and page.tsx makes a fresh `attemptId` and re-reads the learner's history on every
  // render. Taken as they come, a switch would fire a second lesson_start and lesson open (the
  // effect below is keyed on `attemptId`), reshuffle the options it seeds, read the local store
  // again, show "Your best" for answers given on this very page and remount every answered card
  // (keyed by its restored answer), losing what was typed and not checked. So the player keeps
  // the first of each for the life of its mount; a different lesson version (or lesson page)
  // takes the new ones. Next also remounts a page on a new lesson's URL; this does not rely on it.
  const live = {
    key: lessonVersionId || lessonPath,
    document: documentProp,
    attemptId: attemptIdProp,
    course: courseProp,
    previousBestPercent: previousBestPercentProp,
    earlierAttempts: earlierAttemptsProp,
    earlierListens: earlierListensProp,
  };
  const [pinned, setPinned] = useState(live);
  const first = pinned.key === live.key ? pinned : live;
  if (first !== pinned) setPinned(live);
  const { document, attemptId, course, previousBestPercent, earlierAttempts, earlierListens } = first;

  const parsed = useMemo(() => parseLessonDocument(document), [document]);

  // docs/decisions/0088 and 0210. useSyncExternalStore, not a useState
  // initializer: the server has no localStorage, so its snapshot is empty and
  // hydration matches the server HTML; the client then re-renders with the
  // local attempts. The 0088 note is for signed-in learners only (the
  // reported case); the answered-before set is for everyone.
  const localAttempts = useSyncExternalStore(
    NEVER_CHANGES,
    () => (lessonVersionId ? localAttemptsAtLoad(attemptId) : NO_ATTEMPTS),
    () => NO_ATTEMPTS,
  );
  // PLAY-025 (docs/decisions/0298) widens 0088 Decision 2: the note is for
  // anonymous learners too, since it is where a returning learner retakes.
  const previousBest =
    lessonVersionId !== ""
      ? higherPercent(isSignedIn ? previousBestPercent : null, bestPercentForVersion(localAttempts, lessonVersionId))
      : null;

  // PLAY-025: a retake pressed on this page, else the one this browser
  // remembers. Only attempts since then are counted (0210) and restored.
  const [retakeAt, setRetakeAt] = useState<string | null>(null);
  const storedRetake = useSyncExternalStore(
    NEVER_CHANGES,
    () => (lessonVersionId ? retakeAtLoad(attemptId, lessonVersionId) : null),
    NO_RETAKE,
  );
  const since = retakeAt ?? storedRetake;
  const [generation, setGeneration] = useState(0);

  const attempts = useMemo<RecordedAttempt[]>(
    () =>
      attemptsSince(
        [
          ...earlierAttempts,
          ...localAttempts.map((a) => ({ ...a, id: a.attemptId, at: a.recordedAt })),
        ],
        since,
      ),
    [earlierAttempts, localAttempts, since],
  );
  const earlier = useMemo(
    () => (parsed.ok ? earlierAnswers(parsed.document, lessonVersionId, attempts) : {}),
    [parsed, lessonVersionId, attempts],
  );
  const restored = useMemo(
    () => (parsed.ok ? latestAnswers(parsed.document, lessonVersionId, attempts) : {}),
    [parsed, lessonVersionId, attempts],
  );
  const [results, setResults] = useState<LessonSessionResults>({});
  const [attemptStore] = useState<AttemptStore>(() => createAttemptStore());

  // PLAY-027 (docs/decisions/0310): the clips listened, from the server, this
  // browser's store (after hydration, as for the attempts) and this visit. A
  // retake keeps them: a listen is not an answer.
  const storedListens = useSyncExternalStore(
    NEVER_CHANGES,
    () => (lessonVersionId ? listensAtLoad(attemptId, lessonVersionId) : NO_IDS),
    () => NO_IDS,
  );
  const [heardNow, setHeardNow] = useState<readonly string[]>(NO_IDS);
  const heard = new Set([...earlierListens, ...storedListens, ...heardNow]);

  useEffect(() => {
    if (!isSignedIn || !lessonVersionId) return;
    // PROG-026 (0310): clips heard before sign-in, the same mount-time flush,
    // after the attempts (see uploadSignedInListens for why not alongside).
    void recordSignedInAttempt(attemptStore).then(uploadSignedInListens);
  }, [isSignedIn, lessonVersionId, attemptStore]);

  // OPS-008 — lesson_start fires the moment the player opens (the attempt
  // is created), for EVERY learner including a fully anonymous one. Its own
  // effect, deliberately NOT folded into the recording effect above: that
  // one returns early when `!isSignedIn`, which would silently drop every
  // anonymous lesson_start — most of this surface's traffic.
  //
  // PROG-001 — the same moment records a signed-in learner's lesson open
  // (docs/decisions/0101). On mount, not in the page's server render, so a
  // prefetched-but-unopened lesson records nothing. Anonymous: no request and
  // no extra chunk, only a local note (PROG-003, docs/decisions/0179) so a
  // theory-only lesson can count as read on the course page.
  useEffect(() => {
    if (!preview) fireFunnelEvent("lesson_start", lessonPath);
    if (lessonVersionId) {
      if (isSignedIn) void recordSignedInOpen(lessonVersionId);
      else recordAnonOpen(lessonVersionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  if (!parsed.ok) {
    return <LessonPlayerError errors={parsed.errors} />;
  }

  function handleScore(blockId: string, result: ItemScoreResult, response: unknown) {
    setResults((prev) => ({ ...prev, [blockId]: result }));

    // ANON-013 — every learner's attempt goes to the local store, signed in
    // or not: it is what the mount-time flush (0068 Decision 6) and
    // RegistrationOffer's pending_claims stash both migrate from. Only the
    // upload, and with it the @supabase/ssr chunk, is signed-in only.
    if (!lessonVersionId) return;
    attemptStore.record({
      attemptId: crypto.randomUUID(),
      lessonVersionId,
      blockId,
      earned: result.earned,
      possible: result.possible,
      response,
    });
    if (!isSignedIn) return;
    void recordSignedInAttempt(attemptStore);
  }

  // PLAY-027 (docs/decisions/0310, 0312): a clip counted as listened. The
  // audio block stores it (`saveListen`, in the chunk its first play loaded)
  // when given `saveListen`: the local store for everyone, then the pending
  // upload for a signed-in learner. The author's preview gets none, so a
  // heard clip ticks here and nothing is recorded (owner, PLAY-027; the
  // lesson_complete event's guard).
  function handleListened(blockId: string) {
    setHeardNow((prev) => (prev.includes(blockId) ? prev : [...prev, blockId]));
  }
  const saveListen = preview || !lessonVersionId ? undefined : { versionId: lessonVersionId, signedIn: isSignedIn };

  // PLAY-025 (docs/decisions/0298): clears the page for a new attempt.
  // Nothing stored is deleted, so every best score stays where it is; voice
  // and writing tasks keep their state (only exercise cards are re-keyed).
  function handleRetake() {
    const at = new Date().toISOString();
    markRetake(lessonVersionId, at);
    setRetakeAt(at);
    setResults({});
    setGeneration((g) => g + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
    globalThis.document?.getElementById("lesson-title")?.focus({ preventScroll: true });
  }

  return (
    <LessonPlayerBody
      // WRITE-010 (docs/decisions/0313 Decision 4): the example goes only while the check is on.
      document={writingCheck ? withoutHiddenExamples(dropTitleHeading(parsed.document, lessonTitle)) : dropTitleHeading(parsed.document, lessonTitle)}
      results={results}
      restored={restored}
      generation={generation}
      onRetake={handleRetake}
      earlier={earlier}
      heard={heard}
      onListened={handleListened}
      saveListen={saveListen}
      attemptId={attemptId}
      onScore={handleScore}
      practiceRenderer={practiceRenderer}
      courseSlug={courseSlug}
      nextLesson={nextLesson}
      course={course}
      lessonPath={lessonPath}
      isSignedIn={isSignedIn}
      renderProgress={renderProgress}
      renderAside={renderAside}
      previousBest={previousBest}
      voiceTasks={voiceTasks}
      writingTasks={writingTasks}
      writingCheck={writingCheck}
      preview={preview}
    />
  );
}

/** Dynamically imports the browser Supabase client so its `@supabase/ssr`
 * bundle only ships to a learner who actually reaches this call (see
 * `LessonPlayer`'s own doc comment). A failed upload is swallowed, not
 * surfaced to the learner — nothing here blocks or interrupts play, and the
 * attempt stays in `store` for the next scored block to retry. */
async function recordSignedInAttempt(store: AttemptStore): Promise<void> {
  try {
    const { createClient } = await import("@/lib/supabase/client");
    await uploadPendingAttempts(store, createClient());
  } catch (err) {
    console.error("failed to record lesson attempt", err);
  }
}

/** PROG-026 (docs/decisions/0310) — listens stored in this browser before
 * sign-in (lib/lessonPlayer/anonListens.ts) go to `record_lesson_listen`. Same
 * dynamic-import posture as `recordSignedInAttempt`: the module loads only
 * for a signed-in learner. Failures are logged; the store keeps what was not
 * sent, for the next mount. Run after `recordSignedInAttempt`, not alongside:
 * started together, vitest's mock of the client module did not apply to one
 * of the calls (docs/decisions/0311, "Observation"; the 0101 one again). */
async function uploadSignedInListens(): Promise<void> {
  try {
    const { uploadPendingListens } = await import("@/lib/lessonPlayer/lessonListen");
    const { createClient } = await import("@/lib/supabase/client");
    await uploadPendingListens(createClient());
  } catch (err) {
    console.error("failed to upload lesson listens", err);
  }
}

/** PROG-001 — same dynamic-import posture as `recordSignedInAttempt`: both
 * modules load only for a signed-in learner. Failures are logged, never
 * surfaced. Import order matters to vitest's client mock only
 * (docs/decisions/0101, "Observation"). */
async function recordSignedInOpen(lessonVersionId: string): Promise<void> {
  try {
    const { recordLessonOpen } = await import("@/lib/lessonPlayer/lessonOpen");
    const { createClient } = await import("@/lib/supabase/client");
    await recordLessonOpen(createClient(), lessonVersionId);
  } catch (err) {
    console.error("failed to record lesson open", err);
  }
}

function LessonPlayerBody({
  document,
  results,
  restored,
  generation,
  onRetake,
  earlier,
  heard,
  onListened,
  saveListen,
  attemptId,
  onScore,
  practiceRenderer,
  courseSlug,
  nextLesson,
  course,
  lessonPath,
  isSignedIn,
  renderProgress,
  renderAside,
  previousBest,
  voiceTasks,
  writingTasks,
  writingCheck,
  preview,
}: {
  document: LessonDocument;
  results: LessonSessionResults;
  restored: Readonly<Record<string, RestoredAnswer>>;
  generation: number;
  onRetake: () => void;
  earlier: EarlierAnswers;
  heard: ReadonlySet<string>;
  onListened: (blockId: string) => void;
  saveListen?: { versionId: string; signedIn: boolean };
  attemptId: string;
  onScore: (itemId: string, result: ItemScoreResult, response: unknown) => void;
  practiceRenderer?: (props: PracticeRendererProps) => ReactNode;
  courseSlug: string;
  nextLesson: NextLessonLink | null;
  course?: LessonCourseContext;
  lessonPath: string;
  isSignedIn: boolean;
  renderProgress?: (progress: LessonProgress) => ReactNode;
  renderAside?: (progress: LessonProgress) => ReactNode;
  previousBest: number | null;
  voiceTasks?: VoiceTasksContext;
  /** WRITE-002 (docs/decisions/0225) — what the page read for the ticked writing tasks (signed in). */
  writingTasks?: WritingTasksContext;
  writingCheck?: WritingCheckContext;
  preview: boolean;
}) {
  const p = useLessonCopy("player", alliengllCopy.player);
  const theory = useLessonCopy("theory", alliengllCopy.theory);
  // Recomputed from `results` on every score, never accumulated by hand —
  // see lib/lessonPlayer/session.ts for why these stay pure functions over
  // the whole document rather than incremental updates.
  //
  // PLAY-019 (docs/decisions/0210): progress and the card's score also count
  // the exercises answered on an earlier visit (`withEarlierAnswers`), so the
  // strip agrees with the course page. The funnel event below and the answer
  // review stay on this visit's own results.
  //
  // PLAY-025 (docs/decisions/0298): `visible` is what the page shows as
  // answered, the restored answers under this visit's. The funnel event
  // stays on this visit's own results, so a return is not a completion.
  const lessonScore = scoreSession(document, results);
  const visible: LessonSessionResults = { ...restoredResults(restored), ...results };
  const counted = withEarlierAnswers(visible, earlier);
  const lessonBest = scoreSession(document, counted);
  const exercises = sessionProgress(document, counted);
  // PLAY-027 (docs/decisions/0310 Decision 6): the strip and the sidebar count
  // steps, exercises and clips together.
  const clips = clipProgress(document, heard);
  const answered = exercises.answered + clips.answered;
  const total = exercises.total + clips.total;
  // Never below the learner's best (docs/handoff.md): the server's figure
  // may come from an older version the player no longer counts.
  const shownPercent = higherPercent(lessonBest.percent, previousBest);
  // One grouping serves the chapters drawn below and the sidebar's rows.
  const groups = groupChapters(document);
  const progress: LessonProgress = {
    answered,
    total,
    complete: total > 0 && answered === total,
    percent: lessonBest.status === "scored" ? shownPercent : null,
    chapters: withChapterClips(chapterOutline(groups, (id) => counted[id] !== undefined), groups, heard),
  };
  const aside = renderAside?.(progress);

  // OPS-008 — lesson_complete fires exactly once, on the transition into
  // "scored". Keyed on `lessonScore.status` rather than `results` itself, so
  // it does not re-fire on every subsequent answer once a lesson is already
  // fully scored (a lesson with no retake requirement can still re-render
  // this component many times after completion).
  useEffect(() => {
    if (lessonScore.status !== "scored" || preview) return;
    fireFunnelEvent("lesson_complete", lessonPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonScore.status]);

  // docs/decisions/0079 D6 — "Exercise N of M". N counts practice blocks
  // only, in document order, so it agrees with the "N заданий" the course
  // page shows (`published_item_count` = `countPracticeBlocks`).
  const practiceIds = document.filter((block) => block.kind === "practice").map((block) => block.id);
  const anyVisible = practiceIds.some((id) => visible[id] !== undefined);
  const practiceNumber = new Map(practiceIds.map((id, index) => [id, index + 1]));

  // Renders one run of blocks. A chapter's blocks and the intro go through
  // the same function, so a lesson with no level-1 heading renders as before.
  const renderEntries = (blocks: readonly LessonBlock[]) =>
    groupImageRuns(blocks).map((entry) => {
        // docs/decisions/0260: adjacent images are one carousel.
        if (entry.kind === "carousel") {
          return (
            <div key={entry.id} className={READING_WIDTH_CLASS}>
              <ImageCarouselView images={entry.images} StepButton={CarouselStepButton} label={theory.carouselLabel} />
            </div>
          );
        }
        const block = entry.block;
        const widthClass = widthClassFor(block);
        // Exhaustive over `kind` (VOICE-003): a fourth kind is a `tsc`
        // error here, never a block silently rendered as theory.
        switch (block.kind) {
          case "practice": {
            const restoredHere = results[block.id] === undefined ? restored[block.id] : undefined;
            // Re-keyed on a retake and when a different attempt is restored
            // (the local store is read after hydration), so the renderer starts
            // again from its new initial state.
            return (
              <div key={`${block.id}:${generation}:${restoredHere?.key ?? ""}`} className={widthClass}>
                <div id={exerciseAnchorId(block.id)} className={`${PRACTICE_CARD_CLASS} scroll-mt-20`}>
                  <ExercisePill
                    number={practiceNumber.get(block.id) ?? 0}
                    total={practiceIds.length}
                    answered={visible[block.id] !== undefined}
                    answeredBefore={earlier[block.id] !== undefined}
                  />
                  {practiceRenderer ? (
                    practiceRenderer({
                      block,
                      attemptId: generation === 0 ? attemptId : `${attemptId}:${generation}`,
                      onScore: (result, response) => onScore(block.id, result, response),
                      restored: restoredHere,
                    })
                  ) : (
                    <PracticeBlockPlaceholder block={block} />
                  )}
                </div>
              </div>
            );
          }
          case "task":
            return (
              <div key={block.id} className={widthClass}>
                {block.type === "writing" ? (
                  <WritingTaskBlockView block={block} lessonPath={lessonPath} context={writingTasks} checkContext={writingCheck} />
                ) : (
                  <VoiceTaskBlockView block={block} context={voiceTasks} />
                )}
              </div>
            );
          case "theory":
            return (
              <div key={block.id} className={widthClass}>
                {block.type === "audio" ? (
                  <AudioBlockView
                    block={block}
                    listened={heard.has(block.id)}
                    onListened={() => onListened(block.id)}
                    save={saveListen}
                  />
                ) : (
                  <TheoryBlockRenderer block={block} />
                )}
              </div>
            );
          default: {
            const exhaustive: never = block;
            throw new Error(`unhandled lesson block kind: ${JSON.stringify(exhaustive)}`);
          }
        }
    });

  // The score banner that used to open this column is gone
  // (docs/decisions/0079 D5): it appeared at the top of the page while the
  // learner was at the bottom. The running score now lives in the caller's
  // `renderProgress` strip and in LessonCompletion.
  return (
    <>
      {renderProgress?.(progress)}
      <div className={aside ? `${LESSON_COLUMN_CLASS} relative` : LESSON_COLUMN_CLASS}>
        {aside && (
          // docs/decisions/0265, geometry revised by 0268 (VIS-007), from xl up:
          //  - horizontal: a 15rem column in the left gutter. Its gap to the 42rem reading text (21rem
          //    either side of the column's centre) is clamp(2rem, half the gutter left after the rail,
          //    6rem). The gutter is 50cqw - 21rem; `cqw` is LessonFrame's @container, the page's width
          //    without the scrollbar. So the rail sits centred in the gutter until the gap is 6rem.
          //  - vertical: the wrapper starts at the column's top padding (top-4), level with the first
          //    block, and runs to the column's end so the panel can stick. It sticks 1.5rem under the
          //    strip (h-12 + its 2px border = 3.125rem; +1.5rem = 4.625rem), with 1rem left below.
          // The wrapper takes no clicks itself.
          <div className="pointer-events-none absolute top-4 bottom-0 right-[calc(50%+21rem+clamp(2rem,(50cqw-36rem)/2,6rem))] hidden w-60 xl:block">
            <div className="pointer-events-auto sticky top-[4.625rem] max-h-[calc(100dvh-5.625rem)] overflow-y-auto pr-1">{aside}</div>
          </div>
        )}
        {previousBest !== null && (
          // docs/decisions/0088: a page that opens blank after a sign-in
          // read as lost progress. This says the score was kept. PLAY-025
          // (0298): with answers on the page, it also offers the retake.
          <div className={`${READING_WIDTH_CLASS} rounded-xl bg-brand-subtle px-4 py-3 text-sm text-brand-text`}>
            <p>
              <span className="font-semibold">
                {p.previousBestLabel}: {previousBest}%
              </span>{" "}
              {anyVisible ? p.previousBestRestoredNote : p.previousBestNote}
            </p>
            {anyVisible && <RetakeButton onRetake={onRetake} className="-mb-1 mt-1" />}
          </div>
        )}
        {/* `contents` keeps every block a direct flex child of LESSON_COLUMN_CLASS
            (so `gap-4` still applies between blocks, not just around this
            wrapper) — it exists only so tests can scope a query to "the
            authored blocks" and distinguish an inline per-item explanation from
            PLAY-007's own copy of the same text in LessonCompletion's review
            section below. */}
        <div data-testid="lesson-blocks" className="contents">
          {groups.map((group) => {
            if (!group.heading) return <Fragment key={group.id}>{renderEntries(group.blocks)}</Fragment>;
            const row = progress.chapters.find((ch) => ch.id === group.id);
            return (
              <ChapterSection key={group.id} heading={group.heading} total={row?.total ?? 0} answered={row?.answered ?? 0}>
                {renderEntries(group.blocks)}
              </ChapterSection>
            );
          })}
        </div>
        <LessonCompletion
          score={lessonBest}
          bestPercent={previousBest}
          progress={exercises}
          clipsLeft={clips.total - clips.answered}
          clipCount={clips.total}
          review={reviewEntriesForSession(document, visible)}
          onRetake={onRetake}
          courseSlug={courseSlug}
          nextLesson={nextLesson}
          course={course}
          lessonPath={lessonPath}
          isSignedIn={isSignedIn}
          preview={preview}
        />
      </div>
    </>
  );
}

/** PLAY-025 (docs/decisions/0298): this visit's answers keyed by block,
 * from the restored set. */
function restoredResults(restored: Readonly<Record<string, RestoredAnswer>>): LessonSessionResults {
  const out: Record<string, ItemScoreResult> = {};
  for (const [id, r] of Object.entries(restored)) out[id] = r.result;
  return out;
}

/** "Retake lesson" in the note at the top: a text button in the note's
 * colour, 44px tall. The completion card draws its own, outlined. */
function RetakeButton({ onRetake, className = "" }: { onRetake: () => void; className?: string }) {
  const p = useLessonCopy("player", alliengllCopy.player);
  return (
    <button
      type="button"
      onClick={onRetake}
      className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg font-semibold underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      <RotateCcw className="size-4" aria-hidden="true" />
      {p.retakeLesson}
    </button>
  );
}

/** The "Exercise N of M" pill at the top of every exercise card
 * (docs/decisions/0079 D6) — the landing demo card's label pill. Turns to
 * the success tokens with a ✓ once the exercise has a result, so a learner
 * scrolling back up can see which ones are done. It marks "answered",
 * never "correct" (docs/handoff.md: nothing demotivates the learner). */
//
// PLAY-019 (docs/decisions/0210): an exercise answered on an earlier visit,
// and not yet in this one, gets a muted "Answered before" beside the pill, on
// the pill's own line, so it adds no height when it appears after hydration.
// PLAY-025 (0298): an exercise whose latest answer is restored shows it
// checked instead; the mark stays only where it could not be restored.
function ExercisePill({
  number,
  total,
  answered,
  answeredBefore,
}: {
  number: number;
  total: number;
  answered: boolean;
  answeredBefore: boolean;
}) {
  const p = useLessonCopy("player", alliengllCopy.player);
  return (
    <div className="mb-3 flex items-center gap-2">
      <p
        className={`inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
          answered ? "bg-success-subtle text-success" : "bg-brand-subtle text-brand-text"
        }`}
      >
        {answered && <Check className="size-3.5" aria-hidden="true" />}
        {fillTemplate(p.exercise, { n: number, m: total })}
      </p>
      {answeredBefore && !answered && (
        <span className="min-w-0 truncate text-xs text-muted-foreground">{p.answeredBefore}</span>
      )}
    </div>
  );
}
