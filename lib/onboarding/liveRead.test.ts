import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAnswers } from "./url";
import { resolveQuiz } from "./resolve";
import { showResult } from "./playable";
import { readQuizLiveState, rowSlugs, wantedSlugs } from "./liveRead";

interface FakeCourse {
  slug: string;
  title?: string;
  level?: string;
  /** Lesson slugs; each is "open" unless listed in `closed`. */
  lessons?: string[];
  closed?: string[];
  format?: "self_paced" | "cohort";
  /** Active offers (course_offers rows), e.g. `{ EUR: 2000, USD: 2200 }`. */
  offers?: Partial<Record<"EUR" | "USD", number>>;
  /** Its `course_lesson_states` call answers with an error. */
  statesFail?: boolean;
}

/** A client that answers the reads and counts every call. */
function fakeClient(courses: FakeCourse[], opts: { offersFail?: boolean } = {}) {
  const calls: string[] = [];
  const rows = courses.map((c, i) => ({
    id: `c-${c.slug}`,
    slug: c.slug,
    title: c.title ?? c.slug,
    level: c.level ?? "A2",
    format: c.format ?? "self_paced",
    lessons: (c.lessons ?? []).map((l, j) => ({
      id: `l-${c.slug}-${l}`,
      slug: l,
      title: l,
      ordinal: j + 1,
      published_version_id: "v",
      archived_at: null,
    })),
    _i: i,
  }));
  const client = {
    from(table: string) {
      if (table === "course_offers") return offersBuilder();
      expect(table).toBe("courses");
      let slugs: string[] | null = null;
      const builder = {
        select: () => builder,
        in: (_col: string, v: string[]) => ((slugs = v), builder),
        eq: () => builder,
        order: () => builder,
        then: (resolve: (v: unknown) => unknown) => {
          calls.push(slugs ? `courses in ${slugs.length}` : "courses all");
          return Promise.resolve({ data: rows.filter((r) => !slugs || slugs.includes(r.slug)), error: null }).then(resolve);
        },
      };
      return builder;
    },
    rpc(name: string, args: { p_course_id: string }) {
      expect(name).toBe("course_lesson_states");
      calls.push(`states ${args.p_course_id}`);
      const slug = args.p_course_id.replace("c-", "");
      const c = courses.find((x) => x.slug === slug)!;
      if (c.statesFail) return Promise.resolve({ data: null, error: { message: "boom", code: "XX000" } });
      return Promise.resolve({
        data: (c.lessons ?? []).map((l) => ({
          lesson_id: `l-${slug}-${l}`,
          access_level: "anyone",
          state: (c.closed ?? []).includes(l) ? "needs_sign_in" : "open",
          opens_at: null,
        })),
        error: null,
      });
    },
  };
  /** course_offers: `.in("course_id", ids).eq("active", true)`, the active rows of those courses. */
  function offersBuilder() {
    let ids: string[] = [];
    const filters: string[] = [];
    let selected = "";
    const builder = {
      select: (cols: string) => ((selected = cols), builder),
      in: (col: string, v: string[]) => (expect(col).toBe("course_id"), (ids = v), builder),
      eq: (col: string, v: unknown) => (filters.push(`${col}=${String(v)}`), builder),
      then: (resolve: (v: unknown) => unknown) => {
        calls.push(`offers in ${ids.length}`);
        expect(selected).toBe("course_id, currency, amount_minor");
        expect(filters).toEqual(["active=true"]);
        if (opts.offersFail) return Promise.resolve({ data: null, error: { message: "denied", code: "42501" } }).then(resolve);
        const data = courses.flatMap((c) =>
          ids.includes(`c-${c.slug}`)
            ? Object.entries(c.offers ?? {}).map(([currency, amount_minor]) => ({ course_id: `c-${c.slug}`, currency, amount_minor }))
            : [],
        );
        return Promise.resolve({ data, error: null }).then(resolve);
      },
    };
    return builder;
  }
  return { client: client as unknown as SupabaseClient, calls };
}

const OFF = { payments: false };
const ON = { payments: true };

const answers = (qs: string) => parseAnswers(new URLSearchParams(qs)).answers;
const resolved = (qs: string) => resolveQuiz(answers(qs))!;

