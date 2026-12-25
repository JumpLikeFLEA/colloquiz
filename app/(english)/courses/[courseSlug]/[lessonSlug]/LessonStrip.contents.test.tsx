import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { LessonPageClient } from "./LessonPageClient";
import { SignedInLessonPageClient } from "./SignedInLessonPageClient";
import { lessonSentence } from "@/lib/vocabulary/sentence";
import { readLessonSelection, LESSON_SCOPE_ATTR } from "./lessonSelection";

/**
 * docs/decisions/0265 — the lesson sidebar: the phone sheet opened from the strip's "Contents"
 * icon, and the rail from `xl` up (matchMedia stubbed true). jsdom has no layout, so what is
 * asserted is which doors exist, what the panel lists and what its links do.
 */
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// A signed-in player records the lesson open and attempts through this client; with no
// Supabase env the real one throws and logs after the test ends (the CI teardown race).
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
  stubMatchMedia(false);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;
const exercise = { ...raw, kind: "practice" };
const heading = (id: string, text: string) => ({ id, kind: "theory", type: "heading", level: 1, text: [{ text }] });
const prose = (id: string, text: string) => ({ id, kind: "theory", type: "prose", text: [{ text }] });
const chapters = [prose("p0", "Intro"), heading("ch-a", "Warm up"), exercise, heading("ch-b", "Wrap up"), prose("p1", "Bye")];

const course: LessonCourseContext = {
  title: "Course A",
  lessonSlug: "lesson-1",
  lessons: [
    { slug: "lesson-1", title: "First lesson", state: "open", versionId: "v1", itemCount: 1, audioCount: 0 },
    { slug: "lesson-2", title: "Second lesson", state: "needs_sign_in", versionId: "v2", itemCount: 2, audioCount: 0 },
    { slug: "lesson-3", title: "Third lesson", state: "needs_entitlement", versionId: null, itemCount: 0, audioCount: 0 },
  ],
  attempts: null,
  nextCourse: null,
};

const common = {
  header: null,
  backLink: <span>Back</span>,
  lessonTitle: "Lesson 1",
  attemptId: "a1",
  courseSlug: "course-a",
  nextLesson: null,
  lessonVersionId: "11111111-1111-4111-8111-111111111111",
  lessonPath: "/courses/course-a/lesson-1",
  previousBestPercent: null,
  lang: "en" as const,
  copy: null,
};
const notebook = { lessonId: "les-1", courseId: "c-1", courseTitle: "Course A", lessonTitle: "Lesson 1", lessonPath: common.lessonPath };

const contentsButton = () => screen.queryByRole("button", { name: "Contents" });

