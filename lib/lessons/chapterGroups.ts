import type { LessonBlock } from "./parseLessonDocument";
import type { TheoryBlock } from "./theoryBlocks";

// A chapter is a level-1 `heading` block plus every block after it up to the
// next level-1 heading; blocks before the first one form an unnamed intro
// group (AUTH-017, docs/decisions/0125 Decisions 1 and 7, 0128). The flat
// block array stays the document's only shape: this derives groups from it,
// for the Studio outline (lib/studio/chapters.ts) and for the player's
// collapsible chapters (docs/decisions/0264), so neither imports the other.

export type HeadingBlock = Extract<TheoryBlock, { type: "heading" }>;

/** The intro group's id. Never a block id: block ids are UUIDs or authored
 * slugs, and an intro is not a block. */
export const INTRO_GROUP_ID = "__intro__";

export type BlockGroup = {
  /** `INTRO_GROUP_ID` for the intro, else the chapter heading's block id. */
  id: string;
  /** The chapter's level-1 heading; null for the intro. */
  heading: HeadingBlock | null;
  /** Half-open range [start, end) into the flat array, heading included. */
  start: number;
  end: number;
  /** The blocks under the heading (the heading itself excluded). */
  blocks: LessonBlock[];
};

export function isChapterHeading(block: LessonBlock): block is HeadingBlock {
  return block.kind === "theory" && block.type === "heading" && block.level === 1;
}

/** The intro group first (always present, possibly empty), then one group
 * per level-1 heading, in document order. Level-2 headings are ordinary
 * blocks and stay inside their chapter. */
export function groupChapters(blocks: readonly LessonBlock[]): BlockGroup[] {
  const groups: BlockGroup[] = [{ id: INTRO_GROUP_ID, heading: null, start: 0, end: 0, blocks: [] }];
  blocks.forEach((block, index) => {
    if (isChapterHeading(block)) {
      groups[groups.length - 1].end = index;
      groups.push({ id: block.id, heading: block, start: index, end: index, blocks: [] });
    } else {
      groups[groups.length - 1].blocks.push(block);
    }
  });
  groups[groups.length - 1].end = blocks.length;
  return groups;
}
