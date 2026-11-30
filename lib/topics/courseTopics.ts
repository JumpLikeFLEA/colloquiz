/**
 * AUTH-028 (docs/decisions/0274) — pure helpers for tagging a course with topics.
 *
 * Which codes exist, which are retired and what a save keeps is decided in SQL
 * (`_apply_course_topics`, `set_course_topics`, 116). What lives here is
 * presentation and the importer's step over an injected RPC, so both are testable
 * without a database.
 */

export type TopicOption = {
  code: string;
  labelEn: string;
  labelRu: string;
  position: number;
  /** ISO timestamp when retired; null when active. */
  archivedAt: string | null;
};

/** "English · Русский", the label a checkbox carries. */
export function topicOptionLabel(t: Pick<TopicOption, "labelEn" | "labelRu">): string {
  return `${t.labelEn} · ${t.labelRu}`;
}

/**
 * What the course page shows: the active topics in position order with whether
 * the course has each, and the retired topics the course still has (read-only,
 * saving never removes them). A retired topic the course does not have is not
 * shown at all.
 */
export function courseTopicChoices(
  topics: TopicOption[],
  linkedCodes: string[],
): { active: { topic: TopicOption; checked: boolean }[]; retiredLinked: TopicOption[] } {
  const linked = new Set(linkedCodes);
  const ordered = [...topics].sort((a, b) => a.position - b.position || a.code.localeCompare(b.code));
  return {
    active: ordered.filter((t) => t.archivedAt === null).map((topic) => ({ topic, checked: linked.has(topic.code) })),
    retiredLinked: ordered.filter((t) => t.archivedAt !== null && linked.has(t.code)),
  };
}

/** Codes `set_course_topics` can answer, with the copy /api/studio/course-topics sends. */
export const COURSE_TOPIC_ERRORS: Record<string, string> = {
  forbidden: "You can't change this course's topics. If your author seat has ended, Studio is read-only.",
  course_not_found: "That course no longer exists. Reload the page.",
  unknown_topic: "A topic you ticked no longer exists. Reload the page.",
  retired_topic: "A topic you ticked has been retired. Reload the page.",
};

export function courseTopicErrorMessage(code: string | undefined): string {
  return (code && COURSE_TOPIC_ERRORS[code]) || "Could not save the topics.";
}

/** Which of the codes a file names the database cannot use: absent from `topics`, or retired. */
export function unusableTopicCodes(
  codes: string[],
  topics: Pick<TopicOption, "code" | "archivedAt">[],
): { unknown: string[]; retired: string[] } {
  const byCode = new Map(topics.map((t) => [t.code, t]));
  const unknown = codes.filter((c) => !byCode.has(c)).sort();
  const retired = codes.filter((c) => byCode.get(c)?.archivedAt != null).sort();
  return { unknown, retired };
}

/** The importer's message for a refused code, naming every active code so the author can fix the file. */
export function importTopicsMessage(
  problem: { unknown: string[]; retired: string[] },
  activeCodes: string[],
): string {
  const parts: string[] = [];
  if (problem.unknown.length) parts.push(`unknown topic code(s): ${problem.unknown.join(", ")}`);
  if (problem.retired.length) parts.push(`retired topic code(s): ${problem.retired.join(", ")}`);
  return `${parts.join("; ")}. Active codes: ${activeCodes.length ? [...activeCodes].sort().join(", ") : "(none)"}.`;
}

export type ApplyTopicsRpc = (codes: string[]) => Promise<{ ok?: boolean; error?: string; code?: string }>;

export type ImportTopicsOutcome =
  | { status: "untouched" }
  | { status: "applied"; count: number }
  | { status: "failed"; message: string };

/**
 * The importer's topics step. `codes` undefined (the file has no `topics`) leaves the
 * course's links alone and calls nothing; present, even empty, it replaces the links to
 * active topics through `_apply_course_topics` (which keeps links to retired ones). An
 * unknown or retired code fails with the active codes, read through `listActiveCodes`
 * only when needed.
 */
export async function applyImportTopics(
  codes: string[] | undefined,
  apply: ApplyTopicsRpc,
  listActiveCodes: () => Promise<string[]>,
): Promise<ImportTopicsOutcome> {
  if (codes === undefined) return { status: "untouched" };
  const answer = await apply(codes);
  if (answer.ok) return { status: "applied", count: new Set(codes).size };
  if (answer.error === "unknown_topic" || answer.error === "retired_topic") {
    const active = await listActiveCodes();
    const bad = answer.code ? [answer.code] : [];
    const message = importTopicsMessage(
      { unknown: answer.error === "unknown_topic" ? bad : [], retired: answer.error === "retired_topic" ? bad : [] },
      active,
    );
    return { status: "failed", message };
  }
  return { status: "failed", message: `topics could not be applied (${answer.error ?? "no answer"}).` };
}
