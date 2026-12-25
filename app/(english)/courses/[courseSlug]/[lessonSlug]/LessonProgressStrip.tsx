import type { ReactNode } from "react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "@/app/components/lesson-player/LessonCopyContext";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import type { LessonProgress } from "@/app/components/lesson-player/LessonPlayer";

/**
 * The lesson page's sticky progress strip (docs/decisions/0079 D5). It sits
 * directly under the band and sticks to the top for the rest of
 * the lesson. It holds the back arrow, a bar of done steps out of the
 * lesson's total, and "x/y". A step is an exercise answered or, since
 * PLAY-027 (docs/decisions/0310 Decision 6), an audio clip listened. The count stays a count after the last
 * answer (docs/decisions/0297): a score beside a full bar read as progress.
 * The score is the completion card's, under "Your score".
 *
 * It replaces the score banner `LessonPlayer` used to render at the top of
 * its column. That banner appeared at the top of the page while the
 * learner was at the bottom, where they never saw it.
 *
 * Plain CSS `position: sticky`, with no scroll listener and no observer.
 * Its parent (`LessonPageClient`'s wrapper) spans the band and the whole
 * player, so it stays stuck until the lesson ends. It is a sibling of the
 * player's column, never an ancestor of matching's sticky bank (0039
 * Decision 5), and that bank sticks to the bottom, not the top, so the two
 * never meet.
 *
 * Rendered only through `LessonPlayer`'s `renderProgress`, which only
 * the two lesson clients pass (through LessonFrame). The admin preview and the
 * demo get no strip.
 * Without an `action`, not rendered at all for a lesson with no exercises,
 * where there is nothing to count. With one (the signed-in learner's notebook
 * button, PROG-022, docs/decisions/0246 Decision 3), that lesson gets the back
 * link and the action, with no bar and no count. The action carries its own
 * `ml-auto`, so no spacer is needed. The shape is the one 0246 measured in
 * bytes on the anonymous path (+29 B): change it only with a byte figure.
 *
 * docs/decisions/0265: `contents` is the sidebar's phone door, an icon right after the back
 * link, so the action's `ml-auto` still pins the notebook button to the right end. It is shown
 * below `xl` only; from `xl` the sidebar is a rail beside the lesson.
 */
export function LessonProgressStrip({
  progress,
  backLink,
  action,
  contents,
}: {
  progress: LessonProgress;
  backLink: ReactNode;
  action?: ReactNode;
  contents?: ReactNode;
}) {
  const player = useLessonCopy("player", alliengllCopy.player);
  const { answered, total } = progress;
  if (!total && !action && !contents) return null;
  const fill = Math.round((answered / total) * 100);

  return (
    <div className="sticky top-0 z-20 border-b-2 border-ink bg-paper/90 backdrop-blur">
      <div className={`${LESSON_READING_FRAME_CLASS} flex h-12 items-center gap-3`}>
        {backLink}
        {contents}
        {!!total && (
          <>
            <div
              role="progressbar"
              aria-label={player.progressLabel}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={answered}
              className="h-3 flex-1 overflow-hidden rounded-full border-2 border-ink bg-card"
            >
              <div
                className="h-full bg-brand transition-[width] duration-500 motion-reduce:transition-none"
                style={{ width: `${fill}%` }}
              />
            </div>
            <span className="min-w-10 text-right font-display text-xs font-extrabold tabular-nums text-foreground">
              {answered}/{total}
            </span>
          </>
        )}
        {action}
      </div>
    </div>
  );
}
