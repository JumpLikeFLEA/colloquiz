/**
 * A lesson chrome template cut at its `{name}` placeholders (docs/decisions/0364), for a line whose
 * slots are elements, and the list of its placeholders. Beside ./fillTemplate.ts rather than in it,
 * so the lesson's first load, which only fills strings, does not carry these: RegistrationOffer's
 * lazy chunk and Server Components use them.
 */

/** One piece of a split template: literal text, or the name of a placeholder. */
export type TemplatePart = { text: string } | { slot: string };

/**
 * `template` cut at its placeholders, for a line whose slots are elements (a link, a date):
 * "I agree to the {terms} and {privacy}" is text, slot `terms`, text, slot `privacy`. Empty text
 * between two slots is dropped. A caller maps each slot to its node.
 */
export function templateParts(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let last = 0;
  for (const m of template.matchAll(/\{(\w+)\}/g)) {
    if (m.index > last) parts.push({ text: template.slice(last, m.index) });
    parts.push({ slot: m[1] });
    last = m.index + m[0].length;
  }
  if (last < template.length) parts.push({ text: template.slice(last) });
  return parts;
}

/** Every placeholder name in `template`, in order, without repeats. */
export function templateSlots(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))];
}
