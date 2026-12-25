import { describe, expect, it } from "vitest";
import { headlineLine, headlineLines, headlineParts, splitHeadline } from "../../alliengll/writingHeadlineCopy";
import { correctedText, HEADLINE_KINDS, hasSilentFix, matchKey, variantOf, writingHeadline, type HeadlineVariant } from "./headline";
import { checkHeadline, withHeadline } from "./headlineText";
import type { RawWritingCheck, StoredWritingCheck } from "./schema";
import { validateWritingCheck } from "./validate";

/**
 * WRITE-012 (check-v3, docs/decisions/0313): the fixed headline a writing check opens with, chosen
 * from stored fields and the check id only.
 */

const at = (body: string, q: string) => ({ start: body.indexOf(q), end: body.indexOf(q) + q.length });
const err = (body: string, quote: string, correction: string) => ({
  quote,
  span: at(body, quote),
  correction,
  category: "grammar" as const,
  explanation: "",
});
const check = (body: string, over: Partial<StoredWritingCheck>): StoredWritingCheck => ({
  v: 1,
  taskFit: "on_task",
  summary: "s",
  strengths: [],
  errors: [],
  mainError: null,
  expressions: [],
  upgrades: [],
  improved: body,
  goal: "g",
  level: "B1",
  ...over,
});
const kindOf = (body: string, over: Partial<StoredWritingCheck>, id = "c1") => writingHeadline(body, check(body, over), id);

/** An id for each variant, found by trying, so each test can pick the one it needs. */
const IDS = new Map<HeadlineVariant, string>();
for (let i = 0; IDS.size < 3; i++) {
  const id = `check-${i}`;
  if (!IDS.has(variantOf(id))) IDS.set(variantOf(id), id);
}
const idFor = (v: HeadlineVariant) => IDS.get(v)!;

describe("variantOf", () => {
  it("is the same for the same id, and reaches all three variants", () => {
    expect(variantOf("8f1c2a5e-0000-4000-8000-000000000001")).toBe(variantOf("8f1c2a5e-0000-4000-8000-000000000001"));
    expect([...IDS.keys()].sort()).toEqual([0, 1, 2]);
  });
});

describe("matchKey", () => {
  it("ignores case, whitespace and punctuation, keeps apostrophes (curly as straight), and turns punctuation into a space", () => {
    expect(matchKey("yesterday i went  to the park")).toBe(matchKey("Yesterday I went to the park."));
    expect(matchKey("I don’t know")).toBe(matchKey("I don't know"));
    expect(matchKey("I dont know")).not.toBe(matchKey("I don't know"));
    expect(matchKey("icecream")).not.toBe(matchKey("ice cream"));
    expect(matchKey("ice-cream")).toBe(matchKey("ice cream"));
  });
});

describe("correctedText", () => {
  it("puts each correction in its span, in any order", () => {
    const body = "Yesterday I go to park.";
    expect(correctedText(body, [err(body, "to park", "to the park"), err(body, "I go", "I went")])).toBe("Yesterday I went to the park.");
  });

  it("is null when two spans overlap", () => {
    const body = "We was happy.";
    expect(correctedText(body, [err(body, "We was", "We were"), err(body, "was happy", "were happy")])).toBeNull();
  });
});

describe("writingHeadline — the five results", () => {
  const body = "Yesterday I go to the park. It was fun.";

  it("off task and partly come from taskFit, whatever the errors", () => {
    expect(kindOf(body, { taskFit: "off_task", improved: "" }).kind).toBe("offTask");
    expect(kindOf(body, { taskFit: "partly", errors: [err(body, "I go", "I went")] }).kind).toBe("partly");
  });

  it("no errors: nothing listed and improved is the text", () => {
    expect(kindOf(body, {}).kind).toBe("noErrors");
  });

  it("one error: one listed and improved is exactly that correction", () => {
    expect(kindOf(body, { errors: [err(body, "I go", "I went")], improved: "Yesterday I went to the park. It was fun." }).kind).toBe("oneError");
  });

  it("has errors: two or more listed, the variant from the id", () => {
    const two = { errors: [err(body, "I go", "I went"), err(body, "the park", "the big park")] };
    for (const v of [0, 1, 2] as const) expect(kindOf(body, two, idFor(v))).toEqual({ kind: "hasErrors", variant: v });
  });

  it("every kind reaches all three variants by id, except has-errors below two listed errors", () => {
    for (const v of [0, 1, 2] as const) {
      expect(kindOf(body, {}, idFor(v)).variant).toBe(v);
      expect(kindOf(body, { taskFit: "partly" }, idFor(v)).variant).toBe(v);
      expect(kindOf(body, { taskFit: "off_task", improved: "" }, idFor(v)).variant).toBe(v);
      expect(kindOf(body, { errors: [err(body, "I go", "I went")], improved: "Yesterday I went to the park. It was fun." }, idFor(v)).variant).toBe(v);
    }
  });

  it("the same id gives the same headline", () => {
    const r = check(body, {});
    expect(checkHeadline("same-id", body, r)).toEqual(checkHeadline("same-id", body, r));
  });
});

