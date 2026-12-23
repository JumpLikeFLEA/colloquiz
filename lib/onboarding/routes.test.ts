import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LESSON_SLUG_RE, slugifyLessonTitle } from "../lessonSlug";
import { BRANCHES, CELLS, GOALS, LEVEL_BY_ANSWER, PACKAGES, branchAnswerCount, type BranchKey } from "./routes";

// Transcribed from docs/onboarding-quiz.md, "Goal × level".
const CELL_TABLE = [
  ["talk", "A2", { kind: "package", package: "p1", branch: "3A" }],
  ["talk", "B1", { kind: "package", package: "p4", branch: "3B" }],
  ["travel", "A2", { kind: "package", package: "p3", branch: "3C" }],
  ["travel", "B1", { kind: "package", package: "p3", branch: "3C" }],
  ["work", "A2", { kind: "package", package: "p1", branch: "3D", nextStep: "p6" }],
  ["work", "B1", { kind: "package", package: "p6", branch: "3D" }],
  ["grammar", "A2", { kind: "package", package: "p2", branch: "3E" }],
  ["grammar", "B1", { kind: "package", package: "p5", branch: "3F" }],
  ["natural", "A2", { kind: "package", package: "p1", start: "no-way" }],
  ["natural", "B1", { kind: "package", package: "p4", branch: "3B" }],
  ["fun", "A2", { kind: "package", package: "p1", start: "no-way", songsNote: true }],
  ["fun", "B1", { kind: "songs", alsoFits: "p4" }],
] as const;

// Transcribed from docs/onboarding-quiz.md, "Q3 branches": [branch, level, answer (1-based), start].
const BRANCH_TABLE: readonly [BranchKey, "A2" | "B1", number, string][] = [
  ["3A", "A2", 1, "no-way"],
  ["3A", "A2", 2, "fine-thanks-and-you"],
  ["3A", "A2", 3, "whats-the-word"],
  ["3A", "A2", 4, "talking-about-nothing"],
  ["3B", "B1", 1, "drama-queen"],
  ["3B", "B1", 2, "tricky-pairs"],
  ["3B", "B1", 3, "conspiracy-theory"],
  ...(["A2", "B1"] as const).flatMap((lvl) =>
    (
      [
        [1, "your-suitcase-flew-without-you"],
        [2, "one-star"],
        [3, "sauce-on-the-side"],
        [4, "just-smile-and-wave"],
      ] as const
    ).map(([n, s]) => ["3C", lvl, n, s] as [BranchKey, "A2" | "B1", number, string]),
  ),
  ["3D", "B1", 1, "houston-we-have-a-problem"],
  ["3D", "B1", 2, "pineapple-on-pizza"],
  ["3D", "B1", 3, "explain-your-job-to-grandma"],
  ["3D", "B1", 4, "dont-be-like-a-gta-6-npc"],
  ["3D", "A2", 1, "whats-the-word"],
  ["3D", "A2", 2, "no-way"],
  ["3D", "A2", 3, "fine-thanks-and-you"],
  ["3D", "A2", 4, "talking-about-nothing"],
  ["3E", "A2", 1, "groundhog-day"],
  ["3E", "A2", 2, "what-happened-last-night"],
  ["3E", "A2", 3, "where-were-you-at-9-p-m"],
  ["3E", "A2", 4, "new-year-new-me"],
  ["3F", "B1", 1, "never-have-i-ever"],
  ["3F", "B1", 2, "how-long-have-you-been-seventeen"],
  ["3F", "B1", 3, "zombie-apocalypse-plan"],
  ["3F", "B1", 4, "how-to-gossip-in-english"],
];

