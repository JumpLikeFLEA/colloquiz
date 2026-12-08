import { describe, expect, it } from "vitest";
import { parseItem, type Item, type MatchingItem, type OrderingItem, type SelectionGridItem, type SelectionItem, type SlotsItem } from "../../items";
import { PLAYGROUND_EXAMPLES } from "../../items/__fixtures__/playgroundExamples";
import { parseLessonDocument } from "../../lessons/parseLessonDocument";
import { buildMatchingResponse } from "../matchingResponse";
import { buildOrderingResponse } from "../orderingResponse";
import { buildSelectionGridResponse, buildSelectionResponse } from "../selectionResponse";
import { buildSlotsResponse, buildSlotsResponseFromChips } from "../slotsResponse";
import { attemptsSince, latestAnswers, restoreAnswer, type RecordedAttempt } from "./index";
import { restoreMatching } from "./matching";
import { restoreOrdering } from "./ordering";
import { restoreSelection } from "./selection";
import { restoreSelectionGrid } from "./selectionGrid";
import { restoreSlots } from "./slots";

// Fixtures are built through parse, never hand-constructed (lib/items convention),
// and every stored response below is made by the builder its renderer calls on Check.
function parsed<T extends Item>(raw: unknown): T {
  const r = parseItem(raw);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.item as T;
}
const raw = (type: string) => PLAYGROUND_EXAMPLES.find((e) => (e.raw as { type: string }).type === type)!.raw as {
  id: string;
  type: string;
  payload: Record<string, unknown>;
};

const selection = parsed<SelectionItem>(raw("selection"));
const grid = parsed<SelectionGridItem>(raw("selection_grid"));
const ordering = parsed<OrderingItem>(raw("ordering"));
const matching = parsed<MatchingItem>(raw("matching"));
const sort = parsed<MatchingItem>({
  id: "sort",
  type: "matching",
  payload: {
    prompt: "Sort.",
    presentation: "sort",
    left: [
      { id: "s1", content: { kind: "text", text: "cat" } },
      { id: "s2", content: { kind: "text", text: "dog" } },
      { id: "s3", content: { kind: "text", text: "oak" } },
    ],
    right: [
      { id: "animal", content: { kind: "text", text: "Animals" } },
      { id: "tree", content: { kind: "text", text: "Trees" } },
    ],
    pairs: [
      { id: "p1", left: "s1", right: "animal", explanationRef: "e" },
      { id: "p2", left: "s2", right: "animal", explanationRef: "e" },
      { id: "p3", left: "s3", right: "tree", explanationRef: "e" },
    ],
    explanations: { e: "Because." },
  },
});
const typed = parsed<SlotsItem>(raw("slots"));
const drag = parsed<SlotsItem>({
  ...raw("slots"),
  id: "drag",
  payload: {
    ...raw("slots").payload,
    input: "drag",
    gaps: [
      { id: "g1", acceptedAnswers: ["on"], explanationRef: "gap-1-exp" },
      { id: "g2", acceptedAnswers: ["on"], explanationRef: "gap-2-exp" },
      { id: "g3", acceptedAnswers: ["go"], explanationRef: "gap-1-exp" },
    ],
    prompt: "A ___ B ___ C ___.",
  },
});

describe("per-type restore, from each renderer's own stored response", () => {
  it("selection", () => {
    expect(restoreSelection(selection, buildSelectionResponse(["c"]))).toEqual(["c"]);
    expect(restoreSelection(selection, buildSelectionResponse([]))).toEqual([]);
    expect(restoreSelection(selection, { selectedOptionIds: ["zz"] })).toBeNull();
    expect(restoreSelection(selection, { selectedOptionIds: ["a", "a"] })).toBeNull();
    expect(restoreSelection(selection, ["a"])).toBeNull();
  });

  it("selection_grid", () => {
    const answers = new Map([["row-1", false], ["row-3", true]]);
    expect(restoreSelectionGrid(grid, buildSelectionGridResponse(answers))).toEqual(answers);
    expect(restoreSelectionGrid(grid, [{ rowId: "nope", answer: true }])).toBeNull();
    expect(restoreSelectionGrid(grid, [{ rowId: "row-1", answer: "yes" }])).toBeNull();
  });

  it("ordering", () => {
    const order = ["w3", "w1", "w2", "w4"];
    expect(restoreOrdering(ordering, buildOrderingResponse(order))).toEqual(order);
    expect(restoreOrdering(ordering, { order: ["w1", "w2", "w3"] })).toBeNull();
    expect(restoreOrdering(ordering, { order: ["w1", "w1", "w2", "w3"] })).toBeNull();
  });

  it("matching, pairs and sort", () => {
    const pairs = new Map([["l1", "r4"], ["l3", "r1"]]);
    expect(restoreMatching(matching, buildMatchingResponse(pairs))).toEqual(pairs);
    const sorted = new Map([["s1", "animal"], ["s2", "animal"], ["s3", "animal"]]);
    expect(restoreMatching(sort, buildMatchingResponse(sorted))).toEqual(sorted);
    expect(restoreMatching(matching, [{ left: "l1", right: "gone" }])).toBeNull();
    expect(restoreMatching(matching, [{ left: "l1", right: "r1" }, { left: "l1", right: "r2" }])).toBeNull();
  });

  it("slots, typed: the text as typed", () => {
    const answers = new Map([["gap-1", "  Goes "], ["gap-2", ""]]);
    expect(restoreSlots(typed, buildSlotsResponse(answers))).toEqual(answers);
    expect(restoreSlots(typed, [{ gapId: "gap-9", answer: "x" }])).toBeNull();
  });

  it("slots, drag: each text back to a free chip, own chip first", () => {
    const chipText = new Map([["g1", "on"], ["g2", "on"], ["g3", "go"]]);
    // Gap 1 holds gap 3's chip, gap 3 gap 2's, gap 2 gap 1's: texts repeat, chips must not.
    const placed = new Map([["g1", "g3"], ["g3", "g2"], ["g2", "g1"]]);
    const restored = restoreSlots(drag, buildSlotsResponseFromChips(placed, chipText))!;
    expect([...restored.keys()].sort()).toEqual(["g1", "g2", "g3"]);
    expect(new Set(restored.values()).size).toBe(3);
    for (const [gapId, chipId] of restored) expect(chipText.get(chipId)).toBe(chipText.get(placed.get(gapId)!));
    // A text no chip has.
    expect(restoreSlots(drag, [{ gapId: "g1", answer: "under" }])).toBeNull();
    // More "go"s than "go" chips.
    expect(restoreSlots(drag, [{ gapId: "g1", answer: "go" }, { gapId: "g2", answer: "go" }])).toBeNull();
  });
});

