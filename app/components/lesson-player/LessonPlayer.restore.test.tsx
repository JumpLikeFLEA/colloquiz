import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import { ATTEMPT_STORAGE_KEY } from "@/lib/lessonPlayer/attemptStore";
import { RETAKE_STORAGE_KEY } from "@/lib/lessonPlayer/retakeMarker";
import { LessonPlayer, type PracticeRendererProps } from "@/app/components/lesson-player";
import type { LessonProgress } from "@/app/components/lesson-player/LessonPlayer";

/**
 * PLAY-025 (docs/decisions/0298) — coming back to a lesson shows the latest
 * answer per exercise, checked; "Retake lesson" clears the page and the
 * clean page survives a reload in this browser. The best never goes down.
 */

window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  }),
}));

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw as Record<string, unknown>;
const document = ["e1", "e2"].map((id) => ({ ...raw, id, kind: "practice" }));

// Shows what the player hands it; the real renderers' restore is in lib/lessonPlayer/restore.
function probe({ block, onScore, restored }: PracticeRendererProps) {
  return restored ? (
    <p>
      {block.id} restored {JSON.stringify(restored.state)} {restored.result.earned}/{restored.result.possible}
    </p>
  ) : (
    <button type="button" onClick={() => onScore({ earned: 1, possible: 1, subResults: [] }, { selectedOptionIds: ["b"] })}>
      answer {block.id}
    </button>
  );
}

let last: LessonProgress | null = null;
const strip = (p: LessonProgress) => {
  last = p;
  return null;
};

function seed(attempts: Array<{ blockId: string; response?: unknown; at: string; earned?: number; version?: string }>) {
  window.localStorage.setItem(
    ATTEMPT_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      attempts: attempts.map((a, i) => ({
        attemptId: `a${i}`,
        lessonVersionId: a.version ?? "v1",
        blockId: a.blockId,
        earned: a.earned ?? 0,
        possible: 1,
        response: a.response,
        recordedAt: a.at,
      })),
    }),
  );
}

afterEach(() => {
  cleanup();
  last = null;
  window.localStorage.removeItem(ATTEMPT_STORAGE_KEY);
  window.localStorage.removeItem(RETAKE_STORAGE_KEY);
});

describe("LessonPlayer — restored answers and Retake (0298)", () => {
  it("restores the latest answer, re-scored, and counts it answered", () => {
    seed([
      { blockId: "e1", response: { selectedOptionIds: ["b"] }, at: "2026-12-01T10:00:00Z", earned: 1 },
      { blockId: "e1", response: { selectedOptionIds: ["a"] }, at: "2026-12-02T10:00:00Z" },
    ]);
    render(<LessonPlayer document={document} attemptId="r1" practiceRenderer={probe} lessonVersionId="v1" renderProgress={strip} />);

    expect(screen.getByText('e1 restored ["a"] 0/1')).toBeDefined();
    expect(screen.getByText("answer e2")).toBeDefined();
    expect(screen.queryByText("Answered before")).toBeNull();
    expect(last).toMatchObject({ answered: 1, total: 2 });
    // The best stays the best (the earlier, right answer), not the restored one.
    expect(screen.getByText("Your best: 100%")).toBeDefined();
    expect(screen.getByRole("button", { name: "Retake lesson" })).toBeDefined();
  });

  it("leaves an unreadable answer empty, marked Answered before, and does not fail the lesson", () => {
    seed([{ blockId: "e1", response: { selectedOptionIds: ["zz"] }, at: "2026-12-01T10:00:00Z" }]);
    render(<LessonPlayer document={document} attemptId="r2" practiceRenderer={probe} lessonVersionId="v1" renderProgress={strip} />);
    expect(screen.getByText("answer e1")).toBeDefined();
    expect(screen.getByText("Answered before")).toBeDefined();
    expect(last).toMatchObject({ answered: 1, total: 2 });
  });

  it("does not restore an answer from another version", () => {
    seed([{ blockId: "e1", response: { selectedOptionIds: ["b"] }, at: "2026-12-01T10:00:00Z", version: "v0" }]);
    render(<LessonPlayer document={document} attemptId="r3" practiceRenderer={probe} lessonVersionId="v1" />);
    expect(screen.getByText("answer e1")).toBeDefined();
    expect(screen.queryByText(/restored/)).toBeNull();
  });

  it("restores the server's latest answer for a signed-in learner", () => {
    render(
      <LessonPlayer
        document={document}
        attemptId="r4"
        practiceRenderer={probe}
        lessonVersionId="v1"
        isSignedIn
        previousBestPercent={50}
        earlierAttempts={[
          { lessonVersionId: "v1", blockId: "e2", earned: 1, possible: 1, id: "s1", at: "2026-12-01T10:00:00Z", response: { selectedOptionIds: ["b"] } },
        ]}
      />,
    );
    expect(screen.getByText('e2 restored ["b"] 1/1')).toBeDefined();
  });

  it("Retake clears the page, keeps the best, and a reload stays clean", () => {
    seed([
      { blockId: "e1", response: { selectedOptionIds: ["b"] }, at: "2026-12-01T10:00:00Z", earned: 1 },
      { blockId: "e2", response: { selectedOptionIds: ["b"] }, at: "2026-12-01T10:00:00Z", earned: 1 },
    ]);
    const { unmount } = render(
      <LessonPlayer document={document} attemptId="r5" practiceRenderer={probe} lessonVersionId="v1" renderProgress={strip} />,
    );
    expect(last).toMatchObject({ answered: 2, complete: true });
    // Two Retake buttons: the note's and the completed card's.
    expect(screen.getAllByRole("button", { name: "Retake lesson" })).toHaveLength(2);

    fireEvent.click(screen.getAllByRole("button", { name: "Retake lesson" })[1]);
    expect(screen.getByText("answer e1")).toBeDefined();
    expect(screen.getByText("answer e2")).toBeDefined();
    expect(last).toMatchObject({ answered: 0, total: 2, complete: false });
    expect(screen.getByText("Your best: 100%")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Retake lesson" })).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(RETAKE_STORAGE_KEY)!)).toHaveProperty("v1");

    // One answer in the retake, then a reload (a new attemptId reads the stores again).
    fireEvent.click(screen.getByText("answer e1"));
    expect(last).toMatchObject({ answered: 1 });
    unmount();
    render(<LessonPlayer document={document} attemptId="r5-reload" practiceRenderer={probe} lessonVersionId="v1" renderProgress={strip} />);
    expect(screen.getByText('e1 restored ["b"] 1/1')).toBeDefined();
    expect(screen.getByText("answer e2")).toBeDefined();
    expect(last).toMatchObject({ answered: 1, total: 2 });
    expect(screen.getByText("Your best: 100%")).toBeDefined();
  });
});
