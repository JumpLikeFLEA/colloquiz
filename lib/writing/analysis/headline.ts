import type { Span, StoredWritingCheck } from "./schema";

/**
 * Which fixed headline a finished AI check on writing opens with (WRITE-012, check-v3, owner
 * 2026-12-22, docs/decisions/0313). The model writes no headline: it is chosen here from stored
 * fields only, so a result stored before check-v3 gets the new headlines too. The strings are in
 * lib/alliengll/writingCopy.ts, three variants per kind.
 *
 * - `partly` and `offTask` come from `taskFit`.
 * - An on-task text is `noErrors` or `oneError` only when its promise holds for the whole text: the
 *   listed corrections, applied to the checked text by their spans, give `improved` (compared by
 *   `matchKey`). The check also fixes spelling in `improved` without listing it, and validate.ts
 *   drops an error it cannot quote; either way the two differ, a "silent fix", and the text is
 *   `hasErrors`. An empty `improved` is treated the same.
 * - Two or more listed errors: `hasErrors`.
 *
 * The variant is a stable hash of the check id, so a reload and Studio draw the same line; never
 * random, never the clock. `hasErrors` with fewer than two listed errors is always variant 0, the
 * one line that promises no list ("Now let's polish the language"): the others say "Here's what to
 * fix" or "a few details" over a card that lists none or one.
 */

export const HEADLINE_KINDS = ["noErrors", "oneError", "hasErrors", "partly", "offTask"] as const;
export type HeadlineKind = (typeof HEADLINE_KINDS)[number];
export type HeadlineVariant = 0 | 1 | 2;
export type WritingHeadline = { kind: HeadlineKind; variant: HeadlineVariant };

/** FNV-1a (32-bit) over the id's UTF-16 code units, mod 3. */
export function variantOf(id: string): HeadlineVariant {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h % 3) as HeadlineVariant;
}

/**
 * The text as compared: case, whitespace and punctuation ignored, apostrophes kept (curly and
 * straight alike), so "dont" and "don't" differ. Punctuation becomes a space, never nothing, so
 * "icecream" and "ice cream" differ too.
 */
export function matchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The checked text with each listed correction put in its span; null when two spans overlap or one is out of range. */
export function correctedText(body: string, errors: readonly { span: Span; correction: string }[]): string | null {
  const sorted = [...errors].sort((a, b) => a.span.start - b.span.start);
  let out = "";
  let at = 0;
  for (const e of sorted) {
    const { start, end } = e.span;
    if (start < at || end > body.length || start >= end) return null;
    out += body.slice(at, start) + e.correction;
    at = end;
  }
  return out + body.slice(at);
}

/** True when `improved` holds a change that no listed error explains, or is empty. */
export function hasSilentFix(body: string, r: Pick<StoredWritingCheck, "errors" | "improved">): boolean {
  if (!r.improved.trim()) return true;
  const corrected = correctedText(body, r.errors);
  return corrected === null || matchKey(corrected) !== matchKey(r.improved);
}

export function writingHeadline(
  body: string,
  r: Pick<StoredWritingCheck, "taskFit" | "errors" | "improved">,
  checkId: string,
): WritingHeadline {
  const variant = variantOf(checkId);
  if (r.taskFit === "off_task") return { kind: "offTask", variant };
  if (r.taskFit === "partly") return { kind: "partly", variant };
  if (r.errors.length >= 2) return { kind: "hasErrors", variant };
  if (hasSilentFix(body, r)) return { kind: "hasErrors", variant: 0 };
  return { kind: r.errors.length === 0 ? "noErrors" : "oneError", variant };
}
