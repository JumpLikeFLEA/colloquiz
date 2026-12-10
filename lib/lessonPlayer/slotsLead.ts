/**
 * A `slots` exercise draws its instruction in the prompt style, apart from the
 * text with the gaps (docs/decisions/0305); the drag variant puts its word
 * bank between the two. The instruction is not a field of its own: it is the
 * start of the authored prompt, before the first gap.
 *
 * Given the prompt's segments (`splitPromptOnGaps`), the lead is taken from
 * the first segment (the text before the first gap), in this order:
 *   1. the text before its first BLANK line
 *      ("Complete Danny's message to Kai.\n\nKai, where are you? I ___ ...");
 *   2. failing that, the text before its first line break
 *      ("Max and Kate argue. Complete the dialogue.\nMax: ... finds ___.");
 *   3. failing that (no line break before the first gap), no lead.
 * A lead of nothing but whitespace is no lead. The segments come back with the
 * lead and the line break(s) after it removed.
 *
 * Trade-off of rule 2 (docs/decisions/0287): a prompt with no instruction that
 * opens with dialogue ("Max: Hi.\nKate: I ___ ...") gets its first line taken
 * as the lead, so it is drawn as an instruction and the bank sits after it.
 */
export function splitSlotsLead(segments: readonly string[]): { lead: string | null; segments: string[] } {
  const first = segments[0] ?? "";
  const brk = /\n[ \t]*\n/.exec(first) ?? /\n/.exec(first);
  if (!brk) return { lead: null, segments: [...segments] };

  const lead = first.slice(0, brk.index).trimEnd();
  if (lead.trim() === "") return { lead: null, segments: [...segments] };

  const rest = first.slice(brk.index + brk[0].length).replace(/^(?:[ \t]*\n)+/, "");
  return { lead, segments: [rest, ...segments.slice(1)] };
}
