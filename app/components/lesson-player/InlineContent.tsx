import type { ReactNode } from "react";
import type { InlineContent, InlineMark, InlineRun } from "@/lib/lessons";
import { LineBreaks } from "./LineBreaks";

/**
 * Renders one authored `InlineContent` field (an ordered run sequence — see
 * lib/lessons/inline.ts) to real DOM structure. Nothing here parses a
 * string: the structural representation is the point, so there is no
 * Markdown/HTML parsing step to get wrong.
 *
 * `english` renders `lang="en"` per PLAY-001's acceptance line. `mark_a`/
 * `mark_b` are distinguished from each other WITHOUT relying on colour alone
 * (PLAY-001 acceptance) — see docs/decisions/0024 for why: mark_a is a solid
 * underline over a tinted background, mark_b a dashed underline over a
 * different tint, so the two remain distinguishable in grayscale. A run may
 * carry marks in combination (an emphasized, highlighted English term), so
 * this wraps a single `<span>` in nested class toggles rather than a
 * `kind`-driven element choice. `data-mark` on that span is what a callout
 * recolours the highlight by (app/globals.css, docs/decisions/0305).
 */

/** What sets the two highlights apart; the shape they share is on the span. */
const HIGHLIGHT_CLASS = {
  mark_a: "bg-brand-subtle border-brand",
  mark_b: "bg-accent border-dashed border-foreground/50",
};

function InlineRunView({ run }: { run: InlineRun }) {
  const has = (mark: InlineMark) => run.marks?.includes(mark);
  const highlight = has("mark_a") ? "mark_a" : has("mark_b") ? "mark_b" : null;
  let node: ReactNode = <LineBreaks text={run.text} />;

  if (has("english")) node = <span lang="en">{node}</span>;
  if (has("emphasis")) node = <em>{node}</em>;
  if (has("strong")) node = <strong className="font-bold">{node}</strong>;
  if (highlight) {
    node = (
      <span data-mark={highlight} className={`border-b-2 rounded-[2px] px-0.5 ${HIGHLIGHT_CLASS[highlight]}`}>
        {node}
      </span>
    );
  }
  return <>{node}</>;
}

export function InlineContentView({ content }: { content: InlineContent }) {
  return (
    <>
      {content.map((run, index) => (
        // Runs are an authored sequence with no id of their own; index is
        // stable because `content` is re-derived fresh on every parse, never
        // reordered in place.
        <InlineRunView key={index} run={run} />
      ))}
    </>
  );
}
