import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fix } from "@/lib/notebook/fixtures";
import { notebookView } from "@/lib/notebook/notebookView";

// The Server Actions are the RPCs' callers; this test is about the Fixes rows, so they never run.
vi.mock("./actions", () => ({ deleteNotebookItem: vi.fn(), saveNote: vi.fn() }));

const { ListSection } = await import("./NotebookSections");
const { notebookCopy } = await import("./notebookCopy");

afterEach(cleanup);

const view = notebookView({
  entries: [
    fix({ id: "f1", createdAt: "2026-11-02T10:00:00Z", explanation: "Past simple for a finished time.\nNot present perfect." }),
    fix({ id: "f2", createdAt: "2026-11-01T10:00:00Z", quote: "He go", correction: "He goes" }),
  ],
  summaries: [],
  takes: [],
  completion: [],
  gate: [],
  courses: [{ id: "c1", slug: "one", title: "Course one" }],
  lessons: [],
  tab: "fixes",
  course: undefined,
});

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
  }
});
