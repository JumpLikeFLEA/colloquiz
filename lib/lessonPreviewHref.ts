/**
 * docs/decisions/0276 — the author's preview of one lesson version, on the
 * learner's surface (app/(english)/preview/lessons/[lessonId]). One builder,
 * so the editor's Preview button and Studio's old preview URL, which now
 * redirects, can't drift apart.
 */
export function lessonPreviewHref(lessonId: string, versionId: string): string {
  return `/preview/lessons/${encodeURIComponent(lessonId)}?${new URLSearchParams({ version: versionId }).toString()}`;
}
