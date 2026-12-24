"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** The Save chip's looks for a clip (0350 Decision 7), used here for a translation. */
export const LOOKS_MS = [2000, 4000, 8000];

/**
 * A word added or re-phrased on this page is translated after the action has answered (`after`,
 * 0338), so the refresh that shows the word is always too early for its translation, and it used
 * to stay "on its way" until the learner reloaded. When a word turns pending while the page is
 * open, the page is refreshed at about 2, 4 and 8 s, stopping once nothing new is pending.
 *
 * Words already pending when the page opened start nothing: they wait for the nightly sweep, and
 * looking for them on every visit would be three requests for no change. Renders nothing.
 */
export function PendingTranslations({ ids }: { ids: string[] }) {
  const router = useRouter();
  const known = useRef<Set<string> | null>(null);
  const watched = useRef(new Set<string>());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const key = ids.join(" ");

  useEffect(() => {
    const now = new Set(key === "" ? [] : key.split(" "));
    const before = known.current;
    known.current = now;
    if (before === null) return;

    const fresh = [...now].filter((id) => !before.has(id));
    for (const id of watched.current) if (!now.has(id)) watched.current.delete(id);
    if (fresh.length === 0 && watched.current.size > 0) return;

    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (fresh.length === 0) return;
    fresh.forEach((id) => watched.current.add(id));
    timers.current = LOOKS_MS.map((ms) => setTimeout(() => router.refresh(), ms));
  }, [key, router]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  return null;
}
