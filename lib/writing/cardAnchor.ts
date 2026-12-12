/**
 * The fragment id of a writing task's card (WRITE-010, docs/decisions/0313): the AI check's
 * sign-in link returns the learner to it. Kept beside the writing modules, which are all the card
 * and the check need, rather than in lib/lessonPlayer/anchors.ts with the lesson's own anchors.
 */
export function writingAnchorId(blockId: string): string {
  return `writing-card-${blockId}`;
}
