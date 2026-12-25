/**
 * Keep Talking's bonus words (docs/decisions/0366): up to 50 of the learner's Vocabulary phrases,
 * drawn on the server, and 3 of them per question on the client. In this run they are an invitation
 * only: they never light up and are not counted. Pure, with the random source injected.
 */

/** How many phrases the page hands the player, and how many each question shows. */
export const BONUS_POOL = 50;
export const BONUS_PER_QUESTION = 3;

const CYRILLIC = /[Ѐ-ӿ]/;

/** Fisher-Yates over a copy. */
export function shuffled<T>(xs: readonly T[], random: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The pool: phrases inside the word rule (`fitsRule`) with no Cyrillic, distinct, up to 50 at random. */
export function bonusPool(words: readonly { phrase: string; fitsRule: boolean }[], random: () => number): string[] {
  const seen = new Set<string>();
  const ok: string[] = [];
  for (const w of words) {
    const phrase = w.phrase.trim();
    const key = phrase.toLowerCase();
    if (!w.fitsRule || phrase === "" || CYRILLIC.test(phrase) || seen.has(key)) continue;
    seen.add(key);
    ok.push(phrase);
  }
  return shuffled(ok, random).slice(0, BONUS_POOL);
}

/** One question's words: 3 at random, or all of them when there are fewer. */
export function drawWords(pool: readonly string[], random: () => number): string[] {
  return shuffled(pool, random).slice(0, BONUS_PER_QUESTION);
}
