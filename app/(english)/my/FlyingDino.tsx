import { PlainImage } from "@/app/components/PlainImage";

/** The owner's mockup's trail (docs/design/my-learning/New.dc.html), six strokes into the jetpack. */
const TRAIL: [string, string][] = [
  ["stroke-rainbow-1", "M-10 196C70 250 120 112 196 118"],
  ["stroke-rainbow-2", "M-10 205C70 259 120 121 196 125"],
  ["stroke-rainbow-3", "M-10 214C70 268 120 130 196 132"],
  ["stroke-rainbow-4", "M-10 223C70 277 120 139 196 139"],
  ["stroke-rainbow-5", "M-10 232C70 286 120 148 196 146"],
  ["stroke-rainbow-6", "M-10 241C70 295 120 157 196 153"],
];

/** The float, Dino Doors' `dd-bob` keyframe (app/globals.css); nothing moves under reduced motion. */
export const FLOAT_CLASS = "motion-safe:animate-[dd-bob_4s_ease-in-out_infinite]";

/**
 * The New and Choose blocks' art on /my (docs/decisions/0362): Dino Doors' flying pose
 * (public/images/dino/doors/fly.webp, 0357) on a pale disc, with the rainbow trail from the left,
 * floating. Decorative and `aria-hidden`. The colours are tokens: the disc is `brand-subtle-hover`,
 * the strokes `rainbow-1`..`rainbow-6`.
 */
export function FlyingDino() {
  return (
    <div aria-hidden="true" data-my-art="dino" className="relative mx-auto aspect-[460/300] w-full max-w-[460px] flex-[1_1_260px]">
      <svg viewBox="0 0 460 300" className="absolute inset-0 size-full overflow-visible">
        <circle cx="290" cy="150" r="146" className="fill-brand-subtle-hover" />
        <g fill="none" strokeWidth="9.5">
          {TRAIL.map(([c, d]) => (
            <path key={c} className={c} d={d} />
          ))}
        </g>
      </svg>
      <div data-my-float className={`absolute left-[22%] top-[8%] w-[78%] ${FLOAT_CLASS}`}>
        <PlainImage src="/images/dino/doors/fly.webp" alt="" width={720} height={480} unoptimized className="h-auto w-full" draggable={false} />
      </div>
    </div>
  );
}
