// U+2018/U+2019/U+02BC — the "smart quote" substitutions an autocorrect
// keyboard (English or Russian layout) makes for a straight apostrophe. See
// docs/decisions/0014-slots-normalization.md for why only these three.
const CURLY_APOSTROPHES = /[‘’ʼ]/g;
const TRAILING_PUNCTUATION = /[.,!?;:]+$/;

/** The comparison key for a typed answer — see docs/decisions/0014. Applied
 * to both the learner's response and every authored accepted answer. */
export function normalizeSlotAnswer(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(CURLY_APOSTROPHES, "'")
    .replace(TRAILING_PUNCTUATION, "")
    .trim()
    .toLowerCase();
}
