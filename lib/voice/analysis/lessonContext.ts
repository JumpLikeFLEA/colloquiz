import { inlinePlainText } from "../../lessons/plainText";
import { parseLessonDocument } from "../../lessons/parseLessonDocument";
import { OUTLINE_ABOUT_MAX, OUTLINE_TITLE_MAX } from "./outline";
import type { LessonContext } from "./schema";

/**
 * What the lesson being analysed teaches, for first-v3's `<lesson>` block (docs/decisions/0262
 * Decision 2): its title, its description and its section headings, so the model can prefer an
 * error in the lesson's own grammar. Pure; the caller reads the row and the version's document.
 *
 * Author text, so it is data: request.ts passes every value through the angle-bracket filter. The
 * lengths are capped like the course outline's, so a long description cannot crowd the transcript.
 */

export const LESSON_MAX_SECTIONS = 12;
export const LESSON_SECTION_MAX = 80;

function cut(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max).trimEnd() : t;
}

/** Null when there is no title to name the lesson by (a failed read). */
export function lessonContext(
  title: string | null | undefined,
  description: string | null | undefined,
  document: unknown,
): LessonContext | null {
  const t = typeof title === "string" ? cut(title, OUTLINE_TITLE_MAX) : "";
  if (!t) return null;
  const about = typeof description === "string" ? cut(description, OUTLINE_ABOUT_MAX) : "";
  const sections: string[] = [];
  const parsed = parseLessonDocument(document);
  if (parsed.ok) {
    for (const block of parsed.document) {
      if (block.kind !== "theory" || block.type !== "heading") continue;
      const h = cut(inlinePlainText(block.text), LESSON_SECTION_MAX);
      // A heading equal to the title adds nothing (most lessons open with one, PLAY-014).
      if (h && h.toLowerCase() !== t.toLowerCase() && !sections.includes(h)) sections.push(h);
      if (sections.length >= LESSON_MAX_SECTIONS) break;
    }
  }
  return { title: t, about: about || null, sections };
}
