import { ICON_DINO, ICON_EYE, ICON_GROUND, ICON_INK } from "@/lib/site";

/**
 * The site icon's mark (owner, 2026-12-02): the landing's small dinosaur
 * (app/(english)/DinoTalker.tsx, from the owner's prototype) cropped to its
 * head, on the marker yellow. Drawn for Satori (`next/og`), so colours are the
 * literals in lib/site.ts, not tokens, and the lines are thicker than on the
 * landing so they still read at 16px. Shared by app/icon.tsx and
 * app/apple-icon.tsx; a plain module, not a route file.
 *
 * The paths are DinoTalker's, unchanged; only the viewBox crops them.
 */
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
      <svg width="100%" height="100%" viewBox="36 24 96 96">
        <g stroke={ICON_INK} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round">
          <path
            fill={ICON_DINO}
            stroke="none"
            d="M44 88 C48 70 54 52 70 44 C82 36 104 36 114 46 C122 54 122 66 114 72 C106 78 94 78 88 76 C88 86 92 94 96 100 L106 98 L108 104 L98 108 C100 118 96 126 90 130 L92 137 L104 137 L84 139 L80 128 C74 130 68 130 62 128 L60 137 L72 137 L50 139 L48 122 Z"
          />
          <path
            fill="none"
            d="M41 92 C42 91 43 89 44 88 C48 70 54 52 70 44 C82 36 104 36 114 46 C122 54 122 66 114 72 C106 78 94 78 88 76 C88 86 92 94 96 100 L106 98 L108 104 L98 108 C100 118 96 126 90 130"
          />
          <path fill="none" d="M106 65 Q111 69 117 64" />
          <path fill="none" strokeWidth={7} d="M47 76 L40 73 M51 65 L44 61 M57 55 L51 50" />
        </g>
        <circle cx="100" cy="53" r="9" fill={ICON_EYE} stroke={ICON_INK} strokeWidth={5} />
        <circle cx="101" cy="53" r="4.5" fill={ICON_INK} />
      </svg>
    </div>
  );
}
