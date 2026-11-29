/**
 * Whether a take was recorded on a voice exercise with one AI check (docs/decisions/0261), read
 * from the lesson version the take was recorded against: the block a learner saw, not the one
 * the lesson holds now. Studio's AI feedback list marks those rows "Exercise" (0261 Decision 6).
 *
 * Read the way 114's SQL reads it, so the list and the database agree on any document:
 * `b->>'singleCheck'` is the text 'true' for the JSON boolean and for the string "true" alike.
 * (A published document holds only the boolean: the schema refuses anything else.) A document
 * that is not an array, or has no such block, is not one.
 */
export function isExerciseTake(document: unknown, blockId: string): boolean {
  if (!Array.isArray(document)) return false;
  for (const b of document) {
    if (typeof b !== "object" || b === null) continue;
    const block = b as Record<string, unknown>;
    if (block.id === blockId) return block.kind === "task" && block.type === "voice" && (block.singleCheck === true || block.singleCheck === "true");
  }
  return false;
}
