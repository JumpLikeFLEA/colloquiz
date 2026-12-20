/**
 * PROG-023 (docs/decisions/0254) — which text selection on a lesson page counts for the Save chip (PROG-024, 0256),
 * and what it hands lib/notebook/selectionPhrase.
 *
 * A selection counts only when both its ends are inside the lesson scope (the `display: contents`
 * wrapper SignedInLessonPageClient draws round the band and the player) and neither is inside a
 * field, a contenteditable, a dnd-kit draggable or sortable (`aria-roledescription`), a dialog, the
 * strip or the Save chip (portalled to <body>, so outside the scope anyway).
 *
 * A selection inside an input or textarea reports the field's PARENT as its node, not something
 * inside the field (measured in both engines, 0254 step 0: anchor SPAN, activeElement INPUT), so
 * `closest("input")` misses it. The focused element is checked as well.
 *
 * The ends are the Range's start and end, never the Selection's anchor and focus: a backwards
 * selection (a handle dragged leftwards) swaps those, and the before/after context would come from
 * the wrong ends.
 */
export const LESSON_SCOPE_ATTR = "data-lesson-scope";
export const SELECTION_CHIP_ATTR = "data-selection-chip";
/** The lesson sidebar (rail and phone sheet, docs/decisions/0265): its chapter titles and lesson names are not lesson text. */
export const ASIDE_ATTR = "data-lesson-aside";

const EXCLUDED = `input, textarea, select, [contenteditable]:not([contenteditable="false"]), [aria-roledescription], [role="dialog"], [${SELECTION_CHIP_ATTR}], [${ASIDE_ATTR}]`;
/**
 * What the phrase rule needs (lib/notebook/selectionPhrase), and VOC-005's `sentence`: the
 * selection's sentence in the nearest block, cut by lib/vocabulary/sentence (docs/decisions/0338),
 * or null. The cut (`lessonSentence`) is passed in, so the chip can load it with the word rule on
 * the first selection rather than on the lesson's first load (the card's budget).
 */
export type LessonSelection = { text: string; before: string; after: string; sentence: string | null };
/** lib/vocabulary/sentence `lessonSentence`'s shape. */
export type SentenceCut = (text: string, start: number, end: number) => string | null;

/** The block a sentence is cut from: the nearest of these, else the start's own element. */
const BLOCK = "p, li, td, th, dd, dt, blockquote, figcaption, h1, h2, h3, h4, h5, h6";

/**
 * The block's whole text (its textContent, so bold and links inside are plain text) and the
 * selection's offsets in it, measured by a Range from the block's start. An end outside the block
 * (a selection running into the next one) is clamped to the block's end.
 */
function sentenceOf(range: Range, startEl: Element, scope: Element, cut: SentenceCut): string | null {
  const found = startEl.closest(BLOCK);
  const block = found && scope.contains(found) ? found : startEl;
  const text = block.textContent ?? "";
  const pre = document.createRange();
  pre.setStart(block, 0);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  let end = text.length;
  if (block.contains(range.endContainer)) {
    pre.setEnd(range.endContainer, range.endOffset);
    end = pre.toString().length;
  }
  return cut(text, start, end);
}

function elementOf(node: Node): Element | null {
  return node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
}

function fieldIsFocused(): boolean {
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  return active.matches("input, textarea, select") || active.isContentEditable;
}

function endCounts(node: Node, scope: Element, strip: Element | null): boolean {
  const el = elementOf(node);
  if (!el || !scope.contains(el)) return false;
  if (strip?.contains(el)) return false;
  return el.closest(EXCLUDED) === null;
}

/** The counting selection, or null. */
export function readLessonSelection(scope: Element, strip: Element | null, cut: SentenceCut): LessonSelection | null {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  if (fieldIsFocused()) return null;
  const range = selection.getRangeAt(0);
  if (!endCounts(range.startContainer, scope, strip) || !endCounts(range.endContainer, scope, strip)) return null;

  const start = range.startContainer;
  const end = range.endContainer;
  const before = start.nodeType === Node.TEXT_NODE ? (start.textContent ?? "").slice(0, range.startOffset) : "";
  const after = end.nodeType === Node.TEXT_NODE ? (end.textContent ?? "").slice(range.endOffset) : "";
  const startEl = elementOf(start);
  return { text: selection.toString(), before, after, sentence: startEl ? sentenceOf(range, startEl, scope, cut) : null };
}
