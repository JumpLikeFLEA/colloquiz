import { describe, expect, it } from "vitest";
import { hiddenExampleIds, withoutHiddenExamples } from "./hiddenExample";

const b = (id: string, kind: string, type: string) => ({ id, kind, type });
const writing = (id: string) => b(id, "task", "writing");
const example = (id: string) => b(id, "theory", "self_check");

describe("hiddenExampleIds (0313 Decision 4)", () => {
  it("hides the self-check directly after each writing task, and only that one", () => {
    const doc = [example("s0"), writing("w1"), example("s1"), example("s2"), b("p", "theory", "prose"), writing("w2"), example("s3")];
    expect([...hiddenExampleIds(doc)]).toEqual(["s1", "s3"]);
  });

  it("keeps a self-check with anything between it and the task, and one after a voice task", () => {
    expect(hiddenExampleIds([writing("w"), b("p", "theory", "prose"), example("s")]).size).toBe(0);
    expect(hiddenExampleIds([b("v", "task", "voice"), example("s")]).size).toBe(0);
    expect(hiddenExampleIds([example("s"), writing("w")]).size).toBe(0);
  });

  it("filters the document in order and leaves a lesson without the pair unchanged", () => {
    const doc = [writing("w1"), example("s1"), b("p", "theory", "prose")];
    expect(withoutHiddenExamples(doc).map((x) => x.id)).toEqual(["w1", "p"]);
    const plain = [b("p", "theory", "prose"), example("s")];
    expect(withoutHiddenExamples(plain)).toEqual(plain);
    expect(withoutHiddenExamples([])).toEqual([]);
  });
});
