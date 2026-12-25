import type { ReactNode } from "react";
import { Check } from "lucide-react";
import type { HeadingBlock } from "@/lib/lessons/chapterGroups";
import { chapterAnchorId } from "@/lib/lessonPlayer/anchors";
import { alliengllCopy } from "@/lib/alliengll/copy";
import { useLessonCopy } from "./LessonCopyContext";
import { HeadingBlockView } from "./blocks/HeadingBlock";
import { LESSON_GAP_CLASS, READING_WIDTH_CLASS } from "./columnLayout";

/**
 * A level-1 heading and the blocks under it, as one native `<details>`
 * (docs/decisions/0264): the learner folds away a chapter they are done with
 * by tapping its heading. Open on every load and nothing stored, the 0220
 * table precedent. No JS of ours toggles it.
 *
 * The body is an inner div, not the `<details>` itself: `display: flex` on a
 * `<details>` is not honoured by every engine, and the body needs the
 * column's own flex and gap so its blocks space as they do outside a chapter.
 * `data-chapter` is what `openChaptersAround` looks for. The summary carries
 * the anchor id, so a link to the chapter scrolls to something visible even
 * while it is closed.
 *
 * `total` is practice blocks in the chapter, `answered` how many have an
 * answer (this visit or earlier, as the strip counts them). A chapter with no
 * exercises shows no count.
 */
export function ChapterSection({
  heading,
  answered,
  total,
  children,
}: {
  heading: HeadingBlock;
  answered: number;
  total: number;
  children: ReactNode;
}) {
  const c = useLessonCopy("player", alliengllCopy.player);
  const allAnswered = total > 0 && answered === total;
  return (
    <details open data-chapter={heading.id} className="w-full">
      <summary
        id={chapterAnchorId(heading.id)}
        title={c.chapterToggle}
        className={`${READING_WIDTH_CLASS} group flex min-h-11 scroll-mt-20 cursor-pointer list-none items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand [&::-webkit-details-marker]:hidden`}
      >
        <span
          aria-hidden="true"
          className="w-5 flex-none text-xs text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        >
          ▼
        </span>
        <span className="min-w-0 flex-1 lg:text-center">
          <HeadingBlockView block={heading} />
        </span>
        <span className="flex w-12 flex-none justify-end text-xs tabular-nums text-muted-foreground lg:w-14">
          {allAnswered ? (
            <span className="inline-flex items-center gap-1 text-success">
              <Check className="size-3.5" aria-hidden="true" />
              <span className="sr-only">{c.chapterAllAnswered}</span>
            </span>
          ) : total > 0 ? (
            <span>
              {answered}/{total}
              <span className="sr-only"> {c.chapterAnswered}</span>
            </span>
          ) : null}
        </span>
      </summary>
      <div className={`mt-4 flex flex-col ${LESSON_GAP_CLASS}`}>{children}</div>
    </details>
  );
}
