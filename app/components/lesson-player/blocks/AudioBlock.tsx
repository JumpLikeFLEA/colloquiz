import type { z } from "zod";
import { Check } from "lucide-react";
import type { AudioBlockSchema } from "@/lib/lessons";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "../LessonCopyContext";
import { InlineContentView } from "../InlineContent";

/** A lesson's sound clip (docs/decisions/0217): the browser's own controls.
 * `preload="none"`: a lesson can hold a clip per line, and a phone should
 * fetch only the ones the learner plays.
 *
 * PLAY-027 (docs/decisions/0310 Decisions 1 and 8, 0312): given
 * `onListened`, the clip's first `play` loads `listenOnPlay.ts`, which
 * watches it and reports once when it counts as listened, and stores the
 * listen when given `save` (the version and whether the learner is signed
 * in; the preview passes none). Everything it needs comes in as arguments, so
 * that chunk shares no module with the lesson's entry chunk. A "Listened"
 * line shows under the clip once `listened`. Without `onListened` it attaches
 * no handler. */
export function AudioBlockView({
  block,
  listened = false,
  onListened,
  save,
}: {
  block: z.infer<typeof AudioBlockSchema>;
  listened?: boolean;
  onListened?: () => void;
  save?: { versionId: string; signedIn: boolean };
}) {
  const player = useLessonCopy("player", alliengllCopy.player);
  return (
    <figure className="space-y-1">
      <audio
        controls
        preload="none"
        src={block.url}
        className="w-full"
        onPlay={
          onListened && !listened
            ? (e) => {
                const audio = e.currentTarget;
                void import("@/lib/lessonPlayer/listenOnPlay").then((m) =>
                  m.watchListen(audio, () => {
                    onListened();
                    if (save) void m.saveListen(save.versionId, block.id, save.signedIn);
                  }),
                );
              }
            : undefined
        }
      />
      {block.caption && (
        <figcaption className="text-xs text-muted-foreground">
          <InlineContentView content={block.caption} />
        </figcaption>
      )}
      {listened && (
        <p data-listened className="inline-flex items-center gap-1 text-xs font-medium text-success">
          <Check className="size-3.5" aria-hidden="true" />
          {player.listened}
        </p>
      )}
    </figure>
  );
}
