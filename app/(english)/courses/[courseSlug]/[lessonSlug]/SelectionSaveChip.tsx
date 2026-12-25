"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BookmarkPlus, X } from "lucide-react";
import { placeChip, type ChipAnchor } from "@/lib/notebook/chipPlacement";
import { notebookHref } from "@/lib/notebook/href";
import { phraseKey } from "@/lib/notebook/phraseKey";
import type { SavedWord, WordError } from "@/lib/vocabulary/wordForm";
import { PAPER_LINK_INLINE_CLASS } from "../../../surfaceClasses";
import { LESSON_SCOPE_ATTR, readLessonSelection, SELECTION_CHIP_ATTR } from "./lessonSelection";
import type { LessonNoteTarget } from "./NotebookStripButton";
import { CHIP_BUTTON } from "./chipClasses";
import { saveSelectedPhrase, translateSavedWord, undoSelectedPhrase } from "./selectionSaveAction";
import { selectionSaveCopy } from "./selectionSaveCopy";
import { useLessonCopy } from "@/app/components/lesson-player/LessonCopyContext";

/**
 * PROG-024 (docs/decisions/0255, 0256) — the Save chip: select a phrase anywhere in the lesson, tap
 * once, and it is in the notebook, filed under this course and lesson. It replaced PROG-023's bar
 * under the strip (0254); the states, refusals, 8 s timer and saved-phrase rule are PROG-023's,
 * unchanged. Signed-in only: NotebookStripButton, which only SignedInLessonPageClient renders,
 * draws it.
 *
 * Placement: portalled to <body> and `position: absolute` in document coordinates
 * (lib/notebook/chipPlacement), from the selection's last client rect plus the scroll offset, so it
 * moves with the text when the page scrolls, with no scroll listener. Recomputed on a selection
 * change and on resize. After a tap clears the highlight it stays where the selection was. Rendered
 * only while it shows, so the strip's row ends with the strip button (PROG-022's shape).
 *
 * One `selectionchange` listener, at most one read per animation frame. The phrase is taken when
 * the selection changes and kept in state, so a save never depends on the highlight surviving the
 * tap. A phrase saved in this page view (keyed by phraseKey, so a capitalised repeat is the same
 * phrase) shows as saved when selected again, until it is undone, so a second tap never adds a
 * second row.
 *
 * The notebook dialog has one owner, NotebookStripButton (0254 Decision 4); this chip's 8 s timer
 * does not run while it is open.
 *
 * VOC-005 (docs/decisions/0338): the chip saves to Vocabulary (`vocab_add`, migration 136) with the
 * sentence the phrase sits in. Over the word rule (5 words, 40 characters) it says "Pick up to 5
 * words" and saves nothing. Once saved it shows SavedWordPanel: the translation when the lookup
 * answers (a second call, translateSavedWord, made only when the save came back without one), a
 * field to type one meanwhile, the note in place, Undo (vocab_delete) and a link to Vocabulary.
 * At the 1,000-word cap it says the list is full.
 */
type Saved = { word: SavedWord; existing: boolean };

/**
 * The saved panel is its own chunk (VOC-005, 0338: the signed-in lesson's first load stays under
 * the figure measured before the card). `loadPanel` starts the fetch as soon as a selection is
 * saveable, so it has normally arrived before the save's round trip answers.
 */
const loadPanel = () => import("./SavedWordPanel").then((m) => m.SavedWordPanel);

/**
 * The selection rules (the word rule beside selectionPhrase, and the sentence cut), loaded on the
 * first selectionchange, not with the page (0338, the same budget). Until they arrive a selection
 * reads as nothing; the arrival reads the selection again.
 */
type Rules = {
  selectionWord: typeof import("@/lib/vocabulary/selectionWord").selectionWord;
  lessonSentence: typeof import("@/lib/vocabulary/sentence").lessonSentence;
};
let rules: Rules | null = null;
let rulesLoading: Promise<Rules> | null = null;
function loadRules(): Promise<Rules> {
  rulesLoading ??= Promise.all([import("@/lib/vocabulary/selectionWord"), import("@/lib/vocabulary/sentence")]).then(
    ([w, s]) => (rules = { selectionWord: w.selectionWord, lessonSentence: s.lessonSentence }),
  );
  return rulesLoading;
}
const SavedWordPanel = dynamic(loadPanel, { ssr: false });
type State =
  | { s: "hidden" }
  | { s: "ready"; phrase: string; sentence: string | null }
  | { s: "over_limit" }
  | { s: "saving"; phrase: string }
  | ({ s: "saved" } & Saved)
  | ({ s: "undoing" } & Saved)
  | { s: "removed" }
  | { s: "full" }
  | { s: "refused"; error: WordError; undo?: Saved };

