import { describe, expect, it } from "vitest";
import { OUTSIDE, SOLD_PACKAGES, packageSlugs } from "@/lib/whatsNext/data";
import { outsideBlock, whatsNextCopy } from "./whatsNextCopy";

const PACKAGE_COURSES = SOLD_PACKAGES.flatMap(packageSlugs);

describe.each(["ru", "en"] as const)("whatsNextCopy.%s", (lang) => {
  const c = whatsNextCopy[lang];

  it("has a headline and a pitch for every package course, and nothing extra", () => {
    expect(Object.keys(c.headlines).sort()).toEqual([...PACKAGE_COURSES].sort());
    expect(Object.keys(c.pitches).sort()).toEqual([...PACKAGE_COURSES].sort());
    for (const slug of PACKAGE_COURSES) {
      expect(c.headlines[slug], slug).not.toBe("");
      expect(c.pitches[slug].text, slug).not.toBe("");
      expect(c.pitches[slug].button, slug).not.toBe("");
    }
  });

  it("has every package's name, other-direction label, finished-package block and practice card", () => {
    for (const pkg of SOLD_PACKAGES) {
      expect(c.packageNames[pkg], pkg).toBeTruthy();
      expect(c.otherDirection[pkg], pkg).toBeTruthy();
      expect(c.packageDone[pkg].headline, pkg).toContain(c.packageNames[pkg]);
      expect(c.practiceCards[pkg].text, pkg).toBeTruthy();
    }
  });

  it("has a block for every course outside the packages", () => {
    for (const slug of Object.keys(OUTSIDE)) expect(outsideBlock(c, slug), slug).not.toBeNull();
    expect(outsideBlock(c, "no-way")).toBeNull();
    expect(outsideBlock(c, "constructor")).toBeNull();
  });
});

describe("the practice picker's strings, as the spec words them", () => {
  it("RU", () => {
    const c = whatsNextCopy.ru;
    expect(c.practiceLink("A2")).toBe("Хочу ещё потренироваться на A2");
    expect(c.practiceHeading).toBe("Что хотите потренировать?");
    expect(c.practiceHeadingOne("B1")).toBe("Вот что ещё есть на B1");
  });
  it("EN", () => {
    const c = whatsNextCopy.en;
    expect(c.practiceLink("B1")).toBe("I want more practice at B1");
    expect(c.practiceHeading).toBe("What would you like to practise?");
    expect(c.practiceHeadingOne("A2")).toBe("Here’s what else we have at A2");
  });
});
