import { PlainImage } from "@/app/components/PlainImage";

/**
 * The furry dinosaur, whole and still (docs/decisions/0303): the owner's `dino-open-mouth.svg` and
 * `dino-closed-mouth.svg` (docs/design/alina-cher/), built into `public/images/dino/` by
 * `scripts/build-dino-art.mjs`. An image, not inline SVG: each file holds ~3,900 fur strokes. It
 * is already sized and compressed, so it skips the image optimizer. `dino-art` (app/globals.css)
 * gives it a light edge in dark mode, where the black shoes would vanish.
 */
const ART = {
  open: { src: "/images/dino/open.webp", width: 480, height: 398 },
  closed: { src: "/images/dino/closed.webp", width: 480, height: 417 },
} as const;

export function DinoArt({ mouth, className = "" }: { mouth: keyof typeof ART; className?: string }) {
  return <PlainImage {...ART[mouth]} alt="" unoptimized loading="eager" draggable={false} className={`dino-art h-auto ${className}`} />;
}
