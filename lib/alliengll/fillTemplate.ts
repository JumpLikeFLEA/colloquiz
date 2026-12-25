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
