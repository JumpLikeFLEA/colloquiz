import type { LessonBlock } from "../lessons";
import { serializeLessonDocument } from "../lessons";
import { extractLessonImageUrls, lessonImagePathFromUrl } from "../lessonImages";

// Duplicate a block (docs/decisions/0263 step 1). The copy sits right under
// its original and must parse alongside it, so what the original owns
// uniquely is renewed here:
//   - the block id (`parseLessonDocument` rejects a repeat, and attempts,
//     voice and writing submissions and notebook anchors are keyed by it);
//   - for a practice block, `item.id`, which equals the block id;
//   - a selection's `explanationRef` when it is the item's own id (the
//     template's convention), with its `explanations` key following it.
// Sub-ids (options, rows, pairs, gaps) only need to be unique within an item,
// so they stay. A voice task loses `compare`: before / interim / after may
// appear once per lesson and course (lib/lessons/voiceCompare.ts).

type NewId = () => string;

const defaultNewId: NewId = () => crypto.randomUUID();

export type DuplicatedBlock = {
  block: LessonBlock;
  /** True when the original's `compare` slot was dropped from the copy. */
  droppedCompare: boolean;
};

export function duplicateBlock(block: LessonBlock, newId: NewId = defaultNewId): DuplicatedBlock {
  const id = newId();

  if (block.kind === "practice") {
    const item = structuredClone(block.item);
    item.id = id;
    if (item.type === "selection" && item.payload.explanationRef === block.item.id) {
      const old = item.payload.explanationRef;
      item.payload.explanationRef = id;
      if (old in item.payload.explanations) {
        item.payload.explanations = { ...item.payload.explanations, [id]: item.payload.explanations[old] };
        delete item.payload.explanations[old];
      }
    }
    return { block: { ...structuredClone(block), id, item }, droppedCompare: false };
  }

  if (block.kind === "task" && block.type === "voice") {
    const { compare, ...rest } = structuredClone(block);
    return { block: { ...rest, id }, droppedCompare: compare !== undefined };
  }

  return { block: { ...structuredClone(block), id }, droppedCompare: false };
}

/** Inserts `block` directly after the block at `index`, in the same chapter.
 * An out-of-range index appends. */
export function insertAfter(blocks: readonly LessonBlock[], index: number, block: LessonBlock): LessonBlock[] {
  if (index < 0 || index >= blocks.length) return [...blocks, block];
  return [...blocks.slice(0, index + 1), block, ...blocks.slice(index + 1)];
}

/** The queued replaced-object paths no block of `blocks` still points at.
 * A duplicated image block (or a matching item with image content) shares its
 * URL with the original, so replacing the image in one copy must not delete
 * the other's file. */
export function unreferencedPaths(queued: readonly string[], blocks: readonly LessonBlock[]): string[] {
  const inUse = new Set<string>();
  for (const url of extractLessonImageUrls(serializeLessonDocument([...blocks]))) {
    const path = lessonImagePathFromUrl(url);
    if (path) inUse.add(path);
  }
  return [...new Set(queued)].filter((path) => !inUse.has(path));
}
