/**
 * What a Vocabulary word shows where its ▶ goes (VOC-004, docs/decisions/0350; the VIS-009
 * canvas, 0336):
 *
 * - `play`: it has a clip.
 * - `none`: it fits the word rule and could be voiced but has no clip yet ("No sound yet" in the
 *   notebook row; the Save chip and the Study card show nothing then, owner 2026-12-22 and 0345).
 * - `hidden`: it is never voiced, a long own note or a Russian phrase (0350 "Built"), so neither.
 *
 * Client-safe and dependency-free: the Russian test is the same character range as
 * request.ts's `speakable` and 144's sweep (soundState.test.ts holds them to each other).
 */
export type SoundState = "play" | "none" | "hidden";

const CYRILLIC = /[Ѐ-ӿ]/;

export function soundState(word: { phrase: string; fitsRule: boolean; audioKey: string | null }): SoundState {
  if (word.audioKey) return "play";
  if (!word.fitsRule || word.phrase.trim() === "" || CYRILLIC.test(word.phrase)) return "hidden";
  return "none";
}
