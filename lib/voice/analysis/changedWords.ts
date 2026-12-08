/**
 * Which words of a correction differ from what the learner said, for the "One thing to fix" card
 * (VOICE-023, docs/decisions/0302). A longest-common-subsequence over words, ignoring case and
 * punctuation. The runs always join back into the correction. When the two share no word at all
 * nothing is marked: a full rewrite highlighted end to end points at nothing.
 */
export type CorrectionRun = { text: string; changed: boolean };

const key = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "").replace(/’/g, "'");

export function changedWords(quote: string, correction: string): CorrectionRun[] {
  const said = quote.split(/\s+/).map(key).filter(Boolean);
  // Odd positions are the whitespace between words, kept so the text joins back exactly.
  const parts = correction.split(/(\s+)/);
  const words = parts.map((p, i) => ({ i, k: i % 2 === 0 ? key(p) : "" })).filter((w) => w.k);

  const len = Array.from({ length: said.length + 1 }, () => new Array<number>(words.length + 1).fill(0));
  for (let s = said.length - 1; s >= 0; s--) {
    for (let w = words.length - 1; w >= 0; w--) {
      len[s][w] = said[s] === words[w].k ? len[s + 1][w + 1] + 1 : Math.max(len[s + 1][w], len[s][w + 1]);
    }
  }
  if (len[0][0] === 0) return correction ? [{ text: correction, changed: false }] : [];

  const kept = new Set<number>();
  for (let s = 0, w = 0; s < said.length && w < words.length; ) {
    if (said[s] === words[w].k) {
      kept.add(words[w].i);
      s++;
      w++;
    } else if (len[s + 1][w] >= len[s][w + 1]) s++;
    else w++;
  }

  const changed = new Set(words.filter((w) => !kept.has(w.i)).map((w) => w.i));
  const out: CorrectionRun[] = [];
  parts.forEach((text, i) => {
    if (!text) return;
    // A space between two changed words belongs to the same run.
    const isChanged = i % 2 === 0 ? changed.has(i) : changed.has(i - 1) && changed.has(i + 1);
    const last = out[out.length - 1];
    if (last && last.changed === isChanged) last.text += text;
    else out.push({ text, changed: isChanged });
  });
  return out;
}
