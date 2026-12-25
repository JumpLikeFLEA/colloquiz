import { Fragment, type ReactNode } from "react";

/**
 * A copy line with element slots (a link, the email), as React children (docs/decisions/0365).
 *
 * Each text piece's leading and trailing space become text nodes of their own. That is the shape
 * the hand-written JSX had ("…agree to the", " ", <Link/>, " ", "and", " ", <Link/>, "."), and
 * the server render puts a `<!-- -->` between every two adjacent text nodes, so the plain /login
 * and /signup form panel stays byte-identical to what it was before the copy moved (0365
 * Acceptance 13). A placeholder `slots` has no node for renders nothing.
 *
 * It splits the line itself rather than through `lib/alliengll/templateParts`: sharing that
 * module with the lesson's sign-up offer cost /login 122 B on the local stack (0365, "Budget").
 */
export function templateNodes(template: string, slots: Readonly<Record<string, ReactNode>>): ReactNode {
  const nodes: ReactNode[] = [];
  // Split on the placeholders: odd pieces are slot names, even pieces text.
  template.split(/\{(\w+)\}/).forEach((piece, i) => {
    if (i % 2) {
      nodes.push(slots[piece] ?? null);
      return;
    }
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(piece)!;
    if (m[1]) nodes.push(m[1]);
    if (m[2]) nodes.push(m[2]);
    if (m[3]) nodes.push(m[3]);
  });
  return nodes.map((node, i) => <Fragment key={i}>{node}</Fragment>);
}
