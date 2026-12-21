import type { NotebookTab } from "./tabs";

export const NOTEBOOK_PATH = "/my/notebook";

/**
 * The page with a tab, a course and, for Vocabulary, a page cursor (`?before=`, VOC-006) chosen.
 * Defaults (Vocabulary, All courses, the newest words) are left out of the URL.
 */
export function notebookHref(tab: NotebookTab, courseId: string | null, before: string | null = null): string {
  const params = new URLSearchParams();
  if (tab !== "vocabulary") params.set("tab", tab);
  if (courseId !== null) params.set("course", courseId);
  if (before !== null && tab === "vocabulary") params.set("before", before);
  const query = params.toString();
  return query ? `${NOTEBOOK_PATH}?${query}` : NOTEBOOK_PATH;
}
