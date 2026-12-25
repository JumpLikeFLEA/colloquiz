import { describe, expect, it } from "vitest";
import { fillTemplate } from "./fillTemplate";
import { templateParts, templateSlots } from "./templateParts";

describe("fillTemplate", () => {
  it("puts each value where its placeholder is, in either language's order", () => {
    expect(fillTemplate("Exercise {n} of {m}", { n: 2, m: 8 })).toBe("Exercise 2 of 8");
    expect(fillTemplate("Задание {n} из {m}", { n: 2, m: 8 })).toBe("Задание 2 из 8");
    expect(fillTemplate("{items} left", { items: "3 exercises" })).toBe("3 exercises left");
    expect(fillTemplate("Осталось {items}", { items: "3 задания" })).toBe("Осталось 3 задания");
  });

  it("fills a placeholder used twice, and leaves one it was not given as written", () => {
    expect(fillTemplate("{n} / {n}", { n: 4 })).toBe("4 / 4");
    expect(fillTemplate("See {n} more", {})).toBe("See {n} more");
  });

  it("returns a template with no placeholder unchanged", () => {
    expect(fillTemplate("Check", { n: 1 })).toBe("Check");
  });
});

describe("templateParts", () => {
  it("cuts a line at its slots, keeping the text around them", () => {
    expect(templateParts("I am 13 or over and agree to the {terms} and {privacy}")).toEqual([
      { text: "I am 13 or over and agree to the " },
      { slot: "terms" },
      { text: " and " },
      { slot: "privacy" },
    ]);
    expect(templateParts("Он откроется {date}.")).toEqual([{ text: "Он откроется " }, { slot: "date" }, { text: "." }]);
  });

  it("drops the empty text between adjacent slots and around a lone slot", () => {
    expect(templateParts("{a}{b}")).toEqual([{ slot: "a" }, { slot: "b" }]);
    expect(templateParts("{a}")).toEqual([{ slot: "a" }]);
    expect(templateParts("plain")).toEqual([{ text: "plain" }]);
  });
});

describe("templateSlots", () => {
  it("lists each placeholder once, in order", () => {
    expect(templateSlots("{n} / {max}, {n}")).toEqual(["n", "max"]);
    expect(templateSlots("none")).toEqual([]);
  });
});
