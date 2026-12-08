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
  }
});
