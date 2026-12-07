/**
 * The levels a course may declare (docs/decisions/0022 Decision 5,
 * `courses.level`): the six CEFR levels plus B1+, between B1 and B2
 * (docs/decisions/0294). Mirrors the `courses_level_check` CHECK constraint,
 * last redefined by migration 122 — keep the two in step; this list has no
 * authority of its own over what the database accepts, it only needs to agree
 * with it. Ascending order: the catalogue's level chips follow it.
 */
export const CEFR_LEVELS = ["A1", "A2", "B1", "B1+", "B2", "C1", "C2"] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];
