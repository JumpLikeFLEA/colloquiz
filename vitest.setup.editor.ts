import { configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

/**
 * `findBy*` / `waitFor` wait up to 5 s instead of Testing Library's 1 s. Lazy
 * chunks (the voice recorder, the "Add a phrase" and "Ask the teacher" dialogs)
 * load on first use, and under the whole suite's parallel load that first load
 * took longer than 1 s: askTeacher, voiceAnalysis and LessonStrip.contents each
 * failed a `findBy*` in full local runs, with and without the fetch stub below,
 * and passed when run alone (46/46). A test that times out leaves the player's
 * async work running, which then logs into the teardown described below. Same
 * reason as the project's `testTimeout` of 20 s (vitest.config.mts).
 */
configure({ asyncUtilTimeout: 5000 });

/**
 * Every "editor" test (jsdom) starts with a `fetch` that answers 204 and never
 * touches the network. A test that cares about fetch stubs or spies on it
 * itself, which overrides this one for that test.
 *
 * Why: components fire fire-and-forget requests on mount (`fireFunnelEvent`'s
 * POST to `/api/events`, lib/funnelSource.ts). With the real fetch a relative
 * URL rejects asynchronously, and the `.catch` logs after the test has ended.
 * When that log is still on its way as the worker closes, Vitest fails the run
 * with "EnvironmentTeardownError: Closing rpc while "onUserConsoleLog" was
 * pending" although every test passed (CI run 46930731593, attributed to
 * LessonPlayer.answeredBefore.test.tsx; the same 83 "failed to record funnel
 * event" lines are in the green run 46871029531, so it is a race).
 */
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(null, { status: 204 })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});
