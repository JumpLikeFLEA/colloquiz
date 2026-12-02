/**
 * The readable text of a course's lessons (docs/decisions/0279), for the session that writes
 * the course's signature phrases from what learners actually see (`scripts/course-text.ts`,
 * the import-course skill's backfill step). Not a renderer and not the content export: a
 * lossy, plain view that keeps every authored word and drops ids, marks and structure.
 *
 * Deliberately generic over the block union (dozens of shapes, lib/lessons + lib/items):
 * each block becomes one line of the strings found under the keys that hold authored
 * text, so a new block type is read without a change here. Explanations are left out:
 * they explain the English, they are not English a learner says.
 */

const TEXT_KEYS = new Set(["text", "prompt", "statement", "caption", "title", "label", "left", "right"]);
const TEXT_LIST_KEYS = new Set(["acceptedAnswers", "listenFor"]);
const SKIP_KEYS = new Set(["explanations", "explanation", "id", "kind", "type", "explanationRef"]);

function collect(value: unknown, into: string[]): void {
  if (Array.isArray(value)) {
    for (const v of value) collect(v, into);
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [key, v] of Object.entries(value)) {
    if (SKIP_KEYS.has(key)) continue;
    if (typeof v === "string") {
      if (TEXT_KEYS.has(key)) into.push(v);
    } else if (TEXT_LIST_KEYS.has(key) && Array.isArray(v)) {
      const words = v.filter((x): x is string => typeof x === "string");
      if (words.length) into.push(`(${words.join(" / ")})`);
    } else {
      collect(v, into);
    }
  }
}

/** One block as one line: its strings joined, whitespace collapsed. Empty for a block with none. */
export function blockText(block: unknown): string {
  const parts: string[] = [];
  collect(block, parts);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export type SourceLesson = { ordinal: number; title: string; document: unknown };

/**
 * The course as plain text: one "## N. Title" heading per lesson in ordinal order, then a
 * line per block that has text. Cut at `maxChars` with a closing note, so a long course
 * still fits in one read.
 */
export function courseSourceText(courseTitle: string, lessons: readonly SourceLesson[], maxChars = 60_000): string {
  const out: string[] = [`# ${courseTitle}`];
  for (const lesson of [...lessons].sort((a, b) => a.ordinal - b.ordinal)) {
    out.push("", `## ${lesson.ordinal}. ${lesson.title}`);
    const blocks = Array.isArray(lesson.document) ? lesson.document : [];
    for (const block of blocks) {
      const line = blockText(block);
      if (line) out.push(line);
    }
  }
  const text = out.join("\n");
  return text.length <= maxChars ? text : `${text.slice(0, maxChars)}\n\n[cut at ${maxChars} characters]`;
}
