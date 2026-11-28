import { describe, expect, it } from "vitest";
import { showResult, type CatalogueStart, type LiveState } from "./playable";
import { resolveQuiz, type QuizResult } from "./resolve";
import { GOALS, type GoalKey } from "./routes";

// The live state of 2026-11-28 (docs/onboarding-quiz.md, "Packages"); lesson
// slugs are each authored file's first lesson.
const LIVE: LiveState = {
  "no-way": { live: true, title: "No way!", level: "A2", firstOpenLessonSlug: "no-way-the-truck" },
  "whats-the-word": { live: true, title: "What's the word?", level: "A2", firstOpenLessonSlug: "round-1-things" },
  "tricky-pairs": { live: true, title: "Tricky Pairs", level: "A2", firstOpenLessonSlug: null },
  "songs-enjoy-the-silence": {
    live: true,
    title: "Learn English With Songs: Depeche Mode “Enjoy the Silence”",
    level: "B1",
    firstOpenLessonSlug: "first-listen",
  },
};
const CATALOGUE: CatalogueStart = { courseSlug: "no-way", title: "No way!", lessonSlug: "no-way-the-truck" };

const single = (goal: GoalKey, level: number): QuizResult => resolveQuiz({ goals: [goal], level, branch: { [goal]: 0 } })!;

describe("showResult, live state of 2026-11-28", () => {
  it("every single-goal cell (Q3 answer 1)", () => {
    const rows: string[] = [];
    for (const goal of GOALS) {
      for (const [label, level] of [["A2", 0], ["B1", 2]] as const) {
        const s = showResult(single(goal, level), LIVE, CATALOGUE);
        for (const r of s.routes) {
          const courses = r.courses.map((c) => `${c.isStart ? "*" : ""}${c.slug}${c.href ? "" : "(soon)"}`).join(", ");
          rows.push(`${goal} ${label} | ${r.route.package} | ${courses} | start ${r.start?.href ?? "none"}${r.nothingPlayable ? " (nothing playable)" : ""}`);
        }
        if (s.songs) rows.push(`${goal} ${label} | songs | ${s.songs.map((c) => c.href).join(", ")} | also fits ${s.result.songs?.alsoFits ?? "-"}`);
        if (s.showSongsNote) rows.push(`${goal} ${label} | songs note shown`);
        if (s.result.nextStep) rows.push(`${goal} ${label} | next step ${s.result.nextStep}`);
      }
    }
    console.log(rows.join("\n"));
    expect(rows.length).toBeGreaterThanOrEqual(12);
  });

  it("links a live course, marks the rest Coming soon with the spec's title", () => {
    const s = showResult(single("talk", 0), LIVE, CATALOGUE);
    expect(s.routes[0].courses).toEqual([
      { slug: "no-way", title: "No way!", href: "/courses/no-way", isStart: true },
      { slug: "fine-thanks-and-you", title: "Fine, thanks. And you?", href: null, isStart: false },
      { slug: "whats-the-word", title: "What's the word?", href: "/courses/whats-the-word", isStart: false },
      { slug: "talking-about-nothing", title: "Talking About Nothing", href: null, isStart: false },
    ]);
    expect(s.routes[0].start).toEqual({ href: "/courses/no-way/no-way-the-truck", courseSlug: "no-way", title: "No way!" });
    expect(s.routes[0].nothingPlayable).toBe(false);
  });

  it("starts at the first playable course in display order, not the start course", () => {
    // talk + A2, answer 2 starts at fine-thanks-and-you (not live): no-way is next.
    const r = resolveQuiz({ goals: ["talk"], level: 0, branch: { talk: 1 } })!;
    expect(showResult(r, LIVE, CATALOGUE).routes[0].start?.courseSlug).toBe("no-way");
  });

  it("a live course with no open lesson is linked but not playable", () => {
    const s = showResult(single("talk", 2), LIVE, CATALOGUE); // p4, starts at drama-queen
    expect(s.routes[0].courses.find((c) => c.slug === "tricky-pairs")?.href).toBe("/courses/tricky-pairs");
    expect(s.routes[0].nothingPlayable).toBe(true);
    expect(s.routes[0].start?.courseSlug).toBe("no-way"); // p1's first playable
  });

  it("falls back to the catalogue course, then to none", () => {
    const r = single("grammar", 0);
    const noP1: LiveState = { "songs-enjoy-the-silence": LIVE["songs-enjoy-the-silence"] };
    const cat = { courseSlug: "songs-enjoy-the-silence", title: "Songs", lessonSlug: "first-listen" };
    expect(showResult(r, noP1, cat).routes[0]).toMatchObject({
      nothingPlayable: true,
      start: { href: "/courses/songs-enjoy-the-silence/first-listen", courseSlug: "songs-enjoy-the-silence", title: "Songs" },
    });
    expect(showResult(r, {}, null).routes[0]).toMatchObject({ nothingPlayable: true, start: null });
  });

  it("an entry with live: false counts as not live", () => {
    const off: LiveState = { "no-way": { ...LIVE["no-way"]!, live: false } };
    const s = showResult(single("natural", 0), off, null);
    expect(s.routes[0].courses[0]).toEqual({ slug: "no-way", title: "No way!", href: null, isStart: true });
    expect(s.routes[0].start).toBeNull();
  });

  it("the songs showcase lists live song courses only", () => {
    const s = showResult(single("fun", 2), LIVE, CATALOGUE);
    expect(s.routes).toEqual([]);
    expect(s.songs).toEqual([
      {
        slug: "songs-enjoy-the-silence",
        title: "Learn English With Songs: Depeche Mode “Enjoy the Silence”",
        href: "/courses/songs-enjoy-the-silence",
        isStart: false,
      },
    ]);
    expect(showResult(single("talk", 2), LIVE, CATALOGUE).songs).toBeNull();
  });

  it("the songs note shows for fun + A2 only while no A2 song course is live", () => {
    expect(showResult(single("fun", 0), LIVE, CATALOGUE).showSongsNote).toBe(true);
    const withA2: LiveState = {
      ...LIVE,
      "songs-lonely-day": { live: true, title: "Lonely Day", level: "A2", firstOpenLessonSlug: "l1" },
    };
    expect(showResult(single("fun", 0), withA2, CATALOGUE).showSongsNote).toBe(false);
    expect(showResult(single("natural", 0), LIVE, CATALOGUE).showSongsNote).toBe(false);
  });
});
