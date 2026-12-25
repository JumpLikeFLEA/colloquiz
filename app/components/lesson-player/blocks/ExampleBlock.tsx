import type { z } from "zod";
import type { ExampleBlockSchema } from "@/lib/lessons";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { THEORY_BODY_TEXT_CLASS } from "../columnLayout";
import { InlineContentView } from "../InlineContent";

/** `defaultLabel` is the page's word for "Example" (docs/decisions/0364): a Server Component here,
 * so the caller passes it (the player from its context, the sign-in teaser from the server). */
export function ExampleBlockView({
  block,
  defaultLabel = alliengllCopy.theory.exampleLabel,
}: {
  block: z.infer<typeof ExampleBlockSchema>;
  defaultLabel?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted px-3 py-2">
      <p className="text-xs font-medium text-muted-foreground mb-1">{block.label ?? defaultLabel}</p>
      <p className={`text-foreground ${THEORY_BODY_TEXT_CLASS}`}>
        <InlineContentView content={block.text} />
      </p>
    </div>
  );
}