describe("writingHeadline — a fix the card does not list", () => {
  it("a typo fixed only in improved is never 'nothing to fix': has errors, variant 0, for every id", () => {
    const body = "I went to the parc. It was fun.";
    for (const v of [0, 1, 2] as const) {
      expect(kindOf(body, { improved: "I went to the park. It was fun." }, idFor(v))).toEqual({ kind: "hasErrors", variant: 0 });
    }
  });

  it("one listed error plus a silent typo fix is never 'one small thing': has errors, variant 0", () => {
    const body = "Yesterday I go to the parc.";
    for (const v of [0, 1, 2] as const) {
      expect(kindOf(body, { errors: [err(body, "I go", "I went")], improved: "Yesterday I went to the park." }, idFor(v))).toEqual({
        kind: "hasErrors",
        variant: 0,
      });
    }
  });

  it("only a missing full stop and a lowercase 'i' is still no errors", () => {
    const body = "yesterday i went to the park";
    expect(kindOf(body, { improved: "Yesterday I went to the park." }).kind).toBe("noErrors");
  });

  it("a misspelled word is a silent fix", () => {
    const body = "I was very tird.";
    expect(kindOf(body, { improved: "I was very tired." }).kind).toBe("hasErrors");
  });

  it("'dont' for 'don't' is a silent fix; a curly apostrophe for a straight one is not", () => {
    expect(kindOf("I dont like rain.", { improved: "I don't like rain." }).kind).toBe("hasErrors");
    expect(kindOf("I don’t like rain.", { improved: "I don't like rain." }).kind).toBe("noErrors");
  });

  it("'icecream' for 'ice cream' is a silent fix", () => {
    expect(kindOf("We ate icecream.", { improved: "We ate ice cream." }).kind).toBe("hasErrors");
  });

  it("whitespace alone is not", () => {
    expect(kindOf("I went home.\n\nIt was  fun.", { improved: "I went home. It was fun." }).kind).toBe("noErrors");
  });

  it("an empty improved is has errors, variant 0", () => {
    for (const v of [0, 1, 2] as const) expect(kindOf("I went home.", { improved: "" }, idFor(v))).toEqual({ kind: "hasErrors", variant: 0 });
  });

  it("overlapping error spans cannot be applied: has errors", () => {
    const body = "We was happy.";
    expect(hasSilentFix(body, { errors: [err(body, "We was", "We were"), err(body, "was happy", "were happy")], improved: "We were happy." })).toBe(true);
  });

  it("an error validate.ts drops (its quote is not in the text) is a silent fix: has errors, not one error", () => {
    const answer = "Yesterday I go to the park and I eated cake.";
    const raw: RawWritingCheck = {
      task_fit: "on_task",
      summary: "s",
      strengths: [],
      errors: [
        { quote: "I go", correction: "I went", category: "grammar", explanation: "Past." },
        // Not in the text as quoted, so validate.ts drops it; improved still fixes it.
        { quote: "I eated a cake", correction: "I ate a cake", category: "grammar", explanation: "Past." },
      ],
      main_error: 0,
      upgrades: [],
      expressions_used: [],
      improved: "Yesterday I went to the park and I ate cake.",
      goal: "g",
    };
    const stored = validateWritingCheck(raw, { answer, expressionsListed: [], level: "B1" });
    expect(stored.errors).toHaveLength(1);
    for (const v of [0, 1, 2] as const) expect(writingHeadline(answer, stored, idFor(v))).toEqual({ kind: "hasErrors", variant: 0 });
  });
});

