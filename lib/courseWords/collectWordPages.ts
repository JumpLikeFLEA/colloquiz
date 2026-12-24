import type { StudioWord } from "./studioWords";

/**
 * VOC-014 (docs/decisions/0359): every word of a course, read through
 * `studio_course_words_page` (139) one page of 50 at a time, for the "Download CSV" route. No
 * migration and no "all words" function: page 1 says how many pages there are, and the rest are
 * fetched with at most `concurrency` in flight.
 *
 * All or nothing (the 0250 rule: a partial file is worse than none). A refusal on any page is
 * relayed as its code (`forbidden`); a transport error or a reply that is not a page is a
 * failure with no code. Rows are kept in page order, which is the RPC's (phrase_key, id), and a
 * word seen twice (the list changed between two page reads and a row shifted across the
 * boundary) is kept once, where it was first seen.
 */

/** One page call's answer as `fetchWordsPage` gives it: the RPC's JSON, or null for a transport error. */
export type PageAnswer = unknown;

export type CollectedWords = { ok: true; rows: StudioWord[] } | { ok: false; error: string | null };

type Page = { rows: StudioWord[]; pages: number };
type Read = { page: Page } | { error: string | null };

function read(answer: PageAnswer): Read {
  if (typeof answer !== "object" || answer === null) return { error: null };
  const a = answer as { ok?: unknown; error?: unknown; rows?: unknown; pages?: unknown };
  if (a.ok === false) return { error: typeof a.error === "string" ? a.error : null };
  if (a.ok !== true || !Array.isArray(a.rows) || typeof a.pages !== "number" || !Number.isInteger(a.pages) || a.pages < 1) {
    return { error: null };
  }
  if (!a.rows.every((r) => typeof r === "object" && r !== null && typeof (r as { id?: unknown }).id === "string")) {
    return { error: null };
  }
  return { page: { rows: a.rows as StudioWord[], pages: a.pages } };
}

export async function collectWordPages(
  fetchPage: (page: number) => Promise<PageAnswer>,
  concurrency = 4,
): Promise<CollectedWords> {
  const first = read(await fetchPage(1).catch(() => null));
  if ("error" in first) return { ok: false, error: first.error };

  const total = first.page.pages;
  const byPage: StudioWord[][] = [first.page.rows];
  // Shared by the workers: the next page to claim, and the first failure, which stops them all.
  const state: { next: number; failure: { error: string | null } | null } = { next: 2, failure: null };

  async function worker() {
    while (state.failure === null && state.next <= total) {
      const n = state.next++;
      const r = read(await fetchPage(n).catch(() => null));
      if ("error" in r) {
        state.failure ??= { error: r.error };
        return;
      }
      byPage[n - 1] = r.page.rows;
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, total - 1)) }, worker));
  if (state.failure !== null) return { ok: false, error: state.failure.error };

  const seen = new Set<string>();
  const rows: StudioWord[] = [];
  for (const list of byPage) {
    for (const w of list ?? []) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      rows.push(w);
    }
  }
  return { ok: true, rows };
}
