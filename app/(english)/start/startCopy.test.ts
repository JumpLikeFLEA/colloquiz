import { describe, expect, it } from "vitest";
import { BRANCHES, GOALS, LEVEL_BY_ANSWER, PACKAGES, branchAnswerCount, type BranchKey, type PackageKey } from "@/lib/onboarding/routes";
import { fill, lowerFirst, quoted, startCopy } from "./startCopy";

describe("startCopy", () => {
  it.each(["en", "ru"] as const)("%s has a question for every goal, level answer, branch answer and package", (lang) => {
    const c = startCopy[lang];
    expect(Object.keys(c.q1.options).sort()).toEqual([...GOALS].sort());
    expect(c.q2.options).toHaveLength(LEVEL_BY_ANSWER.length);
    for (const key of Object.keys(BRANCHES) as BranchKey[]) {
      expect(c.branches[key].options, key).toHaveLength(branchAnswerCount(key));
    }
    expect(Object.keys(c.packageNames).sort()).toEqual(Object.keys(PACKAGES).sort());
    for (const key of Object.keys(PACKAGES) as PackageKey[]) expect(c.packageNames[key].length).toBeGreaterThan(0);
  });

  it("has no empty string anywhere, in either language", () => {
    const walk = (v: unknown, path: string): void => {
      if (typeof v === "string") expect(v.trim(), path).not.toBe("");
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    };
    walk(startCopy, "startCopy");
  });

  it("has the same placeholders in both languages for every templated line", () => {
    const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const key of ["stepLabel", "stepLabelGoal", "routeTag", "saidAnswer", "saidGoal", "nextStep", "alsoFits", "nothingPlayable"] as const) {
      expect(placeholders(startCopy.ru[key]), key).toEqual(placeholders(startCopy.en[key]));
    }
  });

  it("reads the spec's pinned lines", () => {
    expect(startCopy.en.q1.title).toBe("What do you need English for most right now?");
    expect(startCopy.ru.q1.title).toBe("Для чего вам сейчас больше всего нужен английский?");
    expect(startCopy.ru.startBadge).toBe("Начните отсюда, урок 1 бесплатно");
    expect(startCopy.en.noGoal).toBe("Pick at least one");
    expect(startCopy.en.tooMany).toBe("You can pick up to two");
  });
});

describe("fill and quoted", () => {
  it("fills named placeholders and leaves unknown ones", () => {
    expect(fill("Question {n} · {goal}", { n: 3, goal: "x" })).toBe("Question 3 · x");
    expect(fill("{a} {b}", { a: "1" })).toBe("1 {b}");
  });

  it("lower-cases the first letter in Russian only", () => {
    expect(lowerFirst("Small talk с коллегами")).toBe("small talk с коллегами");
    expect(quoted("ru", "Для работы")).toBe("для работы");
    expect(quoted("en", "For work")).toBe("For work");
  });
});
