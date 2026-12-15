/**
 * docs/decisions/0276 — the author's preview of one lesson version, on the
 * learner's surface (app/(english)/preview/lessons/[lessonId]). One builder,
 * so the editor's Preview button and Studio's old preview URL, which now
 * redirects, can't drift apart.
 */
export function lessonPreviewHref(lessonId: string, versionId: string): string {
  return `/preview/lessons/${encodeURIComponent(lessonId)}?${new URLSearchParams({ version: versionId }).toString()}`;
}

/**
 * AUTH-029 (docs/decisions/0324) — what a visitor who isn't signed in sees on
 * this lesson (app/(english)/preview/lessons/[lessonId]/visitor). The course
 * editor's eye links and Studio's old Visitor view URL, which now redirects,
 * both use it.
 */
export function lessonVisitorViewHref(lessonId: string): string {
  return `/preview/lessons/${encodeURIComponent(lessonId)}/visitor`;
}
