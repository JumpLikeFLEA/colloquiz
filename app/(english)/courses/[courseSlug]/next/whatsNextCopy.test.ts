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
