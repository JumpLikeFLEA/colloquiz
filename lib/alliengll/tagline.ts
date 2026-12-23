/**
 * The brand tagline, "born to speak" (docs/decisions/0351, superseding 0156
 * Decision 11). The same English words in both locales. One string in a
 * module of its own: lib/alliengll/copy.ts re-exports it, but the landing
 * header and the sign-in screens' frame (client-reachable) import it from here,
 * because importing copy.ts into a client component ships the whole strings
 * object (measured in 0222: `/` 192.6 -> 194.2 KB, "Answer review" in a chunk
 * `/` loads). Moved out of app/(english)/landingCopy.ts, whose header forbids
 * importing it outside the landing.
 */
export const TAGLINE = "born to speak";
