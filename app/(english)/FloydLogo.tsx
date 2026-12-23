import Link from "next/link";
import { PlainImage } from "@/app/components/PlainImage";
import { TAGLINE } from "@/lib/alliengll/tagline";

/**
 * The Floyd logo (VIS-012, docs/decisions/0352): the owner's pick, option 7b. The furry dinosaur
 * with three sound waves, "Floyd" whose "o" is a recording timer (a rainbow ring and a red dot),
 * and, in `full`, the tagline under the name. `full` is the landing header and the sign-in frame;
 * `compact` (no tagline, smaller) is BandTopBar.
 *
 * One link. Its accessible name is exactly "Floyd" (`aria-label`): the letters are split around
 * the timer and the tagline sits inside, so the content alone would read "Fl yd born to speak".
 * On hover or keyboard focus the spikes turn yellow, the dinosaur bobs, the waves flicker, the
 * timer runs and its dot pulses; under prefers-reduced-motion only the spikes change. All of it is
 * CSS (`.floyd-*` in app/globals.css), so this is a Server Component with no client JS; the landing
 * renders it in page.tsx and hands it to the client header as a node.
 *
 * Colours: the dinosaur and its yellow spikes are images (`scripts/build-dino-art.mjs`), the
 * rainbow ring is an image (public/images/floyd/timer-ring.svg, copied from the pick), so no
 * colour of theirs is a literal here. The rest are tokens: the waves `--brand-text`, the ring's
 * track `--brand-border`, the dot `--destructive-text`, the letters `--foreground`.
 *
 * The timer's mask has a fixed id, so a page carries one logo (every English header has one).
 */
const MASK_ID = "floyd-timer-mask";

const SIZE = {
  full: {
    gap: "gap-4 sm:gap-6",
    dino: "w-11 sm:w-[62px]",
    name: "text-[30px] sm:text-[44px]",
  },
  compact: {
    // Phone sizes are what fits a signed-out course page's one row at 360 px beside the toggle and
    // "All courses" (30 px / 21 px measured 364/360; 0352).
    gap: "gap-2.5 sm:gap-4",
    dino: "w-[26px] sm:w-10",
    name: "text-[19px] sm:text-[28px]",
  },
} as const;

export function FloydLogo({ href, variant, className = "" }: { href: string; variant: "full" | "compact"; className?: string }) {
  const size = SIZE[variant];
  return (
    <Link
      href={href}
      aria-label="Floyd"
      data-logo={variant}
      className={`floyd-logo inline-flex min-h-11 shrink-0 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand ${className}`}
    >
      <span className={`flex items-end ${size.gap}`}>
        <span className={`relative block shrink-0 ${size.dino}`}>
          <span className="floyd-bob relative block">
            <PlainImage
              src="/images/dino/logo.webp"
              alt=""
              width={186}
              height={154}
              unoptimized
              loading="eager"
              draggable={false}
              className="dino-art block h-auto w-full"
            />
            <PlainImage
              src="/images/dino/logo-spikes.webp"
              alt=""
              width={186}
              height={154}
              unoptimized
              loading="eager"
              draggable={false}
              className="floyd-spikes absolute inset-0 h-auto w-full"
            />
          </span>
          <svg
            viewBox="0 0 30 36"
            aria-hidden="true"
            focusable="false"
            className="floyd-waves absolute left-[102%] top-[18%] w-[12%] overflow-visible fill-none stroke-brand-text"
            strokeWidth={3.6}
            strokeLinecap="round"
          >
            <path d="M4 10q6 8 0 16" />
            <path d="M13 5q10 13 0 26" />
            <path d="M22 0q14 18 0 36" />
          </svg>
        </span>
        <span className="flex flex-col gap-1.5 sm:gap-[9px]">
          <span
            aria-hidden="true"
            className={`flex items-end whitespace-nowrap font-display font-extrabold leading-[0.78] tracking-[-0.034em] text-foreground ${size.name}`}
          >
            <span>Fl</span>
            <svg viewBox="0 0 79 78" focusable="false" className="mr-[-0.034em] h-[0.78em] w-[0.79em] shrink-0 overflow-visible">
              <defs>
                <mask id={MASK_ID} maskUnits="userSpaceOnUse" x="-10" y="-10" width="100" height="100">
                  <path
                    className="floyd-timer"
                    pathLength={100}
                    d="M39.5 20.7a32 26.3 0 1 1 -0.1 0"
                    fill="none"
                    stroke="white"
                    strokeWidth={9}
                  />
                </mask>
              </defs>
              <path d="M7.5 47a32 26.3 0 1 0 64 0a32 26.3 0 1 0 -64 0Z" fill="none" strokeWidth={7} className="stroke-brand-border" />
              <image href="/images/floyd/timer-ring.svg" x="0" y="0" width="79" height="78" mask={`url(#${MASK_ID})`} />
              <circle className="floyd-dot fill-destructive-text" cx="39.5" cy="47" r="6" />
            </svg>
            <span>yd</span>
          </span>
          {variant === "full" && (
            <span className="ml-0.5 font-accent text-lg leading-none text-brand-text sm:text-[21px]">{TAGLINE}</span>
          )}
        </span>
      </span>
    </Link>
  );
}
