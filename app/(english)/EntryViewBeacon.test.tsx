import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

import { EntryViewBeacon } from "./EntryViewBeacon";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

const eventsSent = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls
    .filter(([input]) => String(input) === "/api/events")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as unknown);

describe("EntryViewBeacon", () => {
  it("counts a visitor's first English page as landing_view (the positive control)", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    path.current = "/courses/future-imperfect";
    render(<EntryViewBeacon />);
    expect(eventsSent(fetchSpy)).toEqual([expect.objectContaining({ event: "landing_view", path: "/courses/future-imperfect" })]);
  });

  // docs/decisions/0276: an author opening the lesson preview from Studio is not a visitor's entry.
  it("sends nothing on the author's lesson preview", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
    path.current = "/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca";
    render(<EntryViewBeacon />);
    expect(eventsSent(fetchSpy)).toEqual([]);
  });
});