describe("readQuizLiveState", () => {
  it("a two-route result (talk A2 + grammar A2 = 9 courses, p2 has 5 since 0354) makes 1 courses read and 2 state reads when each route's first live course is open", async () => {
    const result = resolved("g=talk&g=grammar&l=1&talk=1&grammar=1");
    expect(result.routes.map((r) => r.package)).toEqual(["p1", "p2"]);
    const { client, calls } = fakeClient([
      { slug: "no-way", lessons: ["l1"] },
      { slug: "groundhog-day", lessons: ["l1"] },
    ]);
    const { live, catalogue } = await readQuizLiveState(client, result, OFF);
    expect(calls).toEqual(["courses in 9", "states c-no-way", "states c-groundhog-day"]);
    expect(live["no-way"]?.firstOpenLessonSlug).toBe("l1");
    expect(catalogue).toBeNull();
    // The 9 route courses are all the wanted slugs: p1's are already in the result.
    expect(wantedSlugs(result)).toHaveLength(9);
  });

  it("asks no state call for a live course with no published lesson, and none for a missing one", async () => {
    const result = resolved("g=talk&l=3&talk=2"); // p4, start tricky-pairs
    const { client, calls } = fakeClient([
      { slug: "tricky-pairs", level: "A2" }, // live, no lessons
      { slug: "no-way", lessons: ["l1"] },
    ]);
    const { live } = await readQuizLiveState(client, result, OFF);
    expect(calls).toEqual(["courses in 7", "states c-no-way"]); // p4's 3 + p1's 4: the fallback
    expect(live["tricky-pairs"]?.firstOpenLessonSlug).toBeNull();
    const shown = showResult(result, live, null);
    expect(shown.routes[0].nothingPlayable).toBe(true);
    expect(shown.routes[0].start?.courseSlug).toBe("no-way");
  });

  it("skips a lesson that needs sign-in: the first OPEN lesson, in lesson order", async () => {
    const result = resolved("g=talk&l=1&talk=1");
    const { client } = fakeClient([{ slug: "no-way", lessons: ["a", "b"], closed: ["a"] }]);
    const { live } = await readQuizLiveState(client, result, OFF);
    expect(live["no-way"]?.firstOpenLessonSlug).toBe("b");
  });

  it("reads the catalogue only when not even p1 is playable", async () => {
    const result = resolved("g=talk&l=3&talk=2");
    const { client, calls } = fakeClient([
      { slug: "tricky-pairs" },
      { slug: "other-course", lessons: ["x"] },
    ]);
    const { catalogue } = await readQuizLiveState(client, result, OFF);
    expect(calls.at(-2)).toBe("courses all");
    expect(catalogue).toEqual({ courseSlug: "other-course", title: "other-course", lessonSlug: "x" });
  });

  it("asks for the songs only when the result shows them", async () => {
    expect(wantedSlugs(resolved("g=talk&l=1&talk=1"))).toHaveLength(4);
    expect(wantedSlugs(resolved("g=fun&l=3"))).toHaveLength(4 + 6);
  });
});

