import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chapterAnchorId } from "@/lib/lessonPlayer/anchors";
import LessonContents from "./LessonContents";
import type { LessonProgress } from "./LessonPlayer";

/**
 * The sidebar's current chapter (docs/decisions/0265). jsdom has no layout, so each chapter's summary
 * is a stand-in element whose top is set by hand. The line is 35% of window.innerHeight (768 in jsdom,
 * so 268.8).
 */

const progress: LessonProgress = {
  answered: 0,
  total: 0,
  complete: false,
  percent: null,
  chapters: [
    { id: "a", title: "Chapter A", answered: 0, total: 0 },
    { id: "b", title: "Chapter B", answered: 0, total: 0 },
    { id: "c", title: "Chapter C", answered: 0, total: 0 },
  ],
};

const tops: Record<string, number> = {};

beforeEach(() => {
  for (const ch of progress.chapters) {
    const el = document.createElement("div");
    el.id = chapterAnchorId(ch.id);
    el.getBoundingClientRect = () => ({ top: tops[ch.id] }) as DOMRect;
    document.body.appendChild(el);
  }
});

afterEach(() => {
  cleanup();
  for (const ch of progress.chapters) document.getElementById(chapterAnchorId(ch.id))?.remove();
});

const row = (title: string) => screen.getByRole("link", { name: new RegExp(title) });
const currentTitle = () => screen.getAllByRole("link").find((a) => a.getAttribute("aria-current") === "location")?.textContent;

function setTops(a: number, b: number, c: number) {
  tops.a = a;
  tops.b = b;
  tops.c = c;
}

async function scroll() {
  await act(async () => {
    window.dispatchEvent(new Event("scroll"));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  });
}

describe("LessonContents chapter highlight", () => {
  it("reads the chapter on screen at mount, without a scroll event", async () => {
    setTops(-500, 100, 900);
    render(<LessonContents progress={progress} courseSlug="c" />);
    await waitFor(() => expect(currentTitle()).toMatch(/Chapter B/));
  });

  it("follows an instant jump: one scroll event, no crossing seen", async () => {
    setTops(100, 900, 1600);
    render(<LessonContents progress={progress} courseSlug="c" />);
    await waitFor(() => expect(currentTitle()).toMatch(/Chapter A/));
    setTops(-1500, -700, 80);
    await scroll();
    expect(currentTitle()).toMatch(/Chapter C/);
  });

  it("highlights the clicked chapter at once and keeps it through the jump's scroll", async () => {
    setTops(100, 900, 1600);
    render(<LessonContents progress={progress} courseSlug="c" />);
    await waitFor(() => expect(currentTitle()).toMatch(/Chapter A/));

    fireEvent.click(row("Chapter C"));
    expect(currentTitle()).toMatch(/Chapter C/);

    // The last chapter can't reach the top: after the jump its summary sits below the line.
    setTops(-900, -100, 500);
    await scroll();
    expect(currentTitle()).toMatch(/Chapter C/);

    // The learner's own scroll releases the pin; positions decide again (positive control).
    fireEvent.wheel(window);
    await scroll();
    expect(currentTitle()).toMatch(/Chapter B/);
  });
});
