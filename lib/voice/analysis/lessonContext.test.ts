import { describe, expect, it } from "vitest";
import { LESSON_MAX_SECTIONS, lessonContext } from "./lessonContext";

const heading = (id: string, text: string, level: 1 | 2 = 1) => ({ id, kind: "theory", type: "heading", level, text: [{ text }] });
const prose = (id: string, text: string) => ({ id, kind: "theory", type: "prose", text: [{ text }] });

describe("lessonContext (docs/decisions/0262 Decision 2)", () => {
  it("reads the title, the description and the headings at both levels, in order", () => {
    const doc = [heading("h0", "Past simple"), prose("p", "Text."), heading("h1", "Regular verbs"), heading("h2", "went, saw, bought", 2)];
    expect(lessonContext(" Past simple ", "Telling a story\nabout yesterday", doc)).toEqual({
      title: "Past simple",
      about: "Telling a story about yesterday",
      sections: ["Regular verbs", "went, saw, bought"],
    });
  });

  it("gives no context without a title (a failed read), and no sections for a document that does not parse", () => {
    expect(lessonContext(null, "About", [])).toBeNull();
    expect(lessonContext("  ", "About", [])).toBeNull();
    expect(lessonContext("Title", null, "junk")).toEqual({ title: "Title", about: null, sections: [] });
  });

  it("caps the number of sections and de-duplicates them", () => {
    const doc = Array.from({ length: 20 }, (_, i) => heading(`h${i}`, i < 2 ? "Same" : `Section ${i}`));
    const ctx = lessonContext("Title", "", doc)!;
    expect(ctx.sections).toHaveLength(LESSON_MAX_SECTIONS);
    expect(ctx.sections.filter((s) => s === "Same")).toHaveLength(1);
    expect(ctx.about).toBeNull();
  });
});
