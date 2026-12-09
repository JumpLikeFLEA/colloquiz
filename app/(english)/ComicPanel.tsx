import { Brain } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { landingCopy } from "./landingCopy";
import { DinoArt } from "./DinoArt";
import { StickerFigure } from "./StickerFigure";

/**
 * The landing hero's comic panel and its "10-15 minutes a day" sticker
 * (SHELL-027, docs/decisions/0165), laid out as the owner's mockups draw it
 * (SHELL-032, docs/decisions/0168): one square framed block of four quarters,
 * tilted by 1°, with the violet offset shadow. Left column, the drawings: the
 * dinosaur chattering away on the light violet cell (`bg-brand-subtle`, close to
 * the mockup's sampled cell colour in 0162), and the same one with its mouth
 * shut and an "uhh... um" bubble. Right column, their captions ("English in
 * my head", "English I speak") in bold sans. The round sticker sits over the
 * top right corner. Under the block, the owner's line "it's normal:
 * understanding and speaking are different skills" (SHELL-031, 0167).
 *
 * The drawings are the owner's furry dinosaur (`DinoArt`, docs/decisions/0303),
 * which replaced the outlined pair of 0165. The closed-mouth one brings its own
 * ground shadow.
 *
 * A Server Component with no hooks: page.tsx renders it once per language and
 * the client `LandingContent` picks one, the `account` pattern (0086). The
 * panel itself costs no client JS on `/` (0078), with one exception: the
 * sticker's figure is two vendored react-bits `Counter`s (`StickerFigure`,
 * VIS-004, docs/decisions/0174), so the sticker is no longer server-only
 * (this supersedes 0165 Decision 9 for the sticker).
 */

const CAPTION_CELL_CLASS = "flex items-center p-3 sm:p-5";
const CAPTION_CLASS = "text-base font-bold leading-snug text-foreground sm:text-xl lg:text-2xl";

/**
 * The three "blah" bubbles of the owner's `dino-blah.svg`, as live text: inside the image they
 * would be about 4 px tall on a phone. One SVG over the whole (square) cell, so they grow with it.
 */
function Blahs({ word }: { word: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 160 160" className="absolute inset-0 size-full fill-comic-cell stroke-comic-frame" strokeWidth={1.8}>
      <path d={dot(111, 80, 1.8) + dot(116, 72, 2.6) + dot(111.5, 91, 1.8) + dot(111, 103, 1.8) + dot(116, 110, 2.6)} />
      {[
        { x: 102, y: 44 },
        { x: 116, y: 80 },
        { x: 102, y: 116 },
      ].map(({ x, y }) => (
        <g key={y}>
          <rect x={x} y={y} width="40" height="22" rx="11" />
          <text x={x + 20} y={y + 15.5} textAnchor="middle" stroke="none" className="fill-foreground text-[13px] font-bold">
            {word}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** A small circle as path data, so the bubbles' trail is one element. */
function dot(x: number, y: number, r: number): string {
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

export function ComicPanel({ lang }: { lang: SurfaceLang }) {
  const t = landingCopy[lang].comic;

  return (
    <div data-paper-quiet className="mt-6 lg:mt-0">
      <div className="relative -rotate-1 motion-reduce:rotate-0">
        {/* The quarters' inner lines are each cell's own right/bottom border,
            so the block reads as one frame split in four. */}
        <div className="grid aspect-square grid-cols-2 grid-rows-2 overflow-hidden rounded-md border-2 border-comic-frame bg-comic-cell shadow-[6px_6px_0_0_var(--brand)]">
          <div className="relative border-r-2 border-b-2 border-comic-frame bg-brand-subtle">
            <DinoArt mouth="open" className="absolute bottom-[6%] left-[3%] w-[64%]" />
            <Blahs word={t.blah} />
          </div>
          <div className={`${CAPTION_CELL_CLASS} border-b-2 border-comic-frame`}>
            <p className={CAPTION_CLASS}>{t.head}</p>
          </div>
          <div className="relative flex flex-col items-center justify-end border-r-2 border-comic-frame px-3 pb-3 pt-3 sm:px-5 sm:pb-5">
            <span className="mb-auto self-end rounded-full border-2 border-comic-frame bg-comic-cell px-2.5 py-0.5 font-accent text-base text-foreground sm:text-lg">
              {t.um}
            </span>
            <DinoArt mouth="closed" className="w-[78%]" />
          </div>
          <div className={CAPTION_CELL_CLASS}>
            <p className={CAPTION_CLASS}>{t.speak}</p>
          </div>
        </div>
        <span className="pointer-events-none absolute -right-1 -top-9 flex size-[5.5rem] rotate-6 flex-col items-center justify-center rounded-full border-2 border-highlight-foreground bg-highlight text-center leading-none text-highlight-foreground shadow-offset sm:-top-11 sm:size-28 xl:-right-5">
          <span className="font-display font-extrabold">
            <StickerFigure figure={t.sticker.figure} />
          </span>
          <span className="mt-0.5 text-[0.65rem] font-semibold sm:text-xs">{t.sticker.unit}</span>
        </span>
      </div>
      <p className="mt-5 flex items-start gap-2 font-accent text-lg leading-tight text-foreground sm:text-xl">
        <Brain className="mt-0.5 size-5 flex-none text-brand-text" aria-hidden="true" />
        {t.note}
      </p>
    </div>
  );
}
