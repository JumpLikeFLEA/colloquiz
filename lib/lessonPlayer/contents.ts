import type { BlockGroup } from "../lessons/chapterGroups";
import { inlinePlainText } from "../lessons/plainText";

// The lesson sidebar's data (docs/decisions/0265): one row per chapter with
// its heading and how many of its exercises have an answer. Pure, so the
// numbers are tested apart from the panel.

export type ChapterOutline = {
  /** The chapter heading's block id; `chapterAnchorId(id)` is its summary's id. */
  id: string;
  title: string;
  answered: number;
  total: number;
};

/** One row per chapter (the intro group has no row), in document order.
 * `answered(blockId)` says whether an exercise has an answer, this visit or
 * earlier (the strip's own count, 0210). A wrong answer is answered. */
export function chapterOutline(groups: readonly BlockGroup[], answered: (blockId: string) => boolean): ChapterOutline[] {
  const rows: ChapterOutline[] = [];
  for (const group of groups) {
    if (!group.heading) continue;
    const practice = group.blocks.filter((b) => b.kind === "practice");
    rows.push({
      id: group.heading.id,
      title: inlinePlainText(group.heading.text).replace(/\s+/g, " ").trim(),
      answered: practice.filter((b) => answered(b.id)).length,
      total: practice.length,
    });
  }
  return rows;
}

/** The chapter whose row the panel highlights: the last one whose top has
 * passed `line` (a y in the viewport), else the first. Null with no chapters. */
export function currentChapterId(tops: readonly { id: string; top: number }[], line: number): string | null {
  let current: string | null = tops[0]?.id ?? null;
  for (const t of tops) if (t.top <= line) current = t.id;
  return current;
}
