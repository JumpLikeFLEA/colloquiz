import { toCheckView, type WritingCheckView } from "./view";

/**
 * The writing card's reading of the AI check routes (WRITE-010, docs/decisions/0313). Pure and
 * client-safe: the card hands it what fetch returned, and draws what comes back.
 *
 * POST /api/writing/checks answers `{ ok, checkId }` or `{ ok: false, error, checkId?, retryAt? }`
 * (app/api/writing/checks/route.ts, request_writing_check's refusals in migration 129). Only the
 * refusals the card says something specific about are named; anything else is `error`, and the
 * button stays for another try.
 */

export type CheckPostOutcome =
  /** A new check (or a retry of a failed one) was made: poll it. */
  | { kind: "started"; checkId: string }
  /** The task already has a check that is not failed (another tab, a stale page): poll that one. */
  | { kind: "existing"; checkId: string }
  /** Ten checks in a rolling 24 hours; `retryAt` is when the oldest leaves the window. */
  | { kind: "daily_cap"; retryAt: string | null }
  /** WRITING_ANALYSIS_MODE went off after the page was drawn. */
  | { kind: "off" }
  /** The session ended after the page was drawn. */
  | { kind: "signed_out" }
  | { kind: "error" };

const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const nonEmpty = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export function readCheckPost(raw: unknown): CheckPostOutcome {
  const r = obj(raw);
  if (!r) return { kind: "error" };
  if (r.ok === true) {
    const id = nonEmpty(r.checkId);
    return id ? { kind: "started", checkId: id } : { kind: "error" };
  }
  switch (r.error) {
    case "already_checked": {
      const id = nonEmpty(r.checkId);
      return id ? { kind: "existing", checkId: id } : { kind: "error" };
    }
    case "daily_cap": {
      const at = nonEmpty(r.retryAt);
      return { kind: "daily_cap", retryAt: at && !Number.isNaN(Date.parse(at)) ? at : null };
    }
    case "off":
      return { kind: "off" };
    case "unauthenticated":
      return { kind: "signed_out" };
    default:
      return { kind: "error" };
  }
}

/** GET /api/writing/checks/<id>'s `{ ok: true, check }` as a view; anything else is null (a failed poll). */
export function readCheckStatus(raw: unknown): WritingCheckView | null {
  const r = obj(raw);
  if (!r || r.ok !== true) return null;
  const c = obj(r.check);
  // The route sends the view already built; it is read again as a row (a StoredWritingCheck parses
  // as itself), so nothing in the answer is trusted.
  return c ? toCheckView(c) : null;
}

export function isCheckInProgress(view: WritingCheckView): boolean {
  return view.status === "pending" || view.status === "analysing";
}

/** The sign-in link that brings a visitor back to this task's card (writingAnchorId). */
export function checkSignInHref(signInNext: string, anchorId: string): string {
  return `/login?next=${encodeURIComponent(`${signInNext}#${anchorId}`)}`;
}
