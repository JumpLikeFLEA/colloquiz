import { phraseKey } from "../notebook/phraseKey";
import { VOCAB_CONTEXT_MAX, vocabContext } from "./phrase";

/**
 * VOC-005 (docs/decisions/0338) — the lesson sentence a selected phrase is saved with: the
 * `p_context` of `vocab_add` (migration 136), which makes the word `lesson_text` and keys the shared
 * translation cache.
 *
 * `text` is the nearest block's whole text (its `textContent`, so bold and links inside the block
 * are already plain text), `start` and `end` the selection's offsets in it. The sentence is the
 * run from the boundary before `start` to the boundary after `end`. A boundary is the end of a
 * run of `. ! ? …` (with any closing quotes or brackets after it) followed by whitespace or the
 * end of the text, or a line break. "3.5" and "e.g." are not handled specially: the first does
 * not split (no whitespace after the dot), the second does, which only makes a sentence shorter.
 *
 * The result is whitespace-normalised as stored (`vocabContext`). Over VOCAB_CONTEXT_MAX (400) it
 * is cut to a window around the selection at whole words. Null when nothing is left.
 */
const BOUNDARY = /[.!?…]+["'»”’)\]]*(?=\s|$)|\n/gu;

function boundaries(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(BOUNDARY)) out.push((m.index ?? 0) + m[0].length);
  return out;
}

export function lessonSentence(text: string, start: number, end: number): string | null {
  const s = Math.max(0, Math.min(start, text.length));
  const e = Math.max(s, Math.min(end, text.length));
  const marks = boundaries(text);

  // The last boundary at or before the selection's start (a selection that starts right after a
  // full stop begins the next sentence); the first at or after its end, but never before its
  // last character (a selection ending on the full stop ends that sentence).
  let from = 0;
  for (const b of marks) if (b <= s) from = b;
  let to = text.length;
  for (const b of marks) {
    if (b >= e && b > s) {
      to = b;
      break;
    }
  }

  let sentence = vocabContext(text.slice(from, to));
  if (sentence === "") return null;
  if ([...sentence].length <= VOCAB_CONTEXT_MAX) return sentence;

  // Too long: a window of whole words around the selection.
  const selected = vocabContext(text.slice(s, e));
  if ([...selected].length > VOCAB_CONTEXT_MAX) return null;
  const room = Math.floor((VOCAB_CONTEXT_MAX - [...selected].length) / 2);
  const before = vocabContext(text.slice(from, s));
  const after = vocabContext(text.slice(e, to));
  const head = cutToWords([...before].slice(-room).join(""), "start");
  const tail = cutToWords([...after].slice(0, room).join(""), "end");
  const gapBefore = /\s$/u.test(text.slice(from, s)) && head !== "" ? " " : "";
  const gapAfter = /^\s/u.test(text.slice(e, to)) && tail !== "" ? " " : "";
  sentence = vocabContext(`${head}${gapBefore}${selected}${gapAfter}${tail}`);
  return sentence === "" ? null : sentence;
}

/** Drops a word cut by the window: the first one of a head, the last one of a tail. */
function cutToWords(s: string, side: "start" | "end"): string {
  if (side === "start") {
    const i = s.search(/\s/u);
    return i < 0 ? "" : s.slice(i + 1);
  }
  const i = s.search(/\s\S*$/u);
  return i < 0 ? "" : s.slice(0, i);
}

/**
 * Whether `vocab_add` will keep this sentence for this phrase: 136 compares
 * `strpos(_vocab_fold(context), phrase_key)`, where the fold is the phrase key without the trim.
 * A selection running across two blocks can produce a phrase its start block's sentence does not
 * hold; the chip then saves the phrase without a sentence rather than be refused.
 */
export function phraseInSentence(phrase: string, sentence: string): boolean {
  const key = phraseKey(phrase);
  if (key === "") return false;
  return sentence.replace(/[‘’ʼ]/g, "'").toLowerCase().includes(key);
}