// The spec's "(file)" and "(live)" courses, plus tricky-pairs (authored/courses/tricky-pairs.json)
// and three courses imported after the spec: new-year-new-me, your-suitcase-flew-without-you and
// one-star (each authored/courses/<slug>.json), ten more imported on 2026-12-07, and the four the
// What's next spec added or renamed (2026-12-23, docs/decisions/0354; zombie-apocalypse-plan,
// groundhog-day-2 and the-key-is-under-the-mat are the hosted slugs, read that day).
const FILE_SLUGS = new Set([
  "no-way",
  "fine-thanks-and-you",
  "whats-the-word",
  "talking-about-nothing",
  "groundhog-day",
  "what-happened-last-night",
  "new-year-new-me",
  "your-suitcase-flew-without-you",
  "one-star",
  "tricky-pairs",
  "songs-enjoy-the-silence",
  "songs-in-the-end",
  "songs-still-waiting",
  "songs-the-kids-arent-alright",
  "songs-boulevard-of-broken-dreams",
  "songs-lonely-day",
  "conspiracy-theory",
  "drama-queen",
  "explain-your-job-to-grandma",
  "houston-we-have-a-problem",
  "how-long-have-you-been-seventeen",
  "how-to-gossip-in-english",
  "just-smile-and-wave",
  "never-have-i-ever",
  "pineapple-on-pizza",
  "sauce-on-the-side",
  "groundhog-day-2",
  "the-key-is-under-the-mat",
  "zombie-apocalypse-plan",
  "dont-be-like-a-gta-6-npc",
]);

const allCourses = Object.values(PACKAGES).flatMap((p) => p.courses.map((c) => ({ pkg: p.key, ...c })));

describe("routes data", () => {
  it("lists the six goals and the Q2 level map in spec order", () => {
    expect(GOALS).toEqual(["talk", "travel", "work", "grammar", "natural", "fun"]);
    expect(LEVEL_BY_ANSWER).toEqual(["A2", "A2", "B1", "B1"]);
  });

  it.each(CELL_TABLE)("cell %s × %s", (goal, level, expected) => {
    expect(CELLS[goal][level]).toEqual(expected);
  });

  it("has exactly the 12 transcribed cells", () => {
    expect(GOALS.flatMap((g) => Object.keys(CELLS[g]))).toHaveLength(CELL_TABLE.length);
  });

  it.each(BRANCH_TABLE)("branch %s at %s, answer %i starts at %s", (branch, level, n, slug) => {
    expect(BRANCHES[branch].starts[level]?.[n - 1]).toBe(slug);
  });

  it("covers every branch answer and nothing more", () => {
    const total = Object.values(BRANCHES).reduce(
      (sum, b) => sum + Object.values(b.starts).reduce((s, col) => s + (col?.length ?? 0), 0),
      0,
    );
    expect(total).toBe(BRANCH_TABLE.length);
    for (const b of Object.values(BRANCHES)) {
      for (const col of Object.values(b.starts)) expect(col).toHaveLength(branchAnswerCount(b.key));
    }
  });

  it("every cell's branch is asked at that cell's level, and every start is in the cell's package", () => {
    for (const [goal, level] of CELL_TABLE) {
      const cell = CELLS[goal][level];
      if (cell.kind !== "package") continue;
      const slugs = PACKAGES[cell.package].courses.map((c) => c.slug);
      const starts = cell.branch ? BRANCHES[cell.branch].starts[level] : [cell.start];
      expect(starts, `${goal} × ${level}`).toBeDefined();
      for (const s of starts!) expect(slugs).toContain(s);
    }
  });
});

describe("slugs", () => {
  it("match LESSON_SLUG_RE and are unique within their package", () => {
    for (const p of Object.values(PACKAGES)) {
      const slugs = p.courses.map((c) => c.slug);
      expect(new Set(slugs).size, p.key).toBe(slugs.length);
      for (const s of slugs) expect(s).toMatch(LESSON_SLUG_RE);
    }
  });

  it("without a file, equal slugifyLessonTitle(title)", () => {
    const noFile = allCourses.filter((c) => !FILE_SLUGS.has(c.slug));
    for (const c of noFile) expect(c.slug, c.title).toBe(slugifyLessonTitle(c.title));
    console.log(`Slugs with no authored file (${noFile.length}):\n  ${noFile.map((c) => `${c.pkg} ${c.slug}`).join("\n  ")}`);
    expect(noFile.length).toBeGreaterThan(0);
  });

  const dir = path.resolve(import.meta.dirname, "../../authored/courses");
  // authored/ is gitignored: this half runs only where the files are.
  it.skipIf(!existsSync(dir))("with a file, are that file's name and its own slug; without one, have no file", () => {
    for (const c of allCourses) {
      const file = path.join(dir, `${c.slug}.json`);
      expect(existsSync(file), c.slug).toBe(FILE_SLUGS.has(c.slug));
      if (FILE_SLUGS.has(c.slug)) expect(JSON.parse(readFileSync(file, "utf8")).slug).toBe(c.slug);
    }
  });
});
