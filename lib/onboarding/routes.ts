/**
 * The onboarding quiz as typed data (ONB-001, docs/decisions/0257). This
 * module is `docs/onboarding-quiz.md` transcribed: change both in the same
 * commit. No copy lives here: questions and answers are referred to by key and
 * index (0-based in code; the spec's tables number from 1), and their strings
 * live with the pages (ONB-002). Course titles are data, not copy: a course
 * that is not live shows its title from here.
 */

export type Level = "A2" | "B1";

/** Q1, in list order. "First goal" always means this order, never tap order. */
export const GOALS = ["talk", "travel", "work", "grammar", "natural", "fun"] as const;
export type GoalKey = (typeof GOALS)[number];

export const MAX_GOALS = 2;

/** Q2: answer index → level. Answer 1 counts as A2 while the catalogue starts at A2. */
export const LEVEL_BY_ANSWER: readonly Level[] = ["A2", "A2", "B1", "B1"];

export type PackageKey = "p1" | "p2" | "p3" | "p4" | "p5" | "p6" | "songs";

export interface PackageCourse {
  readonly slug: string;
  readonly title: string;
}

export interface Package {
  readonly key: PackageKey;
  /** The spec's level tag ("B1+" for p6, "B1–B2" for songs). */
  readonly level: string;
  readonly courses: readonly PackageCourse[];
}

export const PACKAGES: Readonly<Record<PackageKey, Package>> = {
  p1: {
    key: "p1",
    level: "A2",
    courses: [
      { slug: "no-way", title: "No way!" },
      { slug: "fine-thanks-and-you", title: "Fine, thanks. And you?" },
      { slug: "whats-the-word", title: "What's the word?" },
      { slug: "talking-about-nothing", title: "Talking About Nothing" },
    ],
  },
  p2: {
    key: "p2",
    level: "A2",
    courses: [
      { slug: "groundhog-day", title: "Groundhog Day" },
      { slug: "groundhog-day-2", title: "Groundhog Day 2: Tuesday" },
      { slug: "what-happened-last-night", title: "What Happened Last Night?" },
      { slug: "where-were-you-at-9-p-m", title: "Where Were You at 9 p.m.?" },
      { slug: "new-year-new-me", title: "New Year, New Me" },
    ],
  },
  p3: {
    key: "p3",
    level: "A2",
    courses: [
      { slug: "your-suitcase-flew-without-you", title: "Your Suitcase Flew Without You" },
      { slug: "one-star", title: "One Star" },
      { slug: "the-key-is-under-the-mat", title: "The Key Is Under the Mat" },
      { slug: "sauce-on-the-side", title: "Sauce on the Side" },
      { slug: "just-smile-and-wave", title: "Just Smile and Wave" },
    ],
  },
  p4: {
    key: "p4",
    level: "B1",
    courses: [
      { slug: "tricky-pairs", title: "Tricky Pairs" },
      { slug: "drama-queen", title: "Drama Queen" },
      { slug: "conspiracy-theory", title: "Conspiracy Theory" },
    ],
  },
  p5: {
    key: "p5",
    level: "B1",
    courses: [
      { slug: "never-have-i-ever", title: "Never Have I Ever" },
      { slug: "how-long-have-you-been-seventeen", title: "How Long Have You Been Seventeen?" },
      { slug: "zombie-apocalypse-plan", title: "The Zombie Apocalypse Plan" },
      { slug: "how-to-gossip-in-english", title: "How to Gossip in English" },
    ],
  },
  p6: {
    key: "p6",
    level: "B1+",
    courses: [
      { slug: "houston-we-have-a-problem", title: "Houston, We Have a Problem" },
      { slug: "pineapple-on-pizza", title: "Pineapple on Pizza" },
      { slug: "explain-your-job-to-grandma", title: "Explain Your Job to Grandma" },
      { slug: "dont-be-like-a-gta-6-npc", title: "Don't Be Like a GTA 6 NPC" },
    ],
  },
  // Titles from each authored file's own `title` (the spec lists slugs only).
  songs: {
    key: "songs",
    level: "B1–B2",
    courses: [
      { slug: "songs-enjoy-the-silence", title: "Learn English With Songs: Depeche Mode “Enjoy the Silence”" },
      { slug: "songs-in-the-end", title: "Learn English With Songs: Linkin Park “In the End”" },
      { slug: "songs-still-waiting", title: "Learn English With Songs: Sum 41 “Still Waiting”" },
      { slug: "songs-the-kids-arent-alright", title: "Learn English With Songs: The Offspring “The Kids Aren't Alright”" },
      { slug: "songs-boulevard-of-broken-dreams", title: "Learn English With Songs: Green Day “Boulevard of Broken Dreams”" },
      { slug: "songs-lonely-day", title: "Learn English With Songs: System of a Down “Lonely Day”" },
    ],
  },
};

