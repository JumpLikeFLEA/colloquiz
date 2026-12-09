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
 * dinosaur's head and shoulders on the marker yellow, with room around the head
 * (the first crop, the head alone, filled the tile and read as too big). Drawn for Satori (`next/og`), so
 * colours are the literals in lib/site.ts, not tokens. Shared by app/icon.tsx
 * and app/apple-icon.tsx; a plain module, not a route file.
 *
 * The paths are the owner's (docs/design/alina-cher/dino-open-mouth.svg),
 * cropped by the viewBox. Simplified so it reads at 16px: a few of the fur
 * strokes, drawn thicker, a larger eye with one glint, and larger teeth.
 */

const BODY =
  "M85 432 Q170 382 232 330 C242 252 300 200 360 170 C385 112 470 96 530 118 C576 134 598 158 592 178 C560 186 525 190 496 197 C525 206 556 216 583 226 C592 236 582 250 562 252 C530 256 490 254 470 248 C455 252 450 264 456 282 C472 332 462 402 424 440 H85 Z";
const SPIKES =
  "M298 239.1 Q261.3 227.8 246 217.7 Q232.7 213.9 238.1 226.6 Q249.3 246.2 266 275.4Z M340.2 195.6 Q306 182 292.1 171.2 Q279.6 166.6 283.9 179.1 Q293.1 198.7 307 227.9Z M387.2 163.1 Q361.7 144.5 352.4 132.6 Q343.1 126.1 344 137.5 Q347.5 155.7 352.8 182.9Z M434 124 Q416.4 100.2 412.4 88.9 Q407 81.6 404.8 90.5 Q402.9 105.1 398 134Z";
const STRIPES = "M287 187 L298 173 M293 203 L312 182 M300 218 L326 189 M347 153 L358 138 M350 170 L369 148 M405 104 L412 94 M403 122 L420 102 M412 126 L427 112";
const FUR =
  "M426 130Q423 147 427 165M463 132Q470 149 473 166M542 131Q546 138 548 145M416 160Q422 173 420 186M446 158Q448 173 452 189M556 161Q562 168 562 176M438 182Q437 193 444 204M481 183Q483 190 486 194M409 184Q414 200 418 217M466 210Q465 220 471 230M512 212Q517 218 519 224M548 222Q547 230 553 237M428 235Q425 252 428 269M496 226Q494 235 498 243M372 186Q378 203 376 220M340 214Q346 232 344 250M388 238Q384 256 389 274M312 250Q318 268 315 286M356 272Q352 292 358 310M402 300Q408 318 405 336M330 310Q335 328 332 346M434 300Q430 318 436 334M378 332Q383 348 380 362";
const FUR_PINK = "M406 131Q407 142 409 153M446 218Q455 236 450 252M364 232Q368 244 366 258M304 306Q309 320 306 334";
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
      <svg width="100%" height="100%" viewBox="290 26 340 340">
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
        <circle cx="506" cy="150" r="24" fill={ICON_INK} />
        <circle cx="514" cy="141" r="9" fill={ICON_WHITE} />
      </svg>
    </div>
  );
}
