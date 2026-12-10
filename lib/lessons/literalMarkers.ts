import { InlineContentSchema, type InlineContent, type InlineMark } from "./inline";
import { normalizeRuns } from "./richTextDoc";

/**
 * Formatting written as text: `{A}fault{/A}` (docs/decisions/0306). The
 * partner's platform scripts name the Studio buttons that way, and a course
 * converted without reading the tags shows them to the learner.
 *
 * The four tags are the four buttons of the time: A and B are the two
 * highlights (B is NOT bold), Em is emphasis, EN an English span.
 *
 * Pure: the import guards, the platform-script converter and
 * scripts/fix-literal-markers.ts all use this.
 */

const MARK_OF_TAG: Record<string, InlineMark> = { A: "mark_a", B: "mark_b", Em: "emphasis", EN: "english" };

/** Anything shaped like a tag, known or not, so an unknown one is reported
 * instead of passing as text. */
const TAG_SOURCE = String.raw`\{(\/?)([A-Za-z][A-Za-z_]{0,11})\}`;
const tagRe = () => new RegExp(TAG_SOURCE, "g");

export type LiteralMarker = { path: string; text: string };

/** Every string in `value` that holds a literal tag, with its path. */
export function findLiteralMarkers(value: unknown, path = ""): LiteralMarker[] {
  if (typeof value === "string") return tagRe().test(value) ? [{ path, text: value }] : [];
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => findLiteralMarkers(child, path ? `${path}.${key}` : key));
}

/** A tag this module will not guess about: unknown, unclosed, closed out of
 * order, or A and B on the same words. */
export class LiteralMarkerError extends Error {}

/** Reads tags across a whole field, so one may open in one run and close in
 * the next. `emit` gets each stretch of text with the marks open over it. */
function readTags(runs: readonly { text: string; marks?: readonly InlineMark[] }[], emit: (text: string, marks: InlineMark[]) => void) {
  const open: string[] = [];
  const whole = runs.map((r) => r.text).join("");
  const fail = (why: string): never => {
    throw new LiteralMarkerError(`${why} in "${whole}"`);
  };
  const put = (text: string, marks: readonly InlineMark[] = []) => {
    if (text === "") return;
    const all = new Set<InlineMark>([...marks, ...open.map((tag) => MARK_OF_TAG[tag])]);
    if (all.has("mark_a") && all.has("mark_b")) fail("highlights A and B overlap");
    emit(text, [...all]);
  };
  for (const run of runs) {
    let at = 0;
    for (const match of run.text.matchAll(tagRe())) {
      const [whole, slash, tag] = match;
      if (!(tag in MARK_OF_TAG)) fail(`unknown tag ${whole}`);
      put(run.text.slice(at, match.index), run.marks);
      at = match.index + whole.length;
      if (!slash) open.push(tag);
      else if (open.pop() !== tag) fail(`${whole} does not close the tag before it`);
    }
    put(run.text.slice(at), run.marks);
  }
  if (open.length > 0) fail(`{${open.at(-1)}} is never closed`);
}

/** `{A}fault{/A}` → a run marked `mark_a`. Marks already on a run are kept. */
export function markersToRuns(content: InlineContent): InlineContent {
  const out: InlineContent = [];
  readTags(content, (text, marks) => out.push(marks.length > 0 ? { text, marks } : { text }));
  return normalizeRuns(out);
}

/** A plain-text field (an exercise prompt) can't hold marks: the tags go, the
 * words stay. */
export function stripMarkers(text: string): string {
  let out = "";
  readTags([{ text }], (part) => (out += part));
  return out;
}

/**
 * The same value with every literal tag converted: an inline field's into
 * marks, any other string's removed. A field without a tag is returned as it
 * is. Throws `LiteralMarkerError`, naming the text, rather than guess.
 */
export function convertLiteralMarkers<T>(value: T): T {
  if (findLiteralMarkers(value).length === 0) return value;
  if (typeof value === "string") return stripMarkers(value) as T;
  if (Array.isArray(value)) {
    const inline = InlineContentSchema.safeParse(value);
    return (inline.success ? markersToRuns(inline.data) : value.map(convertLiteralMarkers)) as T;
  }
  return Object.fromEntries(Object.entries(value as object).map(([key, child]) => [key, convertLiteralMarkers(child)])) as T;
}
