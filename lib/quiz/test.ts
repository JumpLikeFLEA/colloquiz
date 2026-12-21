import { normalizeSlotAnswer } from "../items/normalizeSlotAnswer";
import { seedHash, seededOrder } from "./study";

/**
 * VOC-009 (docs/decisions/0343, rules from 0336) — the Test, pure. Ten questions at most from the
 * learner's own words, three kinds: pick the translation (both directions), type the English (a gap
 * in the word's saved sentence, or the Russian as a prompt when the sentence cannot take a gap) and
 * true or false. Every choice is a seeded sort or a seeded parity (0007), so a seed gives the same
 * test; nothing here reads or writes a box, and nothing is stored.
 */
export type TestWord = { id: string; phrase: string; translation: string; context: string | null };

export const TEST_SIZE = 10;

export type PickQuestion = {
  kind: "pick";
  id: string;
  /** `en_ru` shows the phrase and offers translations; `ru_en` shows the translation and offers phrases. */
  direction: "en_ru" | "ru_en";
  prompt: string;
  options: string[];
  answer: string;
};
export type GapQuestion = { kind: "gap"; id: string; before: string; after: string; hint: string; answer: string };
export type TypeQuestion = { kind: "type"; id: string; prompt: string; answer: string };
export type TrueFalseQuestion = { kind: "tf"; id: string; phrase: string; shown: string; truth: boolean; translation: string };
export type TestQuestion = PickQuestion | GapQuestion | TypeQuestion | TrueFalseQuestion;

/** The mix for n questions (0336 section 1): true or false k, typing k, pick the rest, k = floor(n / 3). */
export function testMix(n: number): { pick: number; type: number; tf: number } {
  const k = Math.floor(n / 3);
  return { pick: n - 2 * k, type: k, tf: k };
}

const LETTER_DIGIT_APOSTROPHE = /[\p{L}\p{N}']/u;

/** `_vocab_fold` (migration 136): lowercase, U+2018, U+2019 and U+02BC to a straight apostrophe. */
const fold = (s: string): string => s.toLowerCase().replace(/[‘’ʼ]/g, "'");

/** `_vocab_phrase_key` (migration 136): folded, with the ends trimmed of the spaces SQL trims. */
const phraseKey = (s: string): string => fold(s).replace(/^[ \t\n\v\f\r ]+|[ \t\n\v\f\r ]+$/g, "");

/**
 * The sentence split around the phrase, or null when it cannot take a gap (0336, "Gap fallback
 * rules"): the folded sentence holds the phrase_key exactly once, with no letter, digit or
 * apostrophe either side of it. No inflection, no lemmatising. Folding must keep the length so the
 * index applies to the sentence as saved.
 */
export function gapSplit(context: string | null, phrase: string): { before: string; after: string } | null {
  if (context === null) return null;
  const sentence = fold(context);
  const key = phraseKey(phrase);
  if (key === "" || sentence.length !== context.length) return null;
  const first = sentence.indexOf(key);
  if (first === -1 || sentence.indexOf(key, first + 1) !== -1) return null;
  const end = first + key.length;
  if (first > 0 && LETTER_DIGIT_APOSTROPHE.test(sentence[first - 1])) return null;
  if (end < sentence.length && LETTER_DIGIT_APOSTROPHE.test(sentence[end])) return null;
  return { before: context.slice(0, first), after: context.slice(end) };
}

/**
 * The words a test draws from, one per distinct translation (`normalizeSlotAnswer`, the comparison
 * 0336 uses for distractors), the first in the given order keeping it. The distractors are drawn
 * from this same pool, so a wrong option can never equal the right answer's translation.
 */
export function testPool(words: readonly TestWord[]): TestWord[] {
  const seen = new Set<string>();
  return words.filter((w) => {
    const key = normalizeSlotAnswer(w.translation);
    if (key === "" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const parity = (seed: string): boolean => seedHash(seed) % 2 === 0;

/** Builds the test: the same questions in the same order for the same words and seed. */
export function buildTest(words: readonly TestWord[], seed: string): TestQuestion[] {
  const pool = testPool(words);
  const n = Math.min(TEST_SIZE, pool.length);
  const mix = testMix(n);
  const chosen = seededOrder(pool, `${seed}:choose`).slice(0, n);

  // Typing goes to gap-eligible words first, in seeded order; only then to the rest.
  const gaps = new Map(chosen.flatMap((w) => { const g = gapSplit(w.context, w.phrase); return g ? [[w.id, g] as const] : []; }));
  const typing = [...chosen.filter((w) => gaps.has(w.id)), ...chosen.filter((w) => !gaps.has(w.id))].slice(0, mix.type);
  const typingIds = new Set(typing.map((w) => w.id));
  const rest = chosen.filter((w) => !typingIds.has(w.id));
  const tfWords = rest.slice(0, mix.tf);
  const pickWords = rest.slice(mix.tf);

  const questions: TestQuestion[] = [];

  for (const w of typing) {
    const g = gaps.get(w.id);
    questions.push(g ? { kind: "gap", id: `gap:${w.id}`, before: g.before, after: g.after, hint: w.translation, answer: w.phrase } : { kind: "type", id: `type:${w.id}`, prompt: w.translation, answer: w.phrase });
  }

  // Of k statements floor(k / 2) or ceil(k / 2) are false, the seed picking which when k is odd.
  const falseCount = Math.floor(mix.tf / 2) + (mix.tf % 2 === 1 && parity(`${seed}:tf-odd`) ? 1 : 0);
  seededOrder(tfWords, `${seed}:tf`).forEach((w, i) => {
    const isFalse = i < falseCount;
    const others = seededOrder(pool.filter((o) => o.id !== w.id), `${seed}:tf-other:${w.id}`);
    const wrong = others.find((o) => normalizeSlotAnswer(o.translation) !== normalizeSlotAnswer(w.translation));
    const shown = isFalse && wrong ? wrong.translation : w.translation;
    questions.push({ kind: "tf", id: `tf:${w.id}`, phrase: w.phrase, shown, truth: shown === w.translation, translation: w.translation });
  });

  // Pick questions split the directions as evenly as the count allows; the seed decides who gets the extra.
  const enRuCount = Math.floor(pickWords.length / 2) + (pickWords.length % 2 === 1 && parity(`${seed}:pick-odd`) ? 1 : 0);
  seededOrder(pickWords, `${seed}:pick`).forEach((w, i) => {
    const direction = i < enRuCount ? "en_ru" : "ru_en";
    const answer = direction === "en_ru" ? w.translation : w.phrase;
    const text = (o: TestWord) => (direction === "en_ru" ? o.translation : o.phrase);
    const wrong = seededOrder(pool.filter((o) => o.id !== w.id), `${seed}:opts:${w.id}`).slice(0, 3);
    const options = seededOrder([{ id: "right", t: answer }, ...wrong.map((o) => ({ id: o.id, t: text(o) }))], `${seed}:optorder:${w.id}`).map((o) => o.t);
    questions.push({ kind: "pick", id: `pick:${w.id}`, direction, prompt: direction === "en_ru" ? w.phrase : w.translation, options, answer });
  });

  return seededOrder(questions, `${seed}:order`);
}

/** Whether a typed answer is right: the slots normalisation (0014, 0015) on both sides. Russian is never typed. */
export const typedIsRight = (typed: string, answer: string): boolean => normalizeSlotAnswer(typed) !== "" && normalizeSlotAnswer(typed) === normalizeSlotAnswer(answer);
