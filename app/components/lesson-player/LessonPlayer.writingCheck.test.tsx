import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LessonPlayer } from "@/app/components/lesson-player";

/**
 * WRITE-010 (docs/decisions/0313 Decision 4) — the player draws the `self_check` example that
 * directly follows a writing task only while the AI check is off (no `writingCheck`); with it on,
 * the example is not drawn and the card offers the check. The rule itself is
 * lib/writing/hiddenExample.ts.
 */

const writing = { id: "w1", kind: "task", type: "writing", prompt: [{ text: "Write about your day." }], sendToTeacher: false };
const example = {
  id: "s1",
  kind: "theory",
  type: "self_check",
  prompt: [{ text: "Compare your text with an example." }],
  response: "none",
  modelAnswer: [{ text: "MODEL ANSWER TEXT" }],
};
const ownCheck = { ...example, id: "s2", prompt: [{ text: "An author's own self-check." }], modelAnswer: [{ text: "OWN ANSWER" }] };
const prose = { id: "p1", kind: "theory", type: "prose", text: [{ text: "Some theory." }] };
const document = [writing, example, prose, ownCheck];
const PATH = "/courses/c/l";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

describe("LessonPlayer — the example after a writing task", () => {
  it("is drawn while the check is off", async () => {
    render(<LessonPlayer document={document} attemptId="a" lessonPath={PATH} />);
    await screen.findByRole("textbox");
    expect(screen.getByText("Compare your text with an example.")).toBeTruthy();
    expect(screen.getByText("An author's own self-check.")).toBeTruthy();
    expect(screen.queryByText("Check with AI")).toBeNull();
  });

  it("is not drawn while the check is on; a self-check not directly after the task stays", async () => {
    render(
      <LessonPlayer document={document} attemptId="a" lessonPath={PATH} writingCheck={{ lessonId: "lesson-1", signInNext: PATH, checks: {} }} />,
    );
    expect(await screen.findByRole("button", { name: "Check with AI" })).toBeTruthy();
    expect(screen.queryByText("Compare your text with an example.")).toBeNull();
    expect(screen.getByText("Some theory.")).toBeTruthy();
    expect(screen.getByText("An author's own self-check.")).toBeTruthy();
  });
});
