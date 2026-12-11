import { toRecordAttemptPayload, withinByteCap } from "./attemptStore";
import { toListenClaimPayload, type AnonListen, type ListenClaimElement } from "./anonListens";

type AttemptElement = ReturnType<typeof toRecordAttemptPayload>[number];

function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/**
 * PROG-026 (docs/decisions/0310) — the cross-browser claim payload (0048 §2,
 * pending_claims, migration 049): the anonymous learner's attempts AND
 * listens in one JSON array, within the table's byte cap. Migration 126 made
 * `claim_pending_claim` record the listen elements; attempts go to
 * `record_lesson_attempts` as before, which skips the listen elements.
 *
 * What gives way when it does not fit, in order:
 *   1. the attempts' `response`s (as `withinByteCap` already does): the
 *      scores still migrate;
 *   2. the oldest listens: the most recent lessons are the ones the learner
 *      is in the middle of.
 * Attempts are never dropped here; if they alone exceed the cap, the route
 * refuses the stash as it did before, and the same-browser path still
 * recovers everything.
 */
export function buildClaimPayload(
  attempts: Parameters<typeof toRecordAttemptPayload>[0],
  listens: readonly AnonListen[],
  maxBytes: number,
): Array<AttemptElement | ListenClaimElement> {
  let listenPart = toListenClaimPayload(listens);
  const attemptFull = toRecordAttemptPayload(attempts);

  // Room the listens need, as array elements beside the attempts (one comma each).
  const listensBytes = listenPart.length === 0 ? 0 : byteLength(listenPart) - 2 + (attemptFull.length > 0 ? 1 : 0);
  const attemptPart = withinByteCap(attemptFull, Math.max(0, maxBytes - listensBytes));

  let payload: Array<AttemptElement | ListenClaimElement> = [...attemptPart, ...listenPart];
  while (listenPart.length > 0 && byteLength(payload) > maxBytes) {
    listenPart = listenPart.slice(1);
    payload = [...attemptPart, ...listenPart];
  }
  return payload;
}