describe("the headline's words, in both languages", () => {
  it("each kind and variant is the owner's English at B1 or with no level, the Russian draft at A2", () => {
    for (const kind of HEADLINE_KINDS) {
      for (const variant of [0, 1, 2] as const) {
        expect(headlineLine("B1", { kind, variant })).toBe(headlineLines("B1")[kind][variant]);
        expect(headlineLine(null, { kind, variant })).toBe(headlineLines("B2")[kind][variant]);
        expect(headlineLine("A2", { kind, variant })).toMatch(/[а-яё]/i);
        expect(headlineLine("B1", { kind, variant })).not.toMatch(/[а-яё]/i);
      }
    }
  });

  it("puts the chosen line in: one listed error at A2 and B1", () => {
    const body = "Yesterday I go to the park.";
    const one = { errors: [err(body, "I go", "I went")], improved: "Yesterday I went to the park." };
    expect(checkHeadline(idFor(0), body, check(body, one))).toEqual({ lead: "Great job!", rest: "There's just one small thing to fix." });
    expect(checkHeadline(idFor(0), body, check(body, { ...one, level: "A2" }))).toEqual({ lead: "Отлично!", rest: "Осталось исправить одну мелочь." });
  });

  // docs/decisions/0364: a B1/B2 headline follows the page's saved choice; an A2 one is Russian under
  // either; no language (Studio) is English at B1.
  it("follows the page's language at B1 and stays Russian at A2 under either choice", () => {
    const body = "Yesterday I go to the park.";
    const one = { errors: [err(body, "I go", "I went")], improved: "Yesterday I went to the park." };
    const ru = { lead: "Отлично!", rest: "Осталось исправить одну мелочь." };
    const en = { lead: "Great job!", rest: "There's just one small thing to fix." };
    expect(checkHeadline(idFor(0), body, check(body, one), "ru")).toEqual(ru);
    expect(checkHeadline(idFor(0), body, check(body, one), "en")).toEqual(en);
    expect(checkHeadline(idFor(0), body, check(body, one))).toEqual(en);
    expect(checkHeadline(idFor(0), body, check(body, { ...one, level: "A2" }), "en")).toEqual(ru);
    expect(checkHeadline(idFor(0), body, check(body, { ...one, level: "A2" }), "ru")).toEqual(ru);
    const view = { id: idFor(0), status: "done" as const, body, result: check(body, one), headline: null };
    expect(withHeadline(view, "ru").headline).toEqual(ru);
    expect(withHeadline(view).headline).toEqual(en);
    for (const kind of HEADLINE_KINDS) {
      for (const variant of [0, 1, 2] as const) {
        expect(headlineLine("B2", { kind, variant }, "ru")).toBe(headlineLine("A2", { kind, variant }));
        expect(headlineLine("B2", { kind, variant }, "en")).toBe(headlineLine("B2", { kind, variant }));
      }
    }
  });

  it("off task replaces the old 'doesn't answer the task' line, in both languages", () => {
    const off = check("My cat is grey.", { taskFit: "off_task", improved: "" });
    expect(checkHeadline(idFor(2), "My cat is grey.", off)).toEqual({
      lead: "Thanks for writing!",
      rest: "This went in a different direction, so let's try the task once more.",
    });
    expect(checkHeadline(idFor(2), "My cat is grey.", { ...off, level: "A2" })).toEqual({
      lead: "Спасибо за текст!",
      rest: "Он ушёл в другую сторону, поэтому давай попробуем задание ещё раз.",
    });
  });

  it("splits every line, in both languages, into a first sentence and a non-empty rest that join back into it", () => {
    for (const level of ["A2", "B1"]) {
      for (const kind of HEADLINE_KINDS) {
        for (const variant of [0, 1, 2] as const) {
          const line = headlineLine(level, { kind, variant });
          const { lead, rest } = headlineParts(level, { kind, variant });
          expect(`${lead} ${rest}`).toBe(line);
          expect(rest).not.toBe("");
          expect(lead).toMatch(/[.!?]$/);
          expect(lead).not.toMatch(/[.!?]\s/);
        }
      }
    }
  });

  it("a line of one sentence is all lead", () => {
    expect(splitHeadline("Well done!")).toEqual({ lead: "Well done!", rest: "" });
  });

  it("the Russian 'no errors' lines never say there are no mistakes (A2 leaves small ones out on purpose)", () => {
    for (const line of headlineLines("A2").noErrors) expect(line).not.toMatch(/ошиб|без единой/i);
  });

  it("withHeadline adds the line to a done view and none to a view with no result", () => {
    const body = "I went home.";
    const done = withHeadline({ id: idFor(1), status: "done", body, result: check(body, {}), headline: null });
    expect(done.headline).toEqual({ lead: "Spot on!", rest: "Clear, complete and correct." });
    expect(withHeadline({ id: "c", status: "pending", body, result: null, headline: { lead: "x", rest: "" } }).headline).toBeNull();
  });
});