describe("restoreAnswer", () => {
  it("re-scores the response against the item and returns the renderer's state", () => {
    const restored = restoreAnswer(selection, buildSelectionResponse(["b"]), "k");
    expect(restored).toMatchObject({ type: "selection", key: "k", state: ["b"], result: { earned: 1, possible: 1 } });
  });

  it("is null for a missing, malformed or impossible response, never a throw", () => {
    for (const bad of [undefined, null, 7, "x", { selectedOptionIds: "b" }, { selectedOptionIds: ["zz"] }]) {
      expect(restoreAnswer(selection, bad)).toBeNull();
    }
    expect(restoreAnswer(ordering, { order: ["w1"] })).toBeNull();
  });
});

describe("latestAnswers", () => {
  const V1 = "11111111-1111-4111-8111-111111111111";
  const V2 = "22222222-2222-4222-8222-222222222222";
  const doc = (() => {
    const r = parseLessonDocument([
      { id: "t", kind: "theory", type: "prose", text: [{ text: "Hi." }] },
      { ...(raw("selection") as object), id: "q1", kind: "practice" },
      { ...(raw("ordering") as object), id: "q2", kind: "practice" },
    ]);
    if (!r.ok) throw new Error("fixture");
    return r.document;
  })();
  const at = (block: string, response: unknown, when: string, version = V1): RecordedAttempt => ({
    lessonVersionId: version,
    blockId: block,
    earned: 0,
    possible: 1,
    id: `${block}-${when}`,
    at: when,
    response,
  });

  it("restores the latest attempt per exercise, even when an earlier one scored higher", () => {
    const out = latestAnswers(doc, V1, [
      at("q1", { selectedOptionIds: ["b"] }, "2026-12-01T10:00:00Z"),
      at("q1", { selectedOptionIds: ["a"] }, "2026-12-02T10:00:00Z"),
    ]);
    expect(out.q1).toMatchObject({ state: ["a"], result: { earned: 0 } });
    expect(out.q2).toBeUndefined();
  });

  it("ignores another version, a block that is not an exercise, and an unreadable latest answer", () => {
    const out = latestAnswers(doc, V1, [
      at("q1", { selectedOptionIds: ["b"] }, "2026-12-01T10:00:00Z", V2),
      at("t", { selectedOptionIds: ["b"] }, "2026-12-01T10:00:00Z"),
      at("q2", { order: ["w1", "w2", "w3", "w4"] }, "2026-12-01T10:00:00Z"),
      at("q2", { order: ["junk"] }, "2026-12-02T10:00:00Z"),
    ]);
    expect(out).toEqual({});
  });

  it("does not fall back to an older answer when the latest has no response", () => {
    const out = latestAnswers(doc, V1, [
      at("q1", { selectedOptionIds: ["b"] }, "2026-12-01T10:00:00Z"),
      { ...at("q1", undefined, "2026-12-02T10:00:00Z") },
    ]);
    expect(out.q1).toBeUndefined();
  });

  it("restores nothing without a version (the preview and the demo)", () => {
    expect(latestAnswers(doc, "", [at("q1", { selectedOptionIds: ["b"] }, "2026-12-01T10:00:00Z")])).toEqual({});
  });
});

describe("attemptsSince", () => {
  const list = [{ at: "2026-12-01T10:00:00Z" }, { at: "2026-12-03T10:00:00Z" }, {}];
  it("keeps everything without a retake", () => {
    expect(attemptsSince(list, null)).toHaveLength(3);
  });
  it("keeps attempts at or after the retake; one with no time is older", () => {
    expect(attemptsSince(list, "2026-12-03T10:00:00Z")).toEqual([{ at: "2026-12-03T10:00:00Z" }]);
  });
});
