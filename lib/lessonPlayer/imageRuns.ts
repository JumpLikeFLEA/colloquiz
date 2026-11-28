import type { ImageBlockSchema, LessonBlock } from "../lessons";
import type { z } from "zod";

export type ImageBlock = z.infer<typeof ImageBlockSchema>;

/** One entry of the player's block list: a block drawn on its own, or a run of
 * two or more image blocks drawn as one carousel (docs/decisions/0260). */
export type RenderEntry<B> = { kind: "block"; block: B } | { kind: "carousel"; id: string; images: ImageBlock[] };

function isImage(block: { kind: string; type?: string }): block is ImageBlock {
  return block.kind === "theory" && block.type === "image";
}

/**
 * docs/decisions/0260: image blocks that follow one another with nothing
 * between them are one carousel, in document order. A single image stays a
 * block of its own. Render-time only: the stored document keeps one block per
 * image, so storage, duplicate, the teaser and the importer are unchanged. The
 * carousel's id is its first image's, so a React key stays stable while the
 * author appends images after it.
 */
export function groupImageRuns<B extends Pick<LessonBlock, "kind"> & { type?: string; id: string }>(
  blocks: readonly B[],
): RenderEntry<B>[] {
  const entries: RenderEntry<B>[] = [];
  let run: ImageBlock[] = [];
  const flush = () => {
    if (run.length === 1) entries.push({ kind: "block", block: run[0] as unknown as B });
    else if (run.length > 1) entries.push({ kind: "carousel", id: run[0].id, images: run });
    run = [];
  };
  for (const block of blocks) {
    if (isImage(block)) {
      run.push(block);
      continue;
    }
    flush();
    entries.push({ kind: "block", block });
  }
  flush();
  return entries;
}
