/**
 * Where lava's API is (PAY-006, docs/decisions/0317 Decision 5): LAVA_API_ORIGIN, server-only,
 * so the e2e run can point the checkout and the webhook's read-back at a local stub
 * (scripts/lavaStub.ts). Unset, or anything that is not https or a loopback http origin, is
 * lava's own, so a typo can never send the API key somewhere else in plain text.
 */

import { LAVA_API_ORIGIN } from "./client";

export function lavaApiOrigin(raw: string | null | undefined): string {
  const v = raw?.trim();
  if (!v) return LAVA_API_ORIGIN;
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    return LAVA_API_ORIGIN;
  }
  const loopback = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (url.protocol === "https:" || (url.protocol === "http:" && loopback)) return url.origin;
  return LAVA_API_ORIGIN;
}
