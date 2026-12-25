import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import type { RecordedAttempt } from "@/lib/lessonPlayer/restore";
import { ATTEMPT_STORAGE_KEY } from "@/lib/lessonPlayer/attemptStore";
import { LessonPlayer, practiceRenderer } from "@/app/components/lesson-player";
import { lessonCopyPayload } from "@/app/(english)/courses/[courseSlug]/[lessonSlug]/lessonCopyPayload";
import { LessonCopyProvider } from "./LessonCopyContext";

/**
 * docs/decisions/0364 Behaviour 6 — the EN/RU switch's Server Action re-renders the lesson page in
 * place, and page.tsx then hands the player a fresh attemptId, a new document array and the
 * history as the server now knows it. The player keeps the first of each for its mount: no second
 * lesson_start, an answer chosen but not checked stays chosen, "Your best" does not appear for
 * this page's own answers. A different lesson version is a new lesson and starts afresh.
 */

const fire = vi.hoisted(() => vi.fn());
vi.mock("@/lib/funnelSource", () => ({ fireFunnelEvent: fire, getCurrentFunnelSource: () => null }));

afterEach(() => {
  cleanup();
  fire.mockClear();
  window.localStorage.removeItem(ATTEMPT_STORAGE_KEY);
});

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw;
const doc = () => [{ ...(raw as Record<string, unknown>), kind: "practice" }];
const NONE = { voice: false, writing: false, askTeacher: false, signedIn: false, whatsNext: false };
const starts = () => fire.mock.calls.filter(([event]) => event === "lesson_start").length;

const ANSWERED: RecordedAttempt[] = [
  { id: "server-1", lessonVersionId: "v1", blockId: "playground-selection", earned: 1, possible: 1, response: null, at: "2026-12-25T10:00:00Z" },
] as unknown as RecordedAttempt[];

function page(lang: "en" | "ru", props: { attemptId: string; versionId?: string; best?: number | null; earlier?: RecordedAttempt[] }) {
  return (
    <LessonCopyProvider lang={lang} copy={lessonCopyPayload(lang, NONE)}>
      <LessonPlayer
        document={doc()}
        attemptId={props.attemptId}
        practiceRenderer={practiceRenderer}
        lessonVersionId={props.versionId ?? "v1"}
        lessonPath="/courses/c/l"
        previousBestPercent={props.best ?? null}
        earlierAttempts={props.earlier ?? []}
        isSignedIn
      />
    </LessonCopyProvider>
  );
}

describe("LessonPlayer across a language switch (0364)", () => {
  it("keeps the first attempt, the unchecked choice and the history through two switches", async () => {
    const { rerender } = render(page("en", { attemptId: "first" }));
    const option = await screen.findByRole("radio", { name: "She go to school every day." });
    fireEvent.click(option);
    expect(option.getAttribute("aria-checked")).toBe("true");
    expect(starts()).toBe(1);

    // RU: what the switch's re-render hands the player.
    rerender(page("ru", { attemptId: "second", best: 100, earlier: ANSWERED }));
    expect(screen.getByRole("button", { name: "Проверить" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "She go to school every day." }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText(/Ваш лучший результат/)).toBeNull();
    expect(screen.queryByText("Уже отвечали")).toBeNull();
    expect(starts()).toBe(1);

    // And back to EN.
    rerender(page("en", { attemptId: "third", best: 100, earlier: ANSWERED }));
    expect(screen.getByRole("button", { name: "Check" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "She go to school every day." }).getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByText(/Your best/)).toBeNull();
    expect(starts()).toBe(1);
  });

  it("a checked exercise keeps its result and feedback across the switch", async () => {
    const { rerender } = render(page("en", { attemptId: "first" }));
    fireEvent.click(await screen.findByRole("radio", { name: "She go to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText("Lesson complete")).toBeDefined();
    const pct = screen.getByText(/^\d+%$/).textContent;

    rerender(page("ru", { attemptId: "second", best: 0, earlier: ANSWERED }));
    expect(screen.getByText("Урок пройден")).toBeDefined();
    expect(screen.getByText(/^\d+%$/).textContent).toBe(pct);
    expect(screen.queryByRole("button", { name: "Проверить" })).toBeNull();
    expect(starts()).toBe(1);
  });

  it("a new lesson version is a new lesson: it starts once more (control for the pin)", async () => {
    const { rerender } = render(page("en", { attemptId: "first" }));
    await screen.findByRole("radio", { name: "She go to school every day." });
    expect(starts()).toBe(1);
    rerender(page("en", { attemptId: "other", versionId: "v2" }));
    await vi.waitFor(() => expect(starts()).toBe(2));
  });
});
