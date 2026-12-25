import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { HomeCourseCard } from "@/lib/learnerHomeData";
import { pickMain } from "@/lib/myLearning/home";
import { MainBlock } from "./MainBlock";

/** Six lessons, the first two complete, Continue on the third. No cover, so the level tile draws. */
const card: HomeCourseCard = {
  course: { id: "c1", slug: "one-star", title: "One Star", level: "A2", coverImageUrl: null, format: "self_paced" },
  enrolments: [],
  granted: true,
  progress: { attempted: 2, total: 6, averagePercent: 80 },
  continueLesson: { slug: "l3", title: "Lesson three" },
  lastOpenedAt: "2026-12-20T10:00:00Z",
  lessons: Array.from({ length: 6 }, (_, i) => ({ slug: `l${i + 1}`, title: `Lesson ${i + 1}`, complete: i < 2, open: true })),
};

function render(lang: "en" | "ru") {
  document.body.innerHTML = renderToStaticMarkup(<MainBlock lang={lang} main={pickMain([card])} />);
  return document.body.querySelector('[data-my="main"]') as HTMLElement;
}

describe("MainBlock, Continue (0362)", () => {
  it("draws 2 complete lessons in bg-brand, the current one in bg-highlight, then 3 in bg-card", () => {
    const segs = [...render("en").querySelectorAll("[data-segment]")];
    const fill = (el: Element) => ["bg-brand", "bg-highlight", "bg-card"].find((c) => el.classList.contains(c));
    expect(segs.map(fill)).toEqual(["bg-brand", "bg-brand", "bg-highlight", "bg-card", "bg-card", "bg-card"]);
  });

  it("says which lesson of how many, and opens the Continue lesson", () => {
    const block = render("en");
    expect(block.dataset.main).toBe("continue");
    expect(block.textContent).toContain("Lesson 3 of 6");
    expect(block.querySelector("h2")?.textContent).toBe("One Star");
    const button = [...block.querySelectorAll("a")].find((a) => a.textContent === "Continue the lesson");
    expect(button?.getAttribute("href")).toBe("/courses/one-star/l3");
    expect(render("ru").textContent).toContain("Урок 3 из 6");
  });

  it("never shows the average score (two numbers, never blended)", () => {
    expect(render("en").textContent).not.toContain("80");
  });
});
