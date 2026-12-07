import { describe, expect, it } from "vitest";
import {
  buildChips,
  cardTopics,
  filterCourses,
  isEmptySelection,
  matches,
  parseSelection,
  serializeSelection,
  toggleValue,
  EMPTY_SELECTION,
  type CatalogueTopic,
  type FilterSelection,
  type FilterableCourse,
} from "./catalogueFilter";

const topic = (code: string, position: number): CatalogueTopic => ({ code, labelEn: code, labelRu: code, position });
const TOPICS = [topic("travel", 1), topic("songs", 3), topic("conversational", 5), topic("idioms", 7)];

type C = FilterableCourse & { id: string };
const c = (id: string, level: C["level"], price: C["price"], topics: string[]): C => ({ id, level, price, topics });
const COURSES: C[] = [
  c("a2-songs", "A2", "free", ["songs"]),
  c("a2-conv", "A2", "paid", ["conversational"]),
  c("b1-songs", "B1", "free", ["songs", "idioms"]),
  c("b1-travel", "B1", "free", ["travel"]),
  c("b2-conv", "B2", "paid", ["conversational"]),
  c("b2-songs", "B2", "free", ["songs"]),
  c("c1-none", "C1", null, []),
];
// The owner's example: (A2 or B1) and (Songs or Conversational).
const OWNER: FilterSelection = { levels: ["A2", "B1"], topics: ["songs", "conversational"], prices: [] };

describe("parseSelection", () => {
  it("reads the three groups, canonical order", () => {
    expect(parseSelection({ level: "B1,A2", topic: "songs,travel", price: "paid,free" }, TOPICS)).toEqual({
      levels: ["A2", "B1"],
      topics: ["travel", "songs"],
      prices: ["free", "paid"],
    });
  });
  it("drops unknown values, duplicates and wrong case", () => {
    expect(parseSelection({ level: "a2,A2,A2,Z9,b1+,B1 +", topic: "songs,songs,nope,SONGS", price: "FREE,cheap" }, TOPICS)).toEqual({
      levels: ["A2"],
      topics: ["songs"],
      prices: [],
    });
  });
  it("ignores a retired topic: it is not in the active list it is given", () => {
    expect(parseSelection({ topic: "songs,idioms" }, TOPICS.filter((t) => t.code !== "idioms")).topics).toEqual(["songs"]);
  });
  it("takes a repeated parameter and an absent one", () => {
    expect(parseSelection({ level: ["A2", "B1"] }, TOPICS).levels).toEqual(["A2", "B1"]);
    expect(isEmptySelection(parseSelection({}, TOPICS))).toBe(true);
  });
});

describe("serializeSelection", () => {
  it("is canonical and round-trips", () => {
    const s = parseSelection({ level: "B1,A2", topic: "conversational,songs" }, TOPICS);
    const q = serializeSelection(s, TOPICS);
    expect(q).toBe("level=A2,B1&topic=songs,conversational");
    expect(parseSelection(Object.fromEntries(new URLSearchParams(q)), TOPICS)).toEqual(s);
  });
  it("round-trips B1+ through a real query string (0294)", () => {
    const s = parseSelection({ level: "B2,B1+,B1" }, TOPICS);
    expect(s.levels).toEqual(["B1", "B1+", "B2"]);
    const q = serializeSelection(s, TOPICS);
    expect(q).toBe("level=B1,B1%2B,B2");
    expect(parseSelection(Object.fromEntries(new URLSearchParams(q)), TOPICS)).toEqual(s);
  });
  it("is empty for nothing picked", () => {
    expect(serializeSelection(EMPTY_SELECTION, TOPICS)).toBe("");
  });
});