/** States that stay on a collapsed or non-counting selection, until close, a new selection or 8 s. */
const STICKY = new Set<State["s"]>(["saving", "saved", "undoing", "removed", "full", "refused"]);
/** States the 8 s timer may close (not while a write is on its way). */
const TIMED = new Set<State["s"]>(["saved", "removed", "full", "refused"]);
const IDLE_MS = 8000;
const HIDDEN: State = { s: "hidden" };
/** The chip's frame in every state but ready and saving, where the violet button stands alone. */
const PANEL = "min-w-0 rounded-xl border-2 border-ink bg-card p-1 shadow-offset";

export function SelectionSaveChip({
  target,
  stripRef,
  dialogOpen,
}: {
  target: LessonNoteTarget;
  /** The strip button: the lesson scope and the strip are found from it. */
  stripRef: RefObject<HTMLElement | null>;
  /** The strip's notebook dialog is open: the idle timer waits. */
  dialogOpen: boolean;
}) {
  const t = useLessonCopy("selectionSave", selectionSaveCopy);
  const [state, setState] = useState<State>({ s: "hidden" });
  const [anchor, setAnchor] = useState<ChipAnchor | null>(null);
  const [resizeTick, setResizeTick] = useState(0);
  const chipRef = useRef<HTMLDivElement>(null);
  const saved = useRef(new Map<string, Saved>());
  const [editing, setEditing] = useState(false);
  const pressing = useRef(false);
  const pointerInside = useRef(false);
  const focusInside = useRef(false);

  // The selection, read once per frame.
  useEffect(() => {
    const button = stripRef.current;
    const scope = button?.closest(`[${LESSON_SCOPE_ATTR}]`);
    const strip = button?.closest(".sticky") ?? null;
    if (!scope) return;
    let frame = 0;

    // Where the selection is, in document coordinates. Kept when it stops counting, so a chip in a
    // sticky state stays where the selection was.
    const readAnchor = () => {
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const box = range.getBoundingClientRect();
      // A line-end rect can be zero wide; the last one with width is the last line's text.
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0);
      const last = rects.at(-1) ?? box;
      const next: ChipAnchor = { top: box.top + window.scrollY, bottom: last.bottom + window.scrollY, endX: last.right + window.scrollX };
      setAnchor((cur) => (cur && cur.top === next.top && cur.bottom === next.bottom && cur.endX === next.endX ? cur : next));
    };

    let alive = true;
    const read = () => {
      frame = 0;
      if (!rules) {
        void loadRules().then(() => alive && onChange());
        return;
      }
      const { selectionWord, lessonSentence } = rules;
      const sel = readLessonSelection(scope, strip, lessonSentence);
      // A tap on the chip's own button can collapse the selection before its click lands.
      if (!sel && pressing.current) return;
      const result = sel ? selectionWord(sel) : null;
      const counts = result !== null && (result.ok || result.reason !== "empty");
      setState((current) => {
        if (!result || (!result.ok && result.reason === "empty")) return STICKY.has(current.s) ? current : HIDDEN;
        // A write on its way is not interrupted by a new selection.
        if (current.s === "saving" || current.s === "undoing") return current;
        if (!result.ok) return current.s === "over_limit" ? current : { s: "over_limit" };
        const known = saved.current.get(phraseKey(result.phrase));
        if (known) return current.s === "saved" && current.word.id === known.word.id ? current : { s: "saved", ...known };
        const sentence = sel?.sentence ?? null;
        return current.s === "ready" && current.phrase === result.phrase && current.sentence === sentence
          ? current
          : { s: "ready", phrase: result.phrase, sentence };
      });
      if (result?.ok) void loadPanel();
      if (counts) readAnchor();
    };

    const onChange = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const onResize = () => {
      if (rules && readLessonSelection(scope, strip, rules.lessonSentence)) readAnchor();
      setResizeTick((n) => n + 1);
    };
    document.addEventListener("selectionchange", onChange);
    window.addEventListener("resize", onResize);
    return () => {
      alive = false;
      document.removeEventListener("selectionchange", onChange);
      window.removeEventListener("resize", onResize);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [stripRef]);

  // Placed before paint, from the chip's own size, which changes with the state.
  useLayoutEffect(() => {
    const el = chipRef.current;
    if (!el || !anchor) return;
    const p = placeChip(
      anchor,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight, scrollX: window.scrollX, scrollY: window.scrollY },
    );
    el.style.left = `${p.left}px`;
    el.style.top = `${p.top}px`;
    el.dataset.flipped = String(p.flipped);
  }, [state, anchor, resizeTick]);

  // The idle timer: 8 s with neither focus nor pointer inside the chip, and no dialog open.
  const [idleTick, setIdleTick] = useState(0);
  const rearm = useCallback(() => setIdleTick((n) => n + 1), []);
  useEffect(() => {
    if (!TIMED.has(state.s) || dialogOpen || editing) return;
    if (pointerInside.current || focusInside.current) return;
    const timer = setTimeout(() => setState({ s: "hidden" }), IDLE_MS);
    return () => clearTimeout(timer);
  }, [state, dialogOpen, editing, idleTick]);

  /** A changed word (a note, a translation) everywhere the chip holds it. */
  function updateWord(word: SavedWord) {
    const key = phraseKey(word.phrase);
    const known = saved.current.get(key);
    if (known) saved.current.set(key, { ...known, word });
    setState((cur) => ((cur.s === "saved" || cur.s === "undoing") && cur.word.id === word.id ? { ...cur, word } : cur));
  }

  async function save(phrase: string, sentence: string | null) {
    setState({ s: "saving", phrase });
    const result = await saveSelectedPhrase(phrase, sentence, target.lessonId).catch(() => ({ ok: false as const, error: "failed" as const }));
    if (!result.ok) {
      setState(result.error === "word_cap" ? { s: "full" } : { s: "refused", error: result.error });
      return;
    }
    const entry: Saved = { word: result.word, existing: result.existing };
    saved.current.set(phraseKey(result.word.phrase), entry);
    setState({ s: "saved", ...entry });
    if (result.needsTranslation) {
      // The lookup on tap (VOC-003): the chip shows "Translation on its way" until it answers.
      const answer = await translateSavedWord(result.word.id).catch(() => null);
      if (answer?.ok && answer.translation) {
        const latest = saved.current.get(phraseKey(result.word.phrase));
        if (latest && latest.word.id === result.word.id && latest.word.translation === null) {
          updateWord({ ...latest.word, translation: answer.translation });
        }
      }
    }
  }

  async function undo(entry: Saved) {
    setState({ s: "undoing", ...entry });
    const result = await undoSelectedPhrase(entry.word.id).catch(() => ({ ok: false as const, error: "failed" as const }));
    if (result.ok) {
      saved.current.delete(phraseKey(entry.word.phrase));
      setState({ s: "removed" });
    } else {
      setState({ s: "refused", error: result.error, undo: entry });
    }
  }

  const close = () => {
    setEditing(false);
    setState({ s: "hidden" });
  };
  const vocabularyHref = notebookHref("vocabulary", target.courseId);
  const signIn = `/login?next=${encodeURIComponent(target.lessonPath)}`;

  const closeButton = (
    <button type="button" onClick={close} aria-label={t.close} className={`${CHIP_BUTTON} ml-auto size-11 justify-center px-0`}>
      <X className="size-5" aria-hidden="true" />
    </button>
  );

  function refusalText(s: Extract<State, { s: "refused" }>): string {
    if (s.undo) return s.error === "unauthenticated" ? t.undoRefusals.unauthenticated : t.undoRefusals.failed;
    return s.error in t.saveRefusals ? t.saveRefusals[s.error as keyof typeof t.saveRefusals] : t.saveRefusals.failed;
  }

  let body: ReactNode = null;
  switch (state.s) {
    case "hidden":
      break;
    case "ready":
    case "saving":
      body = (
        <button
          type="button"
          disabled={state.s === "saving"}
          onClick={() => state.s === "ready" && save(state.phrase, state.sentence)}
          // Keeps the selection on a mouse press (desktop); a touch is covered by `pressing`.
          onMouseDown={(e) => e.preventDefault()}
          className="flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-ink bg-brand px-3 text-sm font-semibold text-white shadow-offset outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-default disabled:opacity-70"
          data-selection-save="button"
        >
          <BookmarkPlus className="size-4 flex-none" aria-hidden="true" />
          <span className="min-w-0 truncate">{state.s === "saving" ? t.saving : t.save}</span>
        </button>
      );
      break;
    case "over_limit":
      body = (
        <div className={`${PANEL} flex items-center gap-2`}>
          <p role="status" className="min-w-0 flex-1 pl-2 text-sm font-semibold text-foreground" data-selection-save="over-limit">
            {t.overLimit}
          </p>
          {closeButton}
        </div>
      );
      break;
    case "full":
      body = (
        <div className={`${PANEL} flex flex-col`} data-selection-save="full">
          <div className="flex min-w-0 items-center gap-2">
            <p role="status" className="min-w-0 flex-1 pl-2 text-sm font-semibold text-foreground">
              {t.full.title}
            </p>
            {closeButton}
          </div>
          <p className="px-2 text-sm text-muted-foreground">{t.full.body}</p>
          <Link href={vocabularyHref} className={`inline-flex min-h-11 flex-none items-center self-start rounded-lg px-2 text-sm ${PAPER_LINK_INLINE_CLASS}`}>
            {t.full.open}
          </Link>
        </div>
      );
      break;
    case "saved":
    case "undoing":
      body = (
        <div className={PANEL}>
          <SavedWordPanel
            key={state.word.id}
            word={state.word}
            existing={state.existing}
            undoing={state.s === "undoing"}
            vocabularyHref={vocabularyHref}
            onWordChange={updateWord}
            onUndo={() => undo({ word: state.word, existing: state.existing })}
            onClose={close}
            onEditing={setEditing}
          />
        </div>
      );
      break;
    case "removed":
      body = (
        <div className={`${PANEL} flex items-center gap-2`}>
          <p role="status" className="min-w-0 flex-1 pl-2 text-sm font-semibold text-foreground">
            {t.removed}
          </p>
          {closeButton}
        </div>
      );
      break;
    case "refused":
      body = (
        <div className={`${PANEL} flex items-center gap-2`}>
          <p role="status" className="min-w-0 flex-1 py-1 pl-2 text-sm text-destructive-text" data-selection-save="refused">
            {refusalText(state)}
            {state.error === "unauthenticated" && (
              <>
                {" "}
                <a href={signIn} className={PAPER_LINK_INLINE_CLASS}>
                  {t.signIn}
                </a>
              </>
            )}
          </p>
          {state.undo && (
            <button type="button" onClick={() => state.undo && undo(state.undo)} className={CHIP_BUTTON}>
              {t.undo}
            </button>
          )}
          {closeButton}
        </div>
      );
      break;
  }

  // Nothing is drawn while hidden, and never during server rendering (the state starts hidden and
  // only a selectionchange, on the client, moves it).
  if (!body || !anchor) return null;
  return createPortal(
    <div
      ref={chipRef}
      {...{ [SELECTION_CHIP_ATTR]: "" }}
      data-state={state.s}
      className={`absolute left-0 top-0 z-30 max-w-[min(22rem,calc(100vw-2rem))] ${state.s === "saved" || state.s === "undoing" ? "w-[min(19.5rem,calc(100vw-2rem))]" : "w-max"}`}
      onPointerDown={() => {
        pressing.current = true;
      }}
      onPointerUp={() => {
        // After the click handler has run.
        setTimeout(() => (pressing.current = false), 0);
      }}
      onPointerCancel={() => (pressing.current = false)}
      onPointerEnter={() => {
        pointerInside.current = true;
        rearm();
      }}
      onPointerLeave={() => {
        pointerInside.current = false;
        rearm();
      }}
      onFocus={() => {
        focusInside.current = true;
        rearm();
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        focusInside.current = false;
        rearm();
      }}
    >
      {body}
    </div>,
    document.body,
  );
}
