/**
 * The small dinosaur of the landing's courses block (docs/decisions/0277), drawn from the
 * owner's prototype `docs/design/alina-cher/Main.dc.html` with its parts kept apart so they
 * can move on their own: the tail (drawn first, so it sits behind the body), the body fill,
 * the outline, three spikes with a yellow flash on each, the sweat drop, and the eye with its
 * pupil. The prototype's hex colours are tokens here: ink for every line, `--comic-dino-big`
 * for the body (the prototype's pale violet), `--highlight` for the flash (its yellow),
 * `--brand-text` for the drop (its violet) and `--card` for the eye white. In dark mode the ink
 * is a light line on the dark body, as in the hero comic (0165).
 *
 * Static on purpose: a Server Component with no hooks. The flash and the drop are present at
 * opacity 0, and every part carries a `dino-*` class, so the interactive step (0277 step 6)
 * animates them with CSS alone; the pupil is `dino-pupil` for the pointer-following eye.
 */
export function DinoTalker({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 28 160 112"
      className={`block h-auto w-full overflow-visible ${className}`}
    >
      <g className="stroke-ink" strokeWidth={3.4} strokeLinejoin="round" strokeLinecap="round">
        <path
          className="dino-tail fill-comic-dino-big"
          d="M44 88 C36 98 24 106 6 112 C18 116 34 120 48 122 L58 104 Z"
        />
        <path
          className="fill-comic-dino-big"
          stroke="none"
          d="M44 88 C48 70 54 52 70 44 C82 36 104 36 114 46 C122 54 122 66 114 72 C106 78 94 78 88 76 C88 86 92 94 96 100 L106 98 L108 104 L98 108 C100 118 96 126 90 130 L92 137 L104 137 L84 139 L80 128 C74 130 68 130 62 128 L60 137 L72 137 L50 139 L48 122 Z"
        />
        <path
          fill="none"
          d="M41 92 C42 91 43 89 44 88 C48 70 54 52 70 44 C82 36 104 36 114 46 C122 54 122 66 114 72 C106 78 94 78 88 76 C88 86 92 94 96 100 L106 98 L108 104 L98 108 C100 118 96 126 90 130 L92 137 L104 137 L84 139 L80 128 C74 130 68 130 62 128 L60 137 L72 137 L50 139 L48 122 L45 121.6"
        />
        <path fill="none" d="M106 65 Q111 69 117 64 M80 104 l-3 6 M86 102 l-2 6" />
      </g>
      <g className="dino-spikes">
        <path className="stroke-ink" strokeWidth={4.2} strokeLinecap="round" d="M47 76 L40 73 M51 65 L44 61 M57 55 L51 50" />
        <path className="dino-spike dino-spike-1 stroke-highlight opacity-0" strokeWidth={2.2} strokeLinecap="round" d="M47 76 L40 73" />
        <path className="dino-spike dino-spike-2 stroke-highlight opacity-0" strokeWidth={2.2} strokeLinecap="round" d="M51 65 L44 61" />
        <path className="dino-spike dino-spike-3 stroke-highlight opacity-0" strokeWidth={2.2} strokeLinecap="round" d="M57 55 L51 50" />
        <path className="dino-drop fill-brand-text opacity-0" d="M126 30 C130 37 132 42 128 46 C124 49 120 45 122 40 Z" />
      </g>
      <g className="dino-eye">
        <circle cx="100" cy="53" r="8" className="fill-card stroke-ink" strokeWidth={2.8} />
        <circle className="dino-pupil fill-ink" cx="100" cy="53" r="4" />
      </g>
    </svg>
  );
}
