"use client";

import { useEffect, useState } from "react";
import { pollDelayMs, shouldGiveUp } from "@/lib/voice/analysis/view";
import { isCheckInProgress, readCheckStatus } from "@/lib/writing/analysis/cardRequest";
import type { WritingCheckView } from "@/lib/writing/analysis/view";

/**
 * Polls GET /api/writing/checks/<id> until the check is done or failed (WRITE-010,
 * docs/decisions/0313), on the voice panel's schedule (useAnalysisStatus, VOICE-014): 2 s growing
 * to 15 s, given up after five minutes, paused while the tab is hidden. A failed request is
 * retried on the same schedule. Each poll is also what restarts a stalled run on the server.
 *
 * `initial` is what the page or the POST already knows; a settled one is never polled. Mount with
 * `key={checkId}`: a retry is a new check and a new hook.
 */

export type CheckFetcher = (checkId: string) => Promise<unknown>;

export const fetchCheckStatus: CheckFetcher = async (checkId) => {
  const res = await fetch(`/api/writing/checks/${encodeURIComponent(checkId)}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`status ${res.status}`);
  return res.json();
};

export type CheckStatusState = { view: WritingCheckView | null; stalled: boolean };

export function useCheckStatus(checkId: string, initial: WritingCheckView | null, fetchStatus: CheckFetcher): CheckStatusState {
  const [state, setState] = useState<CheckStatusState>({ view: initial, stalled: false });
  const settledAtMount = initial !== null && !isCheckInProgress(initial);

  useEffect(() => {
    if (settledAtMount) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let paused = false;
    let inFlight = false;
    const startedAt = Date.now();

    const schedule = () => {
      if (cancelled) return;
      if (document.hidden) {
        paused = true;
        return;
      }
      timer = setTimeout(poll, pollDelayMs(attempt++));
    };

    async function poll() {
      if (cancelled || inFlight) return;
      inFlight = true;
      let view: WritingCheckView | null = null;
      try {
        view = readCheckStatus(await fetchStatus(checkId));
      } catch {
        view = null;
      }
      inFlight = false;
      if (cancelled) return;
      const settled = view !== null && !isCheckInProgress(view);
      const gaveUp = !settled && shouldGiveUp(Date.now() - startedAt);
      setState((prev) => ({ view: view ?? prev.view, stalled: gaveUp }));
      if (!settled && !gaveUp) schedule();
    }

    const onVisibility = () => {
      if (cancelled) return;
      if (document.hidden) {
        clearTimeout(timer);
        if (!inFlight) paused = true;
        return;
      }
      if (!paused) return;
      paused = false;
      void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    // The first poll waits one step: the run was started a moment ago, after the POST's response.
    if (document.hidden) paused = true;
    else schedule();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [checkId, fetchStatus, settledAtMount]);

  return state;
}
