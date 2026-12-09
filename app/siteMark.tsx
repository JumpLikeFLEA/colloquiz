import {
  ICON_DINO,
  ICON_FUR,
  ICON_FUR_PINK,
  ICON_GROUND,
  ICON_INK,
  ICON_SPIKE,
  ICON_STRIPE,
  ICON_TONGUE,
  ICON_WHITE,
} from "@/lib/site";

/**
 * The site icon's mark (owner, 2026-12-09, docs/decisions/0303): the furry
 * dinosaur's head on the marker yellow. Drawn for Satori (`next/og`), so
 * colours are the literals in lib/site.ts, not tokens. Shared by app/icon.tsx
 * and app/apple-icon.tsx; a plain module, not a route file.
 *
 * The paths are the owner's (docs/design/alina-cher/dino-open-mouth.svg),
 * cropped by the viewBox. Simplified so it reads at 16px: a few of the fur
 * strokes, drawn thicker, a larger eye with one glint, and larger teeth.
 */

const BODY =
  "M232 330 C242 252 300 200 360 170 C385 112 470 96 530 118 C576 134 598 158 592 178 C560 186 525 190 496 197 C525 206 556 216 583 226 C592 236 582 250 562 252 C530 256 490 254 470 248 C455 252 450 264 456 282 L470 340 H232 Z";
const SPIKES =
  "M387.2 163.1 Q361.7 144.5 352.4 132.6 Q343.1 126.1 344 137.5 Q347.5 155.7 352.8 182.9Z M434 124 Q416.4 100.2 412.4 88.9 Q407 81.6 404.8 90.5 Q402.9 105.1 398 134Z";
const STRIPES = "M405 104 L412 94 M403 122 L420 102 M412 126 L427 112";
const FUR =
  "M426 130Q423 147 427 165M463 132Q470 149 473 166M542 131Q546 138 548 145M416 160Q422 173 420 186M446 158Q448 173 452 189M556 161Q562 168 562 176M438 182Q437 193 444 204M481 183Q483 190 486 194M409 184Q414 200 418 217M466 210Q465 220 471 230M512 212Q517 218 519 224M548 222Q547 230 553 237M428 235Q425 252 428 269M496 226Q494 235 498 243";
const FUR_PINK = "M406 131Q407 142 409 153M446 218Q455 236 450 252";
const TEETH = "M520 190 L527 206 L535 188Z M550 186 L557 201 L565 183Z M538 214 L546 199 L553 218Z";

export function SiteMark({ radius }: { radius: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        borderRadius: radius,
        background: ICON_GROUND,
        overflow: "hidden",
      }}
    >
      <svg width="100%" height="100%" viewBox="392 76 212 212">
        <path d={SPIKES} fill={ICON_SPIKE} />
        <path d={STRIPES} fill="none" stroke={ICON_STRIPE} strokeWidth={5} />
        <path d="M516 208 Q548 204 576 224 Q546 226 516 208 Z" fill={ICON_TONGUE} />
        <path d={BODY} fill={ICON_DINO} />
        <g fill="none" strokeWidth={4.5} strokeLinecap="round">
          <path d={FUR} stroke={ICON_FUR} />
          <path d={FUR_PINK} stroke={ICON_FUR_PINK} />
        </g>
        <path d={TEETH} fill={ICON_WHITE} />
        <circle cx="574" cy="158" r="4" fill={ICON_INK} />
        <circle cx="506" cy="150" r="20" fill={ICON_INK} />
        <circle cx="513" cy="142" r="7.5" fill={ICON_WHITE} />
      </svg>
    </div>
  );
}
