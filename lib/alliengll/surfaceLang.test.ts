import { describe, expect, it } from "vitest";
import { BOUNDARY_LANG, DEFAULT_SURFACE_LANG, pageLangForPath, parseSurfaceLang } from "./surfaceLang";

describe("parseSurfaceLang", () => {
  it.each([
    ["ru", "ru"],
    ["en", "en"],
  ] as const)("keeps a saved %s", (value, expected) => {
    expect(parseSurfaceLang(value)).toBe(expected);
  });

  it.each([[undefined], [""], ["RU"], ["de"], ["ru;"]])("falls back to the default for %j", (value) => {
    expect(parseSurfaceLang(value)).toBe(DEFAULT_SURFACE_LANG);
  });

  it("defaults to English", () => {
    expect(DEFAULT_SURFACE_LANG).toBe("en");
  });
});

describe("pageLangForPath by route", () => {
  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the catalogue page (0277)", (saved) => {
    expect(pageLangForPath("/courses", saved)).toBe(saved);
    expect(pageLangForPath("/courses/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on a course page", (saved) => {
    expect(pageLangForPath("/courses/future-imperfect", saved)).toBe(saved);
    expect(pageLangForPath("/courses/future-imperfect/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the onboarding quiz, with or without a trailing slash", (saved) => {
    expect(pageLangForPath("/start", saved)).toBe(saved);
    expect(pageLangForPath("/start/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the practice picker, and only for a2 and b1", (saved) => {
    expect(pageLangForPath("/practice/a2", saved)).toBe(saved);
    expect(pageLangForPath("/practice/b1/", saved)).toBe(saved);
    expect(pageLangForPath("/practice/b2", saved)).toBe("ru");
    expect(pageLangForPath("/practice", saved)).toBe("ru");
    expect(pageLangForPath("/practice/a2/x", saved)).toBe("ru");
  });

  it("does not claim a path under /start", () => {
    expect(pageLangForPath("/start/x", "en")).toBe("ru");
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the secret dino game (0278), and nothing under it", (saved) => {
    expect(pageLangForPath("/dino", saved)).toBe(saved);
    expect(pageLangForPath("/dino/", saved)).toBe(saved);
    expect(pageLangForPath("/dino/x", saved)).toBe("ru");
    expect(pageLangForPath("/dinosaur", saved)).toBe("ru");
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on a course-complete share page", (saved) => {
    expect(pageLangForPath("/completed/future-imperfect", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("is always English on a lesson page, whatever was saved (%s)", (saved) => {
    expect(pageLangForPath("/courses/future-imperfect/true-or-false", saved)).toBe("en");
    expect(pageLangForPath("/courses/future-imperfect/true-or-false/", saved)).toBe("en");
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice on the checkout and return pages (%s)", (saved) => {
    expect(pageLangForPath("/courses/future-imperfect/buy", saved)).toBe(saved);
    expect(pageLangForPath("/courses/future-imperfect/purchase", saved)).toBe(saved);
    expect(pageLangForPath("/courses/future-imperfect/purchase/", saved)).toBe(saved);
    expect(pageLangForPath("/packages/p1/buy", saved)).toBe(saved);
    expect(pageLangForPath("/packages/p1/purchase", saved)).toBe(saved);
    expect(pageLangForPath("/courses/no-way/next", saved)).toBe(saved);
    expect(pageLangForPath("/courses/no-way/next-steps", saved)).toBe("en");
    // Only those two words: a lesson that merely starts with one is still a lesson.
    expect(pageLangForPath("/courses/future-imperfect/buying-things", saved)).toBe("en");
  });

  it.each([["ru"], ["en"]] as const)("is always English on the author's lesson preview, whatever was saved (%s)", (saved) => {
    expect(pageLangForPath("/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca", saved)).toBe("en");
    expect(pageLangForPath("/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca/", saved)).toBe("en");
    // AUTH-029 (docs/decisions/0324): its Visitor view too.
    expect(pageLangForPath("/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca/visitor", saved)).toBe("en");
    expect(pageLangForPath("/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca/visitor/", saved)).toBe("en");
    // Only those two pages: anything else under /preview is the 404's Russian.
    expect(pageLangForPath("/preview", saved)).toBe("ru");
    expect(pageLangForPath("/preview/lessons/x/y", saved)).toBe("ru");
    expect(pageLangForPath("/preview/lessons/x/visitor/y", saved)).toBe("ru");
  });

  // docs/decisions/0363: the invite, join and pass pages carry the switch and follow the saved
  // choice. Before, /invite was always English and /join, /pass fell through to the 404's Russian
  // while their pages rendered the saved choice.
  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the invite, join and pass pages (0363)", (saved) => {
    for (const page of ["/invite", "/join", "/pass"]) {
      expect(pageLangForPath(`${page}/2f3ea82e286ca70dbcb775895b09d9ca`, saved)).toBe(saved);
      expect(pageLangForPath(`${page}/2f3ea82e286ca70dbcb775895b09d9ca/`, saved)).toBe(saved);
    }
  });

  it.each([["ru"], ["en"]] as const)("keeps /runs, a lesson and the preview English after 0363, whatever was saved (%s)", (saved) => {
    expect(pageLangForPath("/runs/c0050000-0000-4000-8000-0000000000e1", saved)).toBe("en");
    expect(pageLangForPath("/courses/future-imperfect/true-or-false", saved)).toBe("en");
    expect(pageLangForPath("/preview/lessons/2f3ea82e-286c-470d-bcb7-75895b09d9ca", saved)).toBe("en");
  });

  it.each([["ru"], ["en"]] as const)("is always English on the before/after screen, whatever was saved (%s)", (saved) => {
    expect(pageLangForPath("/runs/c0050000-0000-4000-8000-0000000000e1", saved)).toBe("en");
    expect(pageLangForPath("/runs/c0050000-0000-4000-8000-0000000000e1/", saved)).toBe("en");
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the learner home", (saved) => {
    expect(pageLangForPath("/my", saved)).toBe(saved);
    expect(pageLangForPath("/my/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the pages under /my", (saved) => {
    for (const path of ["/my/settings", "/my/settings/", "/my/notebook", "/my/notebook/", "/my/messages", "/my/messages/2f3ea82e286ca70dbcb775895b09d9ca"]) {
      expect(pageLangForPath(path, saved)).toBe(saved);
    }
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the Quiz hub and its four modes (0361)", (saved) => {
    for (const path of ["/my/quiz", "/my/quiz/", "/my/quiz/study", "/my/quiz/test", "/my/quiz/match", "/my/quiz/doors", "/my/quiz/doors/"]) {
      expect(pageLangForPath(path, saved)).toBe(saved);
    }
  });

  it.each([["/my/quiz/x"], ["/my/quiz/study/x"], ["/my/quizzes"]])("does not claim another path under /my/quiz (%s)", (path) => {
    expect(pageLangForPath(path, "en")).toBe("ru");
  });

  it.each([["/courses/a/b/c"], ["/invite"], ["/invite/a/b"], ["/join"], ["/join/a/b"], ["/pass"], ["/pass/a/b"], ["/runs"], ["/runs/a/b"], ["/my/x"], ["/my/settings/x"], ["/my/notebook/x"], ["/my/messages/a/b"], ["/mya"], ["/privacy"], ["/no-such-page"]])(
    "stays Russian anywhere else (%s)",
    (path) => {
      expect(pageLangForPath(path, "en")).toBe("ru");
    },
  );
});

describe("pageLangForPath", () => {
  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the landing page", (saved) => {
    expect(pageLangForPath("/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on the catalogue page (0277)", (saved) => {
    expect(pageLangForPath("/courses", saved)).toBe(saved);
    expect(pageLangForPath("/courses/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("follows the saved choice (%s) on a course page", (saved) => {
    expect(pageLangForPath("/courses/future-imperfect", saved)).toBe(saved);
    expect(pageLangForPath("/courses/future-imperfect/", saved)).toBe(saved);
  });

  it.each([["ru"], ["en"]] as const)("is always English on a lesson page, whatever was saved (%s)", (saved) => {
    expect(pageLangForPath("/courses/future-imperfect/true-or-false", saved)).toBe("en");
    expect(pageLangForPath("/courses/future-imperfect/true-or-false/", saved)).toBe("en");
  });

  it.each([["/courses/a/b/c"], ["/completed"], ["/completed/a/b"], ["/privacy"], ["/no-such-page"]])(
    "is the boundary language anywhere else (%s)",
    (path) => {
      expect(pageLangForPath(path, "en")).toBe(BOUNDARY_LANG);
    },
  );

  it("keeps the 404 and error pages Russian", () => {
    expect(BOUNDARY_LANG).toBe("ru");
  });
});
