import { DinoArt } from "../DinoArt";

/**
 * The running dino of the secret game (docs/decisions/0278, 0303): the owner's furry open-mouth
 * dinosaur, 110 px wide and 91 tall. It stands on the bottom of its 110 x 66 box (`DINO_W`,
 * `DINO_H` in lib/dinoGame/engine.ts) and rises out of it: the engine's hit box is unchanged, so
 * the top of the head is generous to the player. A Server Component, passed to the client
 * `DinoGame` as markup.
 */
export function RunnerDino() {
  return (
    <span className="relative block h-[66px] w-[110px]">
      <DinoArt mouth="open" className="absolute bottom-0 left-0 w-full" />
    </span>
  );
}
