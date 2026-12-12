/**
 * The model answer the AI check replaces (docs/decisions/0313 Decision 4). Courses follow a writing
 * task with a `self_check` "Compare your text with an example." (all 66 in authored/courses, counted
 * 2026-12-12); while the check is on, the player does not draw a `self_check` that comes directly
 * after a writing task. Nothing in the data changes: Studio, the export and the plain-text export
 * still carry the block, and turning the check off brings it back.
 *
 * Pure, over a lesson's top-level blocks in document order. "Directly after" is the next block,
 * so a self-check with anything between it and the task is the author's own and stays.
 */

/** A practice block carries no `type` (its item does), so it is optional here. */
type Block = { id: string; kind: string; type?: unknown };

export function hiddenExampleIds(blocks: readonly Block[]): Set<string> {
  const ids = new Set<string>();
  blocks.forEach((block, i) => {
    const prev = blocks[i - 1];
    if (block.kind === "theory" && block.type === "self_check" && prev?.kind === "task" && prev.type === "writing") ids.add(block.id);
  });
  return ids;
}

export function withoutHiddenExamples<T extends Block>(blocks: readonly T[]): T[] {
  const hidden = hiddenExampleIds(blocks);
  return hidden.size === 0 ? [...blocks] : blocks.filter((b) => !hidden.has(b.id));
}
