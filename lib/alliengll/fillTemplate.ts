/**
 * The lesson chrome's templates (docs/decisions/0364): a string with `{name}` placeholders, so a
 * Russian line can put the number or the link where Russian needs it ("Осталось {items}" against
 * "{items} left"). The lesson page passes its Russian strings to the browser as plain JSON, which
 * cannot carry a function, so the copy modules that had `(n) => ...` hold templates instead and
 * the client fills them.
 *
 * Pure and dependency-free: a Client Component imports it beside the strings it fills.
 */

/** `template` with each `{name}` that `vars` has replaced; an unknown `{name}` is left as written. */
export function fillTemplate(template: string, vars: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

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
