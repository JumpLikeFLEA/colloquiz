import type { ComponentType } from "react";
import { alliengllCopy } from "@/lib/alliengll/copy";
import type { ImageBlock } from "@/lib/lessonPlayer/imageRuns";
import { ImageBlockView } from "./ImageBlock";

export type CarouselStepProps = { direction: "previous" | "next" };

/**
 * docs/decisions/0260: two or more adjacent image blocks, shown one at a time.
 * The track scrolls sideways and snaps per slide, so a phone swipes with no
 * JS, and every slide carries its own "2 / 5" badge, so the number is right
 * before (and without) hydration. Each image keeps its own size and caption;
 * the track is as tall as its tallest slide, so swiping never moves the page.
 *
 * No "use client" here on purpose: the sign-in teaser (a Server Component)
 * renders this without arrows, and importing a client module there would make
 * a new client entry on the lesson route (docs/decisions/0104 Decision 2). The
 * player passes `StepButton` (CarouselStepButton.tsx), which draws the arrows
 * from `sm` up; without it the track keeps its scrollbar as the mouse's way
 * through.
 */
export function ImageCarouselView({
  images,
  StepButton,
  label = alliengllCopy.theory.carouselLabel,
}: {
  images: ImageBlock[];
  StepButton?: ComponentType<CarouselStepProps>;
  /** The region's name in the page's language (docs/decisions/0364): the player passes its
   * context's, the sign-in teaser its server's; English by default. */
  label?: string;
}) {
  const total = images.length;
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      className={`flex snap-x snap-mandatory items-start overflow-x-auto overscroll-x-contain rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand ${
        StepButton ? "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden" : ""
      }`}
    >
      {images.map((image, index) => (
        <div
          key={image.id}
          data-carousel-slide=""
          role="group"
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${total}`}
          className="w-full shrink-0 snap-start"
        >
          <ImageBlockView
            block={image}
            overlay={
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-2 rounded-full border-2 border-ink bg-card px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground"
                >
                  {index + 1} / {total}
                </span>
                {StepButton && index > 0 && <StepButton direction="previous" />}
                {StepButton && index < total - 1 && <StepButton direction="next" />}
              </>
            }
          />
        </div>
      ))}
    </div>
  );
}