describe("matches / filterCourses", () => {
  it("shows everything with nothing picked", () => {
    expect(filterCourses(COURSES, EMPTY_SELECTION)).toHaveLength(COURSES.length);
  });
  it("owner's example: (A2 or B1) and (Songs or Conversational)", () => {
    expect(filterCourses(COURSES, OWNER).map((x) => x.id)).toEqual(["a2-songs", "a2-conv", "b1-songs"]);
  });
  it("OR within a group", () => {
    expect(filterCourses(COURSES, { ...EMPTY_SELECTION, levels: ["A2", "B2"] }).map((x) => x.id)).toEqual([
      "a2-songs",
      "a2-conv",
      "b2-conv",
      "b2-songs",
    ]);
  });
  it("a price pick excludes a course with no price; nothing picked keeps it", () => {
    expect(matches(COURSES[6], { ...EMPTY_SELECTION, prices: ["free", "paid"] })).toBe(false);
    expect(matches(COURSES[6], EMPTY_SELECTION)).toBe(true);
  });
  it("a topic pick excludes a course with no topics", () => {
    expect(matches(COURSES[6], { ...EMPTY_SELECTION, topics: ["songs"] })).toBe(false);
  });
});

describe("toggleValue", () => {
  it("adds, then removes", () => {
    const on = toggleValue(EMPTY_SELECTION, "topic", "songs");
    expect(on.topics).toEqual(["songs"]);
    expect(toggleValue(on, "topic", "songs").topics).toEqual([]);
  });
});

describe("buildChips", () => {
  it("shows only values a course carries, each counted alone in its group", () => {
    const chips = buildChips(COURSES, TOPICS, EMPTY_SELECTION);
    expect(chips.levels.map((x) => [x.value, x.count])).toEqual([["A2", 2], ["B1", 2], ["B2", 2], ["C1", 1]]);
    expect(chips.topics.map((x) => [x.value, x.count])).toEqual([["travel", 1], ["songs", 3], ["conversational", 2], ["idioms", 1]]);
    expect(chips.prices.map((x) => [x.value, x.count])).toEqual([["free", 4], ["paid", 2]]);
  });
  it("counts an unselected chip against the other groups' picks, its own group replaced", () => {
    const chips = buildChips(COURSES, TOPICS, OWNER);
    expect(chips.levels.find((x) => x.value === "A2")).toMatchObject({ selected: true, count: null });
    // B2 alone, topics songs|conversational: b2-conv, b2-songs
    expect(chips.levels.find((x) => x.value === "B2")).toMatchObject({ selected: false, count: 2 });
    // C1 alone with those topics: none, so a 0 chip
    expect(chips.levels.find((x) => x.value === "C1")).toMatchObject({ selected: false, count: 0 });
    // travel alone, levels A2|B1: b1-travel
    expect(chips.topics.find((x) => x.value === "travel")).toMatchObject({ count: 1 });
    // idioms alone, levels A2|B1: b1-songs
    expect(chips.topics.find((x) => x.value === "idioms")).toMatchObject({ count: 1 });
    // free with the owner's example: a2-songs, b1-songs; paid: a2-conv
    expect(chips.prices.find((x) => x.value === "free")).toMatchObject({ count: 2 });
    expect(chips.prices.find((x) => x.value === "paid")).toMatchObject({ count: 1 });
  });
  it("hides a group with fewer than two chips, and a chip no course carries", () => {
    const same = [c("x", "A2", "free", ["songs"]), c("y", "A2", "free", ["songs"])];
    const chips = buildChips(same, TOPICS, EMPTY_SELECTION);
    expect(chips).toEqual({ levels: [], topics: [], prices: [] });
    expect(buildChips(COURSES, TOPICS, EMPTY_SELECTION).levels.map((x) => x.value)).not.toContain("A1");
  });
  it("keeps a selected chip nobody carries, so a link can be undone", () => {
    const chips = buildChips(COURSES, TOPICS, { ...EMPTY_SELECTION, levels: ["A1"] });
    expect(chips.levels.find((x) => x.value === "A1")).toMatchObject({ selected: true });
  });
});

describe("cardTopics", () => {
  it("puts selected topics first, then position order; drops unknown codes", () => {
    expect(cardTopics(["travel", "songs", "idioms", "gone"], TOPICS, ["idioms"]).map((t) => t.code)).toEqual([
      "idioms",
      "travel",
      "songs",
    ]);
  });
  it("is position order with nothing selected", () => {
    expect(cardTopics(["idioms", "travel"], TOPICS, []).map((t) => t.code)).toEqual(["travel", "idioms"]);
  });
});
