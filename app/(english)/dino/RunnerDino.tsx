/**
 * The running dino of the secret game (docs/decisions/0278): the big dinosaur of the owner's
 * prototype (`docs/design/alina-cher/Game.dc.html`), drawn in its own coordinates (viewBox
 * "90 465 920 550"). Its hex colours are tokens: ink for the lines and the pupil,
 * `--comic-dino-big` for the body, `--card` for the eye white, so in dark mode it is a light
 * line on the dark body like the hero comic's (0165). A Server Component, passed to the client
 * `DinoGame` as markup, so the drawing is no client code.
 */
export function RunnerDino() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="90 465 920 550" width="110" height="66" className="block overflow-visible">
      <g className="stroke-ink" strokeWidth={26} strokeLinejoin="round" strokeLinecap="round">
        <path
          className="fill-comic-dino-big"
          d="M107 816 C200 790 250 740 300 705 C400 640 500 600 590 575 C630 500 680 483 735 483 C800 483 870 495 910 522 L922 566 L800 585 L905 636 C870 680 790 690 735 683 C700 720 670 755 655 788 L700 805 L690 833 L637 815 C622 838 606 858 588 868 L625 982 L678 990 L572 999 L520 887 C490 895 450 896 423 888 L405 985 L460 993 L345 1004 L327 875 L250 858 C210 848 160 835 107 816 Z"
        />
        <path fill="none" d="M357 630 L385 665 M430 588 L455 628 M503 560 L523 602" />
      </g>
      <circle cx="748" cy="532" r="34" className="fill-card stroke-ink" strokeWidth={20} />
      <circle cx="758" cy="532" r="17" className="fill-ink" />
    </svg>
  );
}
