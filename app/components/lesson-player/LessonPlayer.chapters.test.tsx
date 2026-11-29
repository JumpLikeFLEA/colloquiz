import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import { LessonPlayer, practiceRenderer } from "@/app/components/lesson-player";

/**
 * docs/decisions/0264: a level-1 heading and the blocks under it are one
 * collapsible chapter in the player. jsdom does not hide a closed
 * `<details>`'s content, so collapse is asserted on the `open` property.
 */

const mcq = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;

const prose = (id: string, text: string) => ({ id, kind: "theory", type: "prose", text: [{ text }] });
const heading = (id: string, level: 1 | 2, text: string) => ({ id, kind: "theory", type: "heading", level, text: [{ text }] });

const withChapters = [
  prose("intro", "Intro text"),
  heading("ch-a", 1, "Chapter A"),
  prose("a1", "Prose in A"),
  heading("a-sub", 2, "Sub heading"),
  { ...mcq, kind: "practice" },
  heading("ch-b", 1, "Chapter B"),
  prose("b1", "Prose in B"),
];

function renderPlayer(document: unknown[]) {
  return render(<LessonPlayer document={document} attemptId="attempt-1" practiceRenderer={practiceRenderer} />);
}

const chapters = () => Array.from(document.querySelectorAll<HTMLDetailsElement>("details[data-chapter]"));

afterEach(() => cleanup());

describe("LessonPlayer — collapsible chapters (0264)", () => {
  it("a lesson with no level-1 heading renders no chapter at all", () => {
    renderPlayer([prose("p1", "Just prose"), heading("sub", 2, "Only a subheading")]);
    expect(chapters()).toHaveLength(0);
    expect(screen.getByText("Just prose")).toBeTruthy();
  });

  it("groups the blocks under each level-1 heading and leaves the intro flat", () => {
    renderPlayer(withChapters);
    const [a, b] = chapters();
    expect(chapters()).toHaveLength(2);
    expect(a.open && b.open).toBe(true);
    expect(within(a).getByRole("heading", { level: 2, name: "Chapter A" })).toBeTruthy();
    expect(within(a).getByText("Prose in A")).toBeTruthy();
    // A level-2 heading is an ordinary block inside its chapter.
    expect(within(a).getByRole("heading", { level: 3, name: "Sub heading" })).toBeTruthy();
    expect(within(b).getByText("Prose in B")).toBeTruthy();
    expect(within(b).queryByText("Prose in A")).toBeNull();
    const intro = screen.getByText("Intro text");
    expect(intro.closest("details")).toBeNull();
  });

  it("the summary carries the anchor id the sidebar links to", () => {
    renderPlayer(withChapters);
    expect(document.getElementById("chapter-ch-a")?.tagName).toBe("SUMMARY");
    expect(document.getElementById("chapter-ch-b")?.closest("details")).toBe(chapters()[1]);
  });

  it("counts answered exercises per chapter, and shows none for a chapter without exercises", async () => {
    renderPlayer(withChapters);
    const [a, b] = chapters();
    expect(within(a).getByText("0/1")).toBeTruthy();
    expect(within(b).queryByText(/\d\/\d/)).toBeNull();
    expect(within(b).queryByText("all answered")).toBeNull();

    fireEvent.click(await screen.findByRole("radio", { name: "She goes to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(within(a).queryByText("0/1")).toBeNull();
    expect(within(a).getByText("all answered")).toBeTruthy();
  });

  it("a wrong answer counts as answered too (progress, not a failure)", async () => {
    renderPlayer(withChapters);
    fireEvent.click(await screen.findByRole("radio", { name: "She go to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(within(chapters()[0]).getByText("all answered")).toBeTruthy();
  });

  it("the answer review's link opens the closed chapter it points into", async () => {
    renderPlayer(withChapters);
    fireEvent.click(await screen.findByRole("radio", { name: "She go to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    const a = chapters()[0];
    a.open = false;
    expect(a.open).toBe(false);
    const link = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href^='#exercise-']")).find(
      (el) => !el.closest("details"),
    );
    expect(link, "the review link sits in the completion card, outside any chapter").toBeTruthy();
    fireEvent.click(link!);
    expect(a.open).toBe(true);
  });

  it("opening a link does not open a chapter it does not point into", async () => {
    renderPlayer(withChapters);
    fireEvent.click(await screen.findByRole("radio", { name: "She go to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    const [a, b] = chapters();
    a.open = false;
    b.open = false;
    const link = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href^='#exercise-']")).find(
      (el) => !el.closest("details"),
    )!;
    fireEvent.click(link);
    expect(a.open).toBe(true);
    expect(b.open).toBe(false);
  });
});
