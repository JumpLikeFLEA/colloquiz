/**
 * PROG-028 (docs/decisions/0354 Decision 2) — the course-complete card's link to the What's next
 * page. English, like the rest of the lesson chrome (docs/decisions/0080 Decision 5). Its own
 * module, as notebookLinkCopy.ts is, so it ships only in the card's lazy chunk
 * (CourseAwareCompletion), never in a lesson's first load.
 */
export const whatsNextLinkCopy = { label: "What's next?" } as const;
