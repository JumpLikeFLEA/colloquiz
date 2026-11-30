/**
 * AUTH-027 (docs/decisions/0273) — pure helpers for /studio/topics.
 *
 * Who may manage topics, and whether a write succeeds, is decided in SQL
 * (`can_manage_topics()`, the five topic RPCs, 116). What lives here is
 * presentation: the row shape, the code proposed from an English label, the
 * shape and length checks that mirror the SQL CHECKs (so a form can say what is
 * wrong before the round trip), the swapped list `reorder_topics` takes, and
 * the RPCs' error copy.
 */
import { LESSON_SLUG_RE, slugifyLessonTitle } from "../lessonSlug";

export const TOPIC_CODE_MIN = 2;
export const TOPIC_CODE_MAX = 40;
export const TOPIC_LABEL_MAX = 40;

export type TopicRow = {
  code: string;
  labelEn: string;
  labelRu: string;
  position: number;
  /** ISO timestamp when retired; null when active. */
  archivedAt: string | null;
  /** Courses linked to it, drafts included (`topics_admin_list`). */
  courseCount: number;
};

/** One row of `topics_admin_list()` (116), in the app's own field names. */
export function toTopicRow(raw: Record<string, unknown>): TopicRow {
  return {
    code: String(raw.code),
    labelEn: String(raw.label_en ?? ""),
    labelRu: String(raw.label_ru ?? ""),
    position: Number(raw.position ?? 0),
    archivedAt: typeof raw.archived_at === "string" ? raw.archived_at : null,
    courseCount: Number(raw.course_count ?? 0),
  };
}

/**
 * The code to prefill from the English label. `slugifyLessonTitle` falls back
 * to "lesson" for a title with no Latin letters or digits; that is a slug, not
 * a proposal, so an empty label and a label with nothing to slug both give ""
 * and the author types the code by hand.
 */
export function proposeTopicCode(labelEn: string): string {
  const trimmed = labelEn.trim();
  if (trimmed === "") return "";
  const slug = slugifyLessonTitle(trimmed);
  if (slug === "lesson" && !/lesson/i.test(trimmed)) return "";
  return slug.slice(0, TOPIC_CODE_MAX).replace(/-+$/, "");
}

export function isValidTopicCode(code: string): boolean {
  return code.length >= TOPIC_CODE_MIN && code.length <= TOPIC_CODE_MAX && LESSON_SLUG_RE.test(code);
}

/** A label as stored: trimmed, 1–40 characters. Returns the trimmed text, or null when it would be refused. */
export function cleanTopicLabel(label: string): string | null {
  const t = label.trim();
  return t.length >= 1 && t.length <= TOPIC_LABEL_MAX ? t : null;
}

/** What the add form shows under the fields; null when the draft can be sent. */
export function topicDraftProblem(draft: { code: string; labelEn: string; labelRu: string }): string | null {
  if (cleanTopicLabel(draft.labelEn) === null || cleanTopicLabel(draft.labelRu) === null) {
    return `Both labels are needed, up to ${TOPIC_LABEL_MAX} characters each.`;
  }
  if (!isValidTopicCode(draft.code)) {
    return `The code is ${TOPIC_CODE_MIN}–${TOPIC_CODE_MAX} characters: lowercase letters and digits, with single hyphens between.`;
  }
  return null;
}

/**
 * The list `reorder_topics` takes after moving `code` one place: every code,
 * retired ones included, in their current position order. Null when the move
 * is off the end of the active group or the code is unknown or retired. An
 * active topic swaps with its active neighbour, so a retired topic between two
 * active ones keeps its own place.
 */
export function movedCodes(rows: TopicRow[], code: string, direction: "up" | "down"): string[] | null {
  const ordered = [...rows].sort((a, b) => a.position - b.position || a.code.localeCompare(b.code));
  const active = ordered.filter((r) => r.archivedAt === null);
  const i = active.findIndex((r) => r.code === code);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= active.length) return null;
  const a = ordered.findIndex((r) => r.code === active[i].code);
  const b = ordered.findIndex((r) => r.code === active[j].code);
  const codes = ordered.map((r) => r.code);
  [codes[a], codes[b]] = [codes[b], codes[a]];
  return codes;
}

/** Codes the topic RPCs and `set_author_seat_topics` return, with the copy /api/studio/topics sends. */
export const TOPIC_ERRORS: Record<string, string> = {
  forbidden: "You can't manage topics. Ask an admin for the Topics switch on your seat.",
  seat_lapsed: "Your author seat is not active, so Studio is read-only. Ask the admin to extend it.",
  code_invalid: `The code is ${TOPIC_CODE_MIN}–${TOPIC_CODE_MAX} characters: lowercase letters and digits, with single hyphens between.`,
  code_taken: "A topic with that code already exists. It may be retired: look under Retired.",
  label_invalid: `Both labels are needed, up to ${TOPIC_LABEL_MAX} characters each.`,
  topic_not_found: "That topic no longer exists. Reload the page.",
  codes_mismatch: "The list changed while you were reordering. Reload the page and try again.",
  invalid_value: "That is not a valid setting.",
  seat_not_found: "That seat no longer exists.",
};

export function topicErrorMessage(code: string | undefined): string {
  return (code && TOPIC_ERRORS[code]) || "Could not save the topic.";
}
