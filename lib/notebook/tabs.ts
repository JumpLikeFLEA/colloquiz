/**
 * VOC-006 (docs/decisions/0340): the notebook has two parts, Fixes and Vocabulary (0331 input 2).
 * Vocabulary is the default, because every lesson link points at it.
 */
export const NOTEBOOK_TABS = ["fixes", "vocabulary"] as const;
export type NotebookTab = (typeof NOTEBOOK_TABS)[number];

/**
 * `?tab=`, allow-listed: `fixes` is Fixes, anything else is Vocabulary. That includes the retired
 * `phrases` and `to-try`, so an old link or bookmark lands on the part that replaced them.
 */
export function parseTab(raw: unknown): NotebookTab {
  return raw === "fixes" ? "fixes" : "vocabulary";
}