describe("lesson sidebar — the phone door", () => {
  it("no chapters and no other lessons: no button (positive control below)", async () => {
    render(<LessonPageClient {...common} document={[prose("p", "Only")]} isSignedIn={false} />);
    await screen.findByText("Only");
    expect(contentsButton()).toBeNull();
  });

  it("anonymous, a lesson with chapters in a course: the button opens the lists", async () => {
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    await screen.findByText("Bye");
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();
    fireEvent.click(contentsButton()!);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    const chapterLinks = within(nav).getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("#chapter-"));
    expect(chapterLinks.map((a) => a.textContent)).toEqual(["Warm up0/1 done", "Wrap up"]);
    expect(chapterLinks[0].getAttribute("href")).toBe("#chapter-ch-a");

    // docs/decisions/0268: with chapters the course is folded; opened, its list is today's.
    const courseFold = nav.querySelector<HTMLDetailsElement>("details[data-contents-course]")!;
    expect(courseFold.open).toBe(false);
    act(() => {
      courseFold.open = true;
    });
    const lessonLinks = within(nav).getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("/courses/"));
    expect(lessonLinks.map((a) => a.getAttribute("href"))).toEqual([
      "/courses/course-a/lesson-1",
      "/courses/course-a/lesson-2",
      "/courses/course-a/lesson-3",
    ]);
    expect(lessonLinks[0].getAttribute("aria-current")).toBe("page");
    expect(lessonLinks[1].getAttribute("aria-current")).toBeNull();
    // A lesson the visitor cannot open yet says why, and is still a link.
    expect(within(lessonLinks[1]).getByText("Sign in to open")).toBeTruthy();
    expect(within(lessonLinks[2]).getByText("Paid")).toBeTruthy();
    // Anonymous: no notebook panel, and the panel is marked as not lesson text.
    expect(within(nav).queryByText("Add a phrase")).toBeNull();
    expect(nav.hasAttribute("data-lesson-aside")).toBe(true);
  });

  it("a chapter link opens a closed chapter and closes the sheet; Escape closes it too", async () => {
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    await screen.findByText("Bye");
    const wrapUp = document.querySelector<HTMLDetailsElement>("details[data-chapter='ch-b']")!;
    wrapUp.open = false;
    fireEvent.click(contentsButton()!);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    fireEvent.click(within(nav).getByRole("link", { name: /Wrap up/ }));
    expect(wrapUp.open).toBe(true);
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();

    fireEvent.click(contentsButton()!);
    await screen.findByRole("navigation", { name: "Lesson contents" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();
  });

  it("answering an exercise updates the chapter's count in the panel", async () => {
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    fireEvent.click(await screen.findByRole("radio", { name: "She goes to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.click(contentsButton()!);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(within(nav).getByRole("link", { name: /Warm up/ }).textContent).toContain("Done");
  });

  it("docs/decisions/0297: a chapter with no exercises is drawn done once the lesson is complete", async () => {
    // jsdom puts every top at 0, which makes the last chapter current; keep "Wrap up" below the line
    // so its circle shows its own state, not the current one.
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return { top: this.id === "chapter-ch-b" ? 2000 : 0 } as DOMRect;
      });
    onTestFinished(() => rect.mockRestore());
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    await screen.findByText("Bye");
    fireEvent.click(contentsButton()!);
    let nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    // Before the last answer: the theory-only chapter is not done (control).
    const wrapUpBefore = within(nav).getByRole("link", { name: /Wrap up/ });
    expect(wrapUpBefore.getAttribute("aria-current")).toBeNull();
    expect(wrapUpBefore.textContent).toBe("Wrap up");
    expect(wrapUpBefore.firstElementChild!.className).toContain("border-border");
    fireEvent.keyDown(document, { key: "Escape" });

    fireEvent.click(screen.getByRole("radio", { name: "She goes to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    fireEvent.click(contentsButton()!);
    nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    const wrapUp = within(nav).getByRole("link", { name: /Wrap up/ });
    expect(wrapUp.getAttribute("aria-current")).toBeNull();
    expect(wrapUp.textContent).toBe("DoneWrap up");
    expect(wrapUp.firstElementChild!.className).toContain("bg-highlight");
  });

  it("docs/decisions/0297: after the last answer the strip keeps the count, never a bare percentage", async () => {
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    const bar = await screen.findByRole("progressbar");
    const count = () => bar.nextElementSibling!.textContent;
    expect(count()).toBe("0/1");
    fireEvent.click(screen.getByRole("radio", { name: "She goes to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(bar.getAttribute("aria-valuenow")).toBe("1");
    expect(count()).toBe("1/1");
    expect(count()).not.toMatch(/%/);
    // The score is still shown, labelled, in the completion card (positive control).
    expect(screen.getByText("Your score")).toBeTruthy();
  });

  it("a course with one lesson and no chapters: no button", async () => {
    render(
      <LessonPageClient
        {...common}
        document={[prose("p", "Only")]}
        course={{ ...course, lessons: course.lessons.slice(0, 1) }}
        isSignedIn={false}
      />,
    );
    await screen.findByText("Only");
    expect(contentsButton()).toBeNull();
  });
});

describe("lesson sidebar — the current lesson's row (docs/decisions/0266)", () => {
  async function openSheet() {
    render(
      <div>
        <h1 id="lesson-title" tabIndex={-1}>Lesson 1</h1>
        <LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />
      </div>,
    );
    await screen.findByText("Bye");
    fireEvent.click(contentsButton()!);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    const row = (slug: string) => within(nav).getAllByRole("link").find((a) => a.getAttribute("href") === `/courses/course-a/${slug}`)!;
    return { nav, row };
  }

  it("a plain click returns to the top, clears the hash, does not navigate and closes the sheet", async () => {
    window.history.replaceState({ tree: "kept" }, "", "/courses/course-a/lesson-1#chapter-ch-b");
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { row } = await openSheet();
    const current = row("lesson-1");
    expect(current.getAttribute("aria-current")).toBe("page");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    act(() => {
      current.dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/courses/course-a/lesson-1");
    expect(window.history.state).toEqual({ tree: "kept" });
    expect(document.activeElement?.id).toBe("lesson-title");
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();
    window.history.replaceState(null, "", "/");
  });

  it("a Ctrl-click on it is left to the browser", async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { row } = await openSheet();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    row("lesson-1").dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("positive control: another lesson's row is still a link that navigates", async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const { row } = await openSheet();
    const other = row("lesson-2");
    expect(other.getAttribute("aria-current")).toBeNull();
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    other.dispatchEvent(click);
    // No app router in jsdom, so next/link leaves the click to the browser: not prevented.
    expect(click.defaultPrevented).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("lesson sidebar — the course folds (docs/decisions/0268)", () => {
  const foldOf = (nav: HTMLElement) => nav.querySelector<HTMLDetailsElement>("details[data-contents-course]")!;

  it("closed when the lesson has chapters; the summary reads Lesson N of M and names the list", async () => {
    stubMatchMedia(true);
    render(<LessonPageClient {...common} document={chapters} course={{ ...course, lessonSlug: "lesson-2" }} isSignedIn={false} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    const fold = foldOf(nav);
    expect(fold.open).toBe(false);
    const summary = fold.querySelector("summary")!;
    expect(summary.textContent).toBe("CourseLesson 2 of 3, list of lessons▼");
    expect(within(summary).getByRole("heading", { level: 2, name: "Course" })).toBeTruthy();

    // Opened: the rows are there and the current one is aria-current="page" (positive control).
    act(() => {
      fold.open = true;
    });
    const rows = within(fold).getAllByRole("link");
    expect(rows.map((a) => a.getAttribute("href"))).toEqual([
      "/courses/course-a/lesson-1",
      "/courses/course-a/lesson-2",
      "/courses/course-a/lesson-3",
    ]);
    expect(rows.map((a) => a.getAttribute("aria-current"))).toEqual([null, "page", null]);
  });

  it("open when the lesson has no chapters", async () => {
    stubMatchMedia(true);
    render(<LessonPageClient {...common} document={[prose("p", "Only")]} course={course} isSignedIn={false} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(within(nav).queryByText("In this lesson")).toBeNull();
    const fold = foldOf(nav);
    expect(fold.open).toBe(true);
    expect(fold.querySelector("summary")!.textContent).toContain("Lesson 1 of 3");
    // The ▼ turns with the fold: `group` must sit on the element that carries [open].
    expect(fold.classList.contains("group")).toBe(true);
    expect(fold.querySelector("summary [aria-hidden]")!.className).toContain("group-open:rotate-180");
  });

  it("the notebook's lead line is gone and its link, named Open your notebook, sits in the heading row", async () => {
    stubMatchMedia(true);
    render(<SignedInLessonPageClient {...common} document={chapters} course={course} isSignedIn notebook={notebook} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(within(nav).queryByText("Save phrases from this lesson.")).toBeNull();
    const link = within(nav).getByRole("link", { name: "Open your notebook" });
    expect(link.textContent).toBe("Open");
    expect(link.parentElement!.querySelector("h2")!.textContent).toBe("Notebook");
    expect(link.className).toContain("min-h-11");
    expect(within(nav).getByRole("button", { name: "Add a phrase" })).toBeTruthy();
  });
});

describe("lesson sidebar — the rail from xl", () => {
  it("below xl the rail never loads: no rail panel until the sheet is opened", async () => {
    render(<LessonPageClient {...common} document={chapters} course={course} isSignedIn={false} />);
    await screen.findByText("Bye");
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();
  });

  it("at xl a signed-in learner's rail lists chapters, lessons and the notebook; its button opens the same dialog", async () => {
    stubMatchMedia(true);
    render(<SignedInLessonPageClient {...common} document={chapters} course={course} isSignedIn notebook={notebook} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(within(nav).getByText("In this lesson")).toBeTruthy();
    expect(within(nav).getByText("Course")).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Open your notebook" }).getAttribute("href")).toMatch(/^\/my\/notebook/);

    // The strip's own button is hidden from xl up; the rail's does the work.
    const stripButton = screen.getAllByRole("button", { name: "Add a phrase" }).find((b) => !nav.contains(b))!;
    expect(stripButton.className).toContain("xl:hidden");
    await act(async () => {
      fireEvent.click(within(nav).getByRole("button", { name: "Add a phrase" }));
    });
    expect(await screen.findByRole("dialog", { name: "Add a phrase" })).toBeTruthy();
  });

  it("a signed-in learner with nothing else to list still gets the rail, for the notebook", async () => {
    stubMatchMedia(true);
    render(<SignedInLessonPageClient {...common} document={[prose("p", "Only")]} isSignedIn notebook={notebook} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(within(nav).queryByText("In this lesson")).toBeNull();
    expect(within(nav).queryByText("Course")).toBeNull();
    expect(within(nav).getByRole("button", { name: "Add a phrase" })).toBeTruthy();
  });

  it("an anonymous visitor with nothing to list gets no rail", async () => {
    stubMatchMedia(true);
    render(<LessonPageClient {...common} document={[prose("p", "Only")]} isSignedIn={false} />);
    await screen.findByText("Only");
    expect(screen.queryByRole("navigation", { name: "Lesson contents" })).toBeNull();
  });
});

describe("lesson sidebar — framed cards and chapter states (owner's mock, 2026-11-30)", () => {
  // Three exercises over two chapters, so the heading's total has more than one row to add up.
  const doc = [
    heading("ch-a", "Warm up"),
    { ...exercise, id: "x1" },
    { ...exercise, id: "x2" },
    heading("ch-b", "Wrap up"),
    { ...exercise, id: "x3" },
  ];

  it("marks the current chapter, totals the rows' counts and keeps the course and notebook names", async () => {
    stubMatchMedia(true);
    // jsdom has no layout: every top is 0, which puts both chapters past the line. Put the second
    // one below it, as on a page opened at the top.
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: HTMLElement) {
        return { top: this.id === "chapter-ch-b" ? 2000 : 0 } as DOMRect;
      });
    onTestFinished(() => rect.mockRestore());
    render(<SignedInLessonPageClient {...common} document={doc} course={course} isSignedIn notebook={notebook} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    const rows = within(nav).getAllByRole("link").filter((a) => a.getAttribute("href")?.startsWith("#chapter-"));
    expect(rows).toHaveLength(2);

    // The current chapter: aria-current="location", the violet pill, the current status circle.
    expect(rows[0].getAttribute("aria-current")).toBe("location");
    expect(rows[0].className).toContain("bg-brand");
    expect(rows[0].firstElementChild!.className).toContain("border-current");
    // Positive control: the not-started chapter is not current and draws the empty ring.
    expect(rows[1].getAttribute("aria-current")).toBeNull();
    expect(rows[1].className).not.toContain("bg-brand ");
    expect(rows[1].firstElementChild!.className).toContain("border-border");

    // The heading's total equals the sum of the rows' counts (0/2 + 0/1 = 0/3).
    const counts = rows.map((r) => /(\d+)\/(\d+)/.exec(r.textContent!)!.slice(1).map(Number));
    expect(counts).toEqual([
      [0, 2],
      [0, 1],
    ]);
    const total = nav.querySelector("[data-contents-total]")!;
    const sum = counts.reduce(([a, t], [x, y]) => [a + x, t + y], [0, 0]);
    expect(total.textContent).toBe(`${sum[0]}/${sum[1]} done`);

    expect(nav.querySelector("details[data-contents-course] summary")!.textContent).toContain("Lesson 1 of 3");
    expect(within(nav).getByRole("link", { name: "Open your notebook" }).textContent).toBe("Open");
  });

  it("signed out: the second card holds only the course row, with no divider", async () => {
    stubMatchMedia(true);
    render(<LessonPageClient {...common} document={doc} course={course} isSignedIn={false} />);
    const nav = await screen.findByRole("navigation", { name: "Lesson contents" });
    expect(nav.children).toHaveLength(2);
    expect(nav.querySelector("hr")).toBeNull();
    expect(within(nav).queryByText("Notebook")).toBeNull();
  });
});

describe("selection in the sidebar", () => {
  function selectText(node: Node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  it("does not count (positive control: the same selection in lesson text does)", () => {
    document.body.innerHTML = `<div ${LESSON_SCOPE_ATTR}><p id="text">A phrase to save</p><nav data-lesson-aside><a id="row">Warm up chapter</a></nav></div>`;
    const scope = document.querySelector(`[${LESSON_SCOPE_ATTR}]`)!;
    selectText(document.getElementById("text")!);
    expect(readLessonSelection(scope, null, lessonSentence)?.text).toBe("A phrase to save");
    selectText(document.getElementById("row")!);
    expect(readLessonSelection(scope, null, lessonSentence)).toBeNull();
    window.getSelection()!.removeAllRanges();
    document.body.innerHTML = "";
  });
  it("VOC-005: gives the sentence the selection sits in, from the block's text, across bold", () => {
    document.body.innerHTML = `<div ${LESSON_SCOPE_ATTR}><p id="p">First one. I finally <b id="b">got rid</b> of my sofa. Last.</p></div>`;
    const scope = document.querySelector(`[${LESSON_SCOPE_ATTR}]`)!;
    // "rid" inside the bold run, as a selection would hold it.
    const bold = document.getElementById("b")!.firstChild!;
    const range = document.createRange();
    range.setStart(bold, 4);
    range.setEnd(bold, 7);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const sel = readLessonSelection(scope, null, lessonSentence);
    expect(sel).toMatchObject({ text: "rid", before: "got ", sentence: "I finally got rid of my sofa." });
    // A selection running from the block into the next one is cut at the start block's end.
    document.body.innerHTML = `<div ${LESSON_SCOPE_ATTR}><p id="a">Get rid of it.</p><p id="c">Next block.</p></div>`;
    const scope2 = document.querySelector(`[${LESSON_SCOPE_ATTR}]`)!;
    const r2 = document.createRange();
    r2.setStart(document.getElementById("a")!.firstChild!, 4);
    r2.setEnd(document.getElementById("c")!.firstChild!, 4);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r2);
    expect(readLessonSelection(scope2, null, lessonSentence)?.sentence).toBe("Get rid of it.");
    window.getSelection()!.removeAllRanges();
    document.body.innerHTML = "";
  });
});
