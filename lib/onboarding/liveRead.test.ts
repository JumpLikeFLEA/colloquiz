import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseAnswers } from "./url";
import { resolveQuiz } from "./resolve";
import { showResult } from "./playable";
import { readQuizLiveState, wantedSlugs } from "./liveRead";

interface FakeCourse {
  slug: string;
  title?: string;
  level?: string;
  /** Lesson slugs; each is "open" unless listed in `closed`. */
  lessons?: string[];
  closed?: string[];
}

/** A client that answers the two reads and counts every call. */
function fakeClient(courses: FakeCourse[]) {
  const calls: string[] = [];
  const rows = courses.map((c, i) => ({
    id: `c-${c.slug}`,
    slug: c.slug,
    title: c.title ?? c.slug,
    level: c.level ?? "A2",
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
  return { client: client as unknown as SupabaseClient, calls };
}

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
    const { live, catalogue } = await readQuizLiveState(client, result);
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
    const { live } = await readQuizLiveState(client, result);
    expect(calls).toEqual(["courses in 7", "states c-no-way"]); // p4's 3 + p1's 4: the fallback
    expect(live["tricky-pairs"]?.firstOpenLessonSlug).toBeNull();
    const shown = showResult(result, live, null);
    expect(shown.routes[0].nothingPlayable).toBe(true);
    expect(shown.routes[0].start?.courseSlug).toBe("no-way");
  });

  it("skips a lesson that needs sign-in: the first OPEN lesson, in lesson order", async () => {
    const result = resolved("g=talk&l=1&talk=1");
    const { client } = fakeClient([{ slug: "no-way", lessons: ["a", "b"], closed: ["a"] }]);
    const { live } = await readQuizLiveState(client, result);
    expect(live["no-way"]?.firstOpenLessonSlug).toBe("b");
  });

  it("reads the catalogue only when not even p1 is playable", async () => {
    const result = resolved("g=talk&l=3&talk=2");
    const { client, calls } = fakeClient([
      { slug: "tricky-pairs" },
      { slug: "other-course", lessons: ["x"] },
    ]);
    const { catalogue } = await readQuizLiveState(client, result);
    expect(calls.at(-2)).toBe("courses all");
    expect(catalogue).toEqual({ courseSlug: "other-course", title: "other-course", lessonSlug: "x" });
  });

  it("asks for the songs only when the result shows them", async () => {
    expect(wantedSlugs(resolved("g=talk&l=1&talk=1"))).toHaveLength(4);
    expect(wantedSlugs(resolved("g=fun&l=3"))).toHaveLength(4 + 6);
  });
});
