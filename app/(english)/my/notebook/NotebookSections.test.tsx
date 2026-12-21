import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fix, word } from "@/lib/notebook/fixtures";
import { notebookView, type NotebookInput } from "@/lib/notebook/notebookView";

// The Server Actions are the RPCs' callers; this test is about the rows, so they never run.
vi.mock("./actions", () => ({ deleteNotebookItem: vi.fn() }));
vi.mock("./vocabActions", () => ({ editWord: vi.fn(), deleteWord: vi.fn(), addFixWord: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const { ListSection, RecordRow } = await import("./NotebookSections");
const { notebookCopy } = await import("./notebookCopy");

afterEach(cleanup);

const input: NotebookInput = {
  entries: [
    fix({ id: "f1", createdAt: "2026-11-02T10:00:00Z", explanation: "Past simple for a finished time.\nNot present perfect." }),
    fix({ id: "f2", createdAt: "2026-11-01T10:00:00Z", quote: "He go", correction: "He goes" }),
    fix({
      id: "f3",
      createdAt: "2026-10-31T10:00:00Z",
      quote: "I need get rid of all this old things",
      correction: "I need to get rid of all these old things",
    }),
  ],
  summaries: [],
  takes: [],
  completion: [],
  courses: [{ id: "c1", slug: "one", title: "Course one" }],
  lessons: [],
  vocabAll: { total: 3, courses: [{ courseId: "c1", title: "Course one", count: 3 }] },
  vocabPage: {
    words: [
      word("got rid of", { id: "w1", translation: "избавиться от", context: "I finally got rid of my old sofa." }),
      word("declutter", { id: "w2", note: "my room, every Monday" }),
      word("the thing my teacher said about putting things off until the very last minute", { id: "w3", origin: "import", fitsRule: false }),
    ],
    next: { createdAt: "2026-10-01T10:00:00+00:00", id: "c0020000-0000-4000-8000-000000000009" },
  },
  laterPage: false,
  tab: "fixes",
  course: undefined,
};
const view = notebookView(input);
const vocab = notebookView({ ...input, tab: undefined });

describe("Fixes rows (PROG-025)", () => {
  for (const lang of ["en", "ru"] as const) {
    it(`${lang}: a fix with an explanation folds it in a closed native <details>; one without has none`, () => {
      const { container } = render(<ListSection lang={lang} view={view} />);
      const folds = container.querySelectorAll<HTMLDetailsElement>('details[data-notebook="why"]');
      expect(folds).toHaveLength(1);
      const [fold] = folds;
      expect(fold.open).toBe(false);
      expect(fold.querySelector("summary")!.textContent).toBe(notebookCopy[lang].why + notebookCopy[lang].hideWhy);
      const panel = fold.querySelector("p")!;
      expect(panel.getAttribute("lang")).toBe("en");
      expect(panel.textContent).toBe("Past simple for a finished time.\nNot present perfect.");
      expect(container.textContent).toContain("He goes");
    });

    it(`${lang}: the same explanation stands open for wide screens, and the fold is the narrow one's (0309)`, () => {
      const { container } = render(<ListSection lang={lang} view={view} />);
      const open = container.querySelectorAll('[data-notebook="why-open"]');
      expect(open).toHaveLength(1);
      expect(open[0].querySelector('[lang="en"]')!.textContent).toBe("Past simple for a finished time.\nNot present perfect.");
      // Exactly one of the two copies is displayed at any width.
      expect(open[0].className).toMatch(/(^| )hidden( |$)/);
      expect(open[0].className).toContain("lg:block");
      expect(container.querySelector('details[data-notebook="why"]')!.className).toContain("lg:hidden");
    });

    it(`${lang}: the quote is struck through and only the changed words of the correction are marked`, () => {
      const { container } = render(<ListSection lang={lang} view={view} />);
      const row = container.querySelector('[data-row="f2"]')!;
      expect(row.querySelector("del")!.textContent).toBe("He go");
      const marked = [...row.querySelectorAll(".bg-brand-subtle")].map((e) => e.textContent);
      expect(marked).toEqual(["goes"]);
    });

    it(`${lang}: Delete shares the source's line`, () => {
      const { container } = render(<ListSection lang={lang} view={view} />);
      const line = container.querySelector('[data-row="f2"] [data-notebook-actions] > div')!;
      expect(line.textContent).toContain("Course one");
      expect(line.querySelectorAll("button")).toHaveLength(1);
    });

    it(`${lang}: "+" beside a Better line that fits the word rule; a longer one gets the hint and no "+" (VOC-006)`, () => {
      const { container } = render(<ListSection lang={lang} view={view} />);
      const short = container.querySelector('[data-row="f2"] [data-notebook="fix-to-vocabulary"]')!;
      const plus = short.querySelector("button")!;
      expect(plus.getAttribute("aria-label")).toBe(notebookCopy[lang].addsHint.replace("{phrase}", "He goes"));
      const long = container.querySelector('[data-row="f3"] [data-notebook="fix-to-vocabulary"]')!;
      expect(long.querySelector("button")).toBeNull();
      expect(long.textContent).toContain(notebookCopy[lang].highlightHint);
    });
  }
});

describe("Vocabulary (VOC-006)", () => {
  for (const lang of ["en", "ru"] as const) {
    it(`${lang}: lists words: translation, the pending field, sentence, note, the long note marked`, () => {
      const { container } = render(<ListSection lang={lang} view={vocab} />);
      const m = notebookCopy[lang];
      const rows = container.querySelectorAll("[data-row]");
      expect([...rows].map((r) => r.getAttribute("data-row"))).toEqual(["w1", "w2", "w3"]);
      expect(rows[0].textContent).toContain("избавиться от");
      expect(rows[0].querySelector('[lang="en"].italic')!.textContent).toBe("I finally got rid of my old sofa.");
      expect(rows[0].querySelector('[data-notebook="type-translation"]')).toBeNull();
      expect(rows[0].textContent).not.toContain(m.notInQuiz);
      expect(rows[1].textContent).toContain(m.trPending);
      expect(rows[1].querySelector('[data-notebook="type-translation"]')).not.toBeNull();
      expect(rows[1].textContent).toContain("my room, every Monday");
      expect(rows[2].textContent).toContain(m.notInQuiz);
      expect(rows[2].querySelector('[data-notebook="type-translation"]')).toBeNull();
    });

    it(`${lang}: the tabs are Fixes and Vocabulary; Vocabulary's link has no tab parameter`, () => {
      const { container } = render(<ListSection lang={lang} view={vocab} />);
      const tabs = [...container.querySelectorAll('[data-notebook="tabs"] a')];
      expect(tabs.map((a) => a.getAttribute("href"))).toEqual(["/my/notebook?tab=fixes", "/my/notebook"]);
      expect(tabs[1].getAttribute("aria-current")).toBe("page");
    });

    it(`${lang}: the pager links the older page by cursor; a later page links back to the newest`, () => {
      const first = render(<ListSection lang={lang} view={vocab} />).container;
      expect([...first.querySelectorAll('[data-notebook="pager"] a')].map((a) => a.getAttribute("href"))).toEqual([
        "/my/notebook?before=2026-10-01T10%3A00%3A00%2B00%3A00_c0020000-0000-4000-8000-000000000009",
      ]);
      cleanup();
      const lastPage = notebookView({ ...input, tab: undefined, laterPage: true, vocabPage: { ...input.vocabPage!, next: null } });
      const later = render(<ListSection lang={lang} view={lastPage} />).container;
      expect([...later.querySelectorAll('[data-notebook="pager"] a')].map((a) => a.getAttribute("href"))).toEqual(["/my/notebook"]);
    });

    it(`${lang}: an empty Vocabulary is the canvas's invitation`, () => {
      const empty = notebookView({ ...input, tab: undefined, vocabAll: { total: 0, courses: [] }, vocabPage: { words: [], next: null } });
      const { container } = render(<ListSection lang={lang} view={empty} />);
      const box = container.querySelector('[data-notebook="empty-vocabulary"]')!;
      expect(box.textContent).toContain(notebookCopy[lang].vocabEmptyTitle);
      expect(box.querySelector("a")!.getAttribute("href")).toBe("/courses");
    });

    it(`${lang}: the record is three numbers, words saved last`, () => {
      const { container } = render(<RecordRow lang={lang} view={vocab} />);
      const cells = [...container.querySelectorAll("dl > div")];
      expect(cells.map((c) => c.querySelector("dt")!.textContent)).toEqual([
        notebookCopy[lang].lessonsCompleted,
        notebookCopy[lang].recordingsSent,
        notebookCopy[lang].wordsSaved,
      ]);
      expect(cells[2].querySelector("dd")!.textContent).toBe("3");
    });
  }
});