export type BranchKey = "3A" | "3B" | "3C" | "3D" | "3E" | "3F";

/** A Q3 branch: each answer's start slug, per level the branch is asked at. */
export interface Branch {
  readonly key: BranchKey;
  readonly starts: Readonly<Partial<Record<Level, readonly string[]>>>;
}

export const BRANCHES: Readonly<Record<BranchKey, Branch>> = {
  "3A": { key: "3A", starts: { A2: ["no-way", "fine-thanks-and-you", "whats-the-word", "talking-about-nothing"] } },
  "3B": { key: "3B", starts: { B1: ["drama-queen", "tricky-pairs", "conspiracy-theory"] } },
  "3C": {
    key: "3C",
    starts: {
      A2: ["your-suitcase-flew-without-you", "one-star", "sauce-on-the-side", "just-smile-and-wave"],
      B1: ["your-suitcase-flew-without-you", "one-star", "sauce-on-the-side", "just-smile-and-wave"],
    },
  },
  // The same question at both levels; the courses differ.
  "3D": {
    key: "3D",
    starts: {
      B1: ["houston-we-have-a-problem", "pineapple-on-pizza", "explain-your-job-to-grandma", "dont-be-like-a-gta-6-npc"],
      A2: ["whats-the-word", "no-way", "fine-thanks-and-you", "talking-about-nothing"],
    },
  },
  "3E": { key: "3E", starts: { A2: ["groundhog-day", "what-happened-last-night", "where-were-you-at-9-p-m", "new-year-new-me"] } },
  "3F": {
    key: "3F",
    starts: {
      B1: ["never-have-i-ever", "how-long-have-you-been-seventeen", "zombie-apocalypse-plan", "how-to-gossip-in-english"],
    },
  },
};

/** The number of answers a branch offers (the same at every level it is asked at). */
export function branchAnswerCount(branch: BranchKey): number {
  const columns = Object.values(BRANCHES[branch].starts);
  return columns[0]?.length ?? 0;
}

/** One goal × level cell. A package cell names a Q3 branch or a default start. */
export type Cell =
  | {
      readonly kind: "package";
      readonly package: Exclude<PackageKey, "songs">;
      readonly branch?: BranchKey;
      readonly start?: string;
      /** The next-step package line (work + A2 → p6). */
      readonly nextStep?: PackageKey;
      /** The songs note candidate (fun + A2); whether it shows is decided by the live state. */
      readonly songsNote?: true;
    }
  | {
      /** fun + B1: the songs showcase, no Q3, with an also-fits package. */
      readonly kind: "songs";
      readonly alsoFits: PackageKey;
    };

export const CELLS: Readonly<Record<GoalKey, Readonly<Record<Level, Cell>>>> = {
  talk: {
    A2: { kind: "package", package: "p1", branch: "3A" },
    B1: { kind: "package", package: "p4", branch: "3B" },
  },
  travel: {
    A2: { kind: "package", package: "p3", branch: "3C" },
    B1: { kind: "package", package: "p3", branch: "3C" },
  },
  work: {
    A2: { kind: "package", package: "p1", branch: "3D", nextStep: "p6" },
    B1: { kind: "package", package: "p6", branch: "3D" },
  },
  grammar: {
    A2: { kind: "package", package: "p2", branch: "3E" },
    B1: { kind: "package", package: "p5", branch: "3F" },
  },
  natural: {
    A2: { kind: "package", package: "p1", start: "no-way" },
    B1: { kind: "package", package: "p4", branch: "3B" },
  },
  fun: {
    A2: { kind: "package", package: "p1", start: "no-way", songsNote: true },
    B1: { kind: "songs", alsoFits: "p4" },
  },
};

/** The package a cell puts in the result. */
export function cellPackage(cell: Cell): PackageKey {
  return cell.kind === "songs" ? "songs" : cell.package;
}

export function isGoalKey(value: string): value is GoalKey {
  return (GOALS as readonly string[]).includes(value);
}

/** Goals in Q1 list order, whatever order they arrive in. */
export function inListOrder(goals: readonly GoalKey[]): GoalKey[] {
  return GOALS.filter((g) => goals.includes(g));
}
