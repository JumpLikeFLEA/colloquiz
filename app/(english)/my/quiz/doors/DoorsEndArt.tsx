/**
 * Dino Doors' end art (docs/decisions/0357), the owner's prototype geometry
 * (docs/design/dino-doors/index.html): a night disc, six rainbow rings and a hill under the dino.
 * A Server Component passed to the player, so its markup is not in the player's script.
 */

/** The rings' radii in the 1120 x 560 viewBox, outside in, one rainbow token each. */
const RINGS: [number, string][] = [
  [330, "stroke-rainbow-1"],
  [310, "stroke-rainbow-2"],
  [290, "stroke-rainbow-3"],
  [270, "stroke-rainbow-4"],
  [250, "stroke-rainbow-5"],
  [230, "stroke-rainbow-6"],
];

export function DoorsEndArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1120 560" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
      <circle cx="560" cy="500" r="340" className="fill-night-sky" />
      <g fill="none" strokeWidth="20.5">
        {RINGS.map(([r, stroke]) => (
          <circle key={r} cx="560" cy="500" r={r} className={stroke} />
        ))}
      </g>
      <path className="fill-night-hill-near" d="M0 560V500Q280 452 560 482T1120 492V560z" />
    </svg>
  );
}
