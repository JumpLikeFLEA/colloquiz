import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseLessonDocument } from "@/lib/lessons";
import { EXERCISE_VARIANT_LABEL } from "@/lib/studio/exerciseTemplates";
import { LessonContentEditor } from "./LessonContentEditor";

// docs/decisions/0259 Decision 2: Preview saves unsaved edits first, and a
// failed save keeps the author in the editor with the edits and the errors;
// it never opens the older version. Leaving by a link while dirty asks first.
//
// The save route is stood in for as in LessonContentEditor.exercises.test.tsx:
// parseLessonDocument, 422 with the errors when it fails.

const push = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (m: string) => toastError(m), success: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const SAVED_ID = "00000000-0000-4000-8000-000000000002";
let saves: unknown[][] = [];

beforeEach(() => {
  saves = [];
  push.mockClear();
  toastError.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn(() => false);
  Element.prototype.releasePointerCapture = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/versions")) return Response.json({ versions: [] });
      const body = JSON.parse(String(init?.body)) as { document: unknown[] };
      saves.push(body.document);
      const parsed = parseLessonDocument(body.document);
      if (!parsed.ok) return Response.json({ error: "Invalid lesson content", errors: parsed.errors }, { status: 422 });
      return Response.json({ ok: true, versionId: SAVED_ID });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const PROSE = { id: "p1", kind: "theory", type: "prose", text: [{ text: "Hello." }] };

function renderEditor(document: unknown[], baseVersionId: string | null) {
  render(
    <>
      <a href="/somewhere-else">Courses</a>
      <LessonContentEditor
        courseId="course-1"
        draft={{ lessonId: "lesson-1", lessonTitle: "Lesson", courseId: "course-1", document, baseVersionId, publishedVersionId: null }}
        initialVersions={[]}
      />
    </>,
  );
}

function addEmptyExercise() {
  fireEvent.keyDown(screen.getByRole("button", { name: "Add block" }), { key: "Enter" });
  fireEvent.click(screen.getByRole("menuitem", { name: EXERCISE_VARIANT_LABEL.multiple_choice }));
}

async function pressPreview() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
  });
}

describe("LessonContentEditor — Preview with unsaved changes (0259)", () => {
  it("opens the saved version straight away when nothing changed", async () => {
    renderEditor([PROSE], "00000000-0000-4000-8000-000000000001");
    await pressPreview();
    expect(saves).toHaveLength(0);
    expect(push).toHaveBeenCalledWith(
      "/studio/courses/course-1/lessons/lesson-1/preview?version=00000000-0000-4000-8000-000000000001",
    );
  });

  it("stays in the editor, edits and errors kept, when the unsaved change does not save", async () => {
    renderEditor([PROSE], "00000000-0000-4000-8000-000000000001");
    addEmptyExercise();
    await pressPreview();
    expect(saves).toHaveLength(1);
    expect(push).not.toHaveBeenCalled();
    // The new exercise is still in the outline, and its errors show.
    expect(saves[0]).toHaveLength(2);
    expect(screen.getAllByText(/Multiple choice/).length).toBeGreaterThan(0);
    expect(toastError).toHaveBeenLastCalledWith("Fix the errors below to preview your changes.");
  });

  it("saves first, then opens the new version, when the change is valid", async () => {
    renderEditor([PROSE], null);
    // A lesson with no version: Preview is not offered until there is a change.
    expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
    addChapter("Past simple");
    await pressPreview();
    expect(saves).toHaveLength(1);
    expect(push).toHaveBeenCalledWith(`/studio/courses/course-1/lessons/lesson-1/preview?version=${SAVED_ID}`);
  });
});

/** A valid change: a chapter with a title (the chapters test's own path). */
function addChapter(title: string) {
  fireEvent.click(screen.getByRole("button", { name: "Add chapter" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Chapter title" }), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: "Add chapter" }));
}

describe("LessonContentEditor — leaving with unsaved changes (0259)", () => {
  it("asks before following a link, and stays on Cancel", () => {
    renderEditor([PROSE], "00000000-0000-4000-8000-000000000001");
    addEmptyExercise();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const followed = fireEvent.click(screen.getByRole("link", { name: "Courses" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(followed).toBe(false);
  });

  it("does not ask when nothing changed", () => {
    renderEditor([PROSE], "00000000-0000-4000-8000-000000000001");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("link", { name: "Courses" }));
    expect(confirm).not.toHaveBeenCalled();
  });
});
