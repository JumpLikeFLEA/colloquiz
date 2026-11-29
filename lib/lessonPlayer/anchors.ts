/** The fragment id of a practice block's card, so the completion review can
 * link back to it (PLAY-016). Block ids are authored slugs; prefixed so they
 * can't collide with other ids on the page. */
export function exerciseAnchorId(blockId: string): string {
  return `exercise-${blockId}`;
}

/** The fragment id of a chapter's summary row (docs/decisions/0264); the
 * lesson sidebar's contents panel links to it. */
export function chapterAnchorId(headingId: string): string {
  return `chapter-${headingId}`;
}

/** Opens every collapsed chapter around the element `id`, so a link into a
 * closed chapter lands on something visible. Run from a link's `onClick`,
 * before the browser follows the fragment. Browsers also open a closed
 * `<details>` for a fragment or find-in-page on their own; this is the
 * explicit path, not a reliance on that (0264). */
export function openChaptersAround(id: string): void {
  const el = typeof document === "undefined" ? null : document.getElementById(id);
  for (let d = el?.closest("details"); d; d = d.parentElement?.closest("details") ?? null) {
    if (d.hasAttribute("data-chapter") && !d.open) d.open = true;
  }
}

/** The fragment id of a voice task's card (VOICE-018): the sign-in link returns the learner to it. */
export function voiceAnchorId(blockId: string): string {
  return `voice-${blockId}`;
}
