import { promptSafeText } from "../../voice/analysis/request";
import type { AnalysisLevel } from "../../voice/analysis/level";
import type { LessonContext } from "../../voice/analysis/schema";
import { parseLessonDocument } from "../../lessons/parseLessonDocument";
import { inlinePlainText } from "../../lessons/plainText";

/**
 * What goes to Claude for an AI check on a writing task (WRITE-008, docs/decisions/0313). Pure:
 * the instruction is the cached system block; the task, the lesson and the learner's text are data
 * in the user message, every value through voice's angle-bracket filter so nothing the learner or
 * the author wrote can close a tag.
 *
 * Nothing here takes a user id, a name or an email, so none can reach the provider; the test
 * asserts it on the built message. This is the list privacy policy 1.17, section 5, names: the
 * text, the task, the course level, the lesson's title and description, the expressions the
 * lesson practises, and the instruction.
 */

export type WritingCheckRequestInput = {
  level: AnalysisLevel | null;
  lesson: LessonContext | null;
  taskPrompt: string;
  expressions: readonly string[];
  answer: string;
};

const line = (v: string) => promptSafeText(v).replace(/\s+/g, " ").trim();

export function buildWritingUserMessage(input: WritingCheckRequestInput): string {
  const lesson = input.lesson
    ? `<lesson>\ntitle: ${line(input.lesson.title)}\n` +
      (input.lesson.about ? `about: ${line(input.lesson.about)}\n` : "") +
      `</lesson>\n`
    : "";
  return (
    (input.level ? `<course_level>${input.level}</course_level>\n` : "") +
    lesson +
    `<task_prompt>${promptSafeText(input.taskPrompt)}</task_prompt>\n` +
    `<expressions>\n${input.expressions.map(line).filter(Boolean).join("\n")}\n</expressions>\n` +
    `<answer>${promptSafeText(input.answer)}</answer>`
  );
}

/** The most expressions sent: a lesson's voice tasks rarely list more than a handful. */
export const MAX_EXPRESSIONS = 20;

/**
 * What the lesson practises: the `listenFor` lines of its voice tasks, in document order, once
 * each. A writing task has no list of its own (0225 Decision 5), and the voice tasks' lists are
 * the author's own statement of the lesson's target phrases. Empty for a lesson with none.
 */
export function lessonExpressions(document: unknown): string[] {
  const parsed = parseLessonDocument(document);
  if (!parsed.ok) return [];
  const out: string[] = [];
  for (const block of parsed.document) {
    if (block.kind !== "task" || block.type !== "voice") continue;
    for (const x of block.listenFor ?? []) {
      const t = x.trim();
      if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
      if (out.length >= MAX_EXPRESSIONS) return out;
    }
  }
  return out;
}

/** The writing task's prompt as plain text, or null when the block is not a writing task of this document. */
export function writingTaskPrompt(document: unknown, blockId: string): string | null {
  const parsed = parseLessonDocument(document);
  if (!parsed.ok) return null;
  const block = parsed.document.find((b) => b.id === blockId);
  if (!block || block.kind !== "task" || block.type !== "writing") return null;
  return inlinePlainText(block.prompt);
}
