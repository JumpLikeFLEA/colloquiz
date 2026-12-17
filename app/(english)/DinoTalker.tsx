import { PlainImage } from "@/app/components/PlainImage";

/**
 * The talking dinosaur of the landing's courses block (docs/decisions/0277, 0303): the owner's
 * furry `dino-open-mouth.svg`, in layers of one size so its parts move on their own. From back to
 * front: the tail (an image, wags), the spikes (an image), a yellow flash over each spike (SVG),
 * the body (an image), then the eye and the sweat drop (SVG). `scripts/build-dino-art.mjs` cuts
 * the images; the SVGs use the art's own coordinates, so the spike paths and the eye are the
 * owner's, copied from the file. The eye is black with two white glints: the glints are
 * `dino-pupil`, which `DinoStage` turns toward the pointer. The flash is `--highlight`, the drop
 * `--brand-text`; the eye's black is `--highlight-foreground`, the ink that does not flip in dark.
 *
 * Static on purpose: a Server Component with no hooks. The flash and the drop are present at
 * opacity 0, and every part carries a `dino-*` class, so CSS alone animates them.
 */

/** The images' crop in the art's coordinates: `OPEN` in scripts/build-dino-art.mjs. */
const DINO_VIEW = "66 84 530 440";

/** The five spikes on the body, from the tail up; the two on the tail wag with it and don't flash. */
const SPIKES = [
  "M266.5 294.8 Q233.2 284.5 219.3 275.3 Q207.2 271.8 212.1 283.4 Q222.3 301.2 237.5 327.8Z",
  "M298.0 239.1 Q261.3 227.8 246.0 217.7 Q232.7 213.9 238.1 226.6 Q249.3 246.2 266.0 275.4Z",
  "M340.2 195.6 Q306.0 182.0 292.1 171.2 Q279.6 166.6 283.9 179.1 Q293.1 198.7 307.0 227.9Z",
  "M387.2 163.1 Q361.7 144.5 352.4 132.6 Q343.1 126.1 344.0 137.5 Q347.5 155.7 352.8 182.9Z",
  "M431.1 120.7 Q416.4 100.2 412.4 88.9 Q407.0 81.6 404.8 90.5 Q402.9 105.1 400.1 127.0Z",
];

const LAYER_CLASS = "absolute inset-0 size-full";

function Layer({ name, className = "" }: { name: "tail" | "spikes" | "body"; className?: string }) {
  return (
    <PlainImage
      src={`/images/dino/${name}.webp`}
      alt=""
      width={480}
      height={398}
      unoptimized
      draggable={false}
      className={`${LAYER_CLASS} ${className}`}
    />
  );
}

export function DinoTalker() {
  return (
    <div aria-hidden="true" className="dino-art relative aspect-[480/398] w-full">
      <Layer name="tail" className="dino-tail" />
      <Layer name="spikes" />
      <svg focusable="false" viewBox={DINO_VIEW} className={`${LAYER_CLASS} fill-highlight`}>
        {SPIKES.map((d, i) => (
          <path key={d} d={d} className="dino-spike opacity-0" style={{ animationDelay: `${i * 0.08}s` }} />
        ))}
      </svg>
      <Layer name="body" />
      <svg focusable="false" viewBox={DINO_VIEW} className={`${LAYER_CLASS} overflow-visible`}>
        <g className="dino-eye">
          <g className="dino-pupil fill-white">
            <circle cx="502" cy="148" r="14" className="fill-highlight-foreground" />
            <circle cx="507" cy="142.5" r="5" />
            <circle cx="497" cy="154" r="1.8" />
          </g>
        </g>
        <g transform="translate(165 -8) scale(3.3)">
          <path className="dino-drop fill-brand-text opacity-0" d="M126 30 C130 37 132 42 128 46 C124 49 120 45 122 40 Z" />
        </g>
      </svg>
    </div>
  );
}
