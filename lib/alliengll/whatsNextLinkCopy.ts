/**
 * PROG-028 (docs/decisions/0354 Decision 2) — the course-complete card's link to the What's next
 * page. In English; the Russian is ./whatsNextLinkCopyRu.ts (docs/decisions/0364). Its own
 * module, as notebookLinkCopy.ts is, so it ships only in the card's lazy chunk
 * (CourseAwareCompletion), never in a lesson's first load.
 */
export const whatsNextLinkCopy = { label: "What's next?" } as const;