describe("readQuizLiveState, prices (PAY-012, docs/decisions/0358)", () => {
  afterEach(() => vi.restoreAllMocks());

  // talk A2, answer 3: p1, start whats-the-word; the route's four courses are its rows.
  const p1 = () => resolved("g=talk&l=1&talk=3");
  const paid = { lessons: ["free", "paid"], closed: ["paid"] };

  it("p1 is the route this file's cases price: whats-the-word starts it, four rows", () => {
    expect(p1().routes[0].start).toBe("whats-the-word");
    expect(rowSlugs(p1())).toEqual(["whats-the-word", "no-way", "fine-thanks-and-you", "talking-about-nothing"]);
  });

  it("payments off: no offers read, no extra state call, no row priced (today's calls)", async () => {
    const { client, calls } = fakeClient([
      { slug: "whats-the-word", ...paid, offers: { EUR: 2000, USD: 2200 } },
      { slug: "talking-about-nothing", ...paid, offers: { EUR: 2000 } },
    ]);
    const { live } = await readQuizLiveState(client, p1(), OFF);
    expect(calls).toEqual(["courses in 4", "states c-whats-the-word"]);
    expect(live["whats-the-word"]?.offer).toBeNull();
    expect(live["talking-about-nothing"]?.offer).toBeNull();
  });

  it("payments on: one offers read over the live self-paced rows, one state call per offered course, the walk's call shared", async () => {
    const { client, calls } = fakeClient([
      { slug: "whats-the-word", ...paid, offers: { EUR: 2000, USD: 2200 } },
      { slug: "talking-about-nothing", ...paid, offers: { USD: 2200 } },
      { slug: "no-way", lessons: ["l1"] },
      { slug: "fine-thanks-and-you", lessons: ["l1"] },
    ]);
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect([...calls].sort()).toEqual(["courses in 4", "offers in 4", "states c-talking-about-nothing", "states c-whats-the-word"]);
    expect(live["whats-the-word"]?.offer).toEqual({ currency: "EUR", amountMinor: 2000 }); // EUR first
    expect(live["talking-about-nothing"]?.offer).toEqual({ currency: "USD", amountMinor: 2200 }); // USD when only USD
    expect(live["no-way"]?.offer).toBeNull(); // no offer
    expect(live["whats-the-word"]?.firstOpenLessonSlug).toBe("free"); // the walk still found its start
  });

  it("no price for a cohort course: left out of the offers read", async () => {
    const { client, calls } = fakeClient([
      { slug: "whats-the-word", ...paid },
      { slug: "talking-about-nothing", ...paid, format: "cohort", offers: { EUR: 2000 } },
    ]);
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect(calls).toContain("offers in 1");
    expect(calls).not.toContain("states c-talking-about-nothing");
    expect(live["talking-about-nothing"]?.offer).toBeNull();
  });

  it("no offers read when no row is live: a course that is not live has no price", async () => {
    const { client, calls } = fakeClient([{ slug: "no-way", lessons: ["l1"] }], {});
    const result = resolved("g=talk&l=3&talk=2"); // p4: tricky-pairs, drama-queen, conspiracy-theory, none live here
    const { live } = await readQuizLiveState(client, result, ON);
    expect(calls.some((c) => c.startsWith("offers"))).toBe(false);
    expect(live["tricky-pairs"]).toBeUndefined();
  });

  it("no price for a course every lesson of which is open to the viewer (bought, granted, a pass, or all free)", async () => {
    const { client } = fakeClient([
      { slug: "whats-the-word", lessons: ["a", "b"], offers: { EUR: 2000 } },
      { slug: "talking-about-nothing", ...paid, offers: { EUR: 2000 } },
    ]);
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect(live["whats-the-word"]?.offer).toBeNull();
    expect(live["talking-about-nothing"]?.offer).toEqual({ currency: "EUR", amountMinor: 2000 });
  });

  it("a live course with an offer and no published lesson is priced (the course page's allOpen is false), with no state call", async () => {
    const { client, calls } = fakeClient([
      { slug: "whats-the-word", ...paid },
      { slug: "talking-about-nothing", offers: { EUR: 2000 } },
    ]);
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect(calls).not.toContain("states c-talking-about-nothing");
    expect(live["talking-about-nothing"]?.offer).toEqual({ currency: "EUR", amountMinor: 2000 });
  });

  it("a failed offers read: logged by code, no row priced, the result still read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeClient([{ slug: "whats-the-word", ...paid, offers: { EUR: 2000 } }], { offersFail: true });
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect(log).toHaveBeenCalledWith("course_offers read:", "42501");
    expect(live["whats-the-word"]?.offer).toBeNull();
    expect(live["whats-the-word"]?.firstOpenLessonSlug).toBe("free");
  });

  it("a failed state call made only for a price costs that row its price; the walk is unaffected", async () => {
    const { client } = fakeClient([
      { slug: "whats-the-word", ...paid, offers: { EUR: 2000 } },
      { slug: "talking-about-nothing", ...paid, offers: { EUR: 2000 }, statesFail: true },
    ]);
    const { live } = await readQuizLiveState(client, p1(), ON);
    expect(live["talking-about-nothing"]?.offer).toBeNull();
    expect(live["whats-the-word"]?.offer).toEqual({ currency: "EUR", amountMinor: 2000 });
  });

  it("a failure in the start walk still throws", async () => {
    const { client } = fakeClient([{ slug: "whats-the-word", ...paid, offers: { EUR: 2000 }, statesFail: true }]);
    await expect(readQuizLiveState(client, p1(), ON)).rejects.toThrow("boom");
  });

  it("prices the songs card's rows when it shows, and never p1's fallback courses that are not rows", async () => {
    const result = resolved("g=fun&l=3"); // the songs showcase; p1 is only the fallback
    expect(rowSlugs(result)).not.toContain("whats-the-word");
    const { client, calls } = fakeClient([
      { slug: "songs-enjoy-the-silence", ...paid, level: "B1", offers: { EUR: 1500 } },
      { slug: "whats-the-word", ...paid, offers: { EUR: 2000 } },
    ]);
    const { live } = await readQuizLiveState(client, result, ON);
    expect(calls).toContain("offers in 1");
    expect(live["songs-enjoy-the-silence"]?.offer).toEqual({ currency: "EUR", amountMinor: 1500 });
    expect(live["whats-the-word"]?.offer).toBeNull();
  });
});
