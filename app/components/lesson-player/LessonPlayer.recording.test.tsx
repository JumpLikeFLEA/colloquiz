import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import { OPENS_STORAGE_KEY } from "@/lib/lessonPlayer/anonOpens";
import { LISTENS_STORAGE_KEY, recordAnonListen } from "@/lib/lessonPlayer/anonListens";
import { ATTEMPT_STORAGE_KEY } from "@/lib/lessonPlayer/attemptStore";
import { LessonPlayer, practiceRenderer } from "@/app/components/lesson-player";

/**
 * ANON-005 — the recording half of `LessonPlayer`: a signed-in learner's
 * scored block is uploaded through `record_lesson_attempts`, an anonymous
 * or preview caller's is not. Mocks `@/lib/supabase/client` (the module
 * `LessonPlayer` dynamically imports only on the signed-in path) rather than
 * the network — `lib/lessonPlayer/attemptStore.test.ts` already covers
 * `uploadPendingAttempts`'s own contract against a fake `SupabaseClient`; this
 * test only proves `LessonPlayer` wires into that contract for the right
 * caller, with the right shape.
 */

const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: "u1" } } } });

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession }, rpc }),
}));

function documentFor(rawItem: unknown) {
  return [{ ...(rawItem as Record<string, unknown>), kind: "practice" }];
}

function exampleRaw(label: string): unknown {
  const example = PLAYGROUND_EXAMPLES.find((e) => e.label === label);
  if (!example) throw new Error(`no playground example labelled ${JSON.stringify(label)}`);
  return example.raw;
}

afterEach(() => {
  cleanup();
  rpc.mockClear();
  window.localStorage.removeItem(ATTEMPT_STORAGE_KEY);
  window.localStorage.removeItem(OPENS_STORAGE_KEY);
  window.localStorage.removeItem(LISTENS_STORAGE_KEY);
});

function callsTo(name: string) {
  return rpc.mock.calls.filter(([fn]) => fn === name);
}

async function scoreTheSelectionItem() {
  expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "She goes to school every day." }));
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
}

describe("LessonPlayer — ANON-005 attempt recording", () => {
  it("uploads a signed-in learner's scored block through record_lesson_attempts", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn
      />,
    );

    await scoreTheSelectionItem();

    // PROG-001: the mount also calls record_lesson_open, so count by name.
    await vi.waitFor(() => expect(callsTo("record_lesson_attempts")).toHaveLength(1));
    expect(rpc).toHaveBeenCalledWith("record_lesson_attempts", {
      p_attempts: [
        expect.objectContaining({
          lesson_version_id: "v1",
          block_id: "playground-selection",
          earned: 1,
          possible: 1,
          // PROG-005: the answer travels with its score; null here would mean
          // the renderer's response never reached the store.
          response: expect.anything(),
        }),
      ],
    });
    const sent = rpc.mock.calls.find(([fn]) => fn === "record_lesson_attempts")![1].p_attempts[0];
    expect(sent.response).not.toBeNull();
  });

  it("never imports the Supabase client for a signed-out learner", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn={false}
      />,
    );

    await scoreTheSelectionItem();

    // Give any stray microtask a chance to run before asserting the negative.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ANON-004: flushes a pre-existing local attempt on mount, not only from a new score", async () => {
    window.localStorage.setItem(
      ATTEMPT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        attempts: [
          {
            attemptId: "pre-existing",
            lessonVersionId: "v1",
            blockId: "some-other-block",
            earned: 1,
            possible: 1,
            recordedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      }),
    );

    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn
      />,
    );

    // PROG-001: the mount also calls record_lesson_open, so count by name.
    await vi.waitFor(() => expect(callsTo("record_lesson_attempts")).toHaveLength(1));
    expect(rpc).toHaveBeenCalledWith("record_lesson_attempts", {
      p_attempts: [expect.objectContaining({ attempt_id: "pre-existing", block_id: "some-other-block" })],
    });
  });

  it("ANON-011: flushes another lesson's anonymous attempts on mount (open lesson first, then a sign-in lesson)", async () => {
    window.localStorage.setItem(
      ATTEMPT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        attempts: [
          {
            attemptId: "anon-on-open-lesson",
            lessonVersionId: "v-open-lesson",
            blockId: "b1",
            earned: 1,
            possible: 2,
            recordedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      }),
    );

    // The sign-in lesson, reloaded signed in after /login?next=… (its own
    // version id differs from the attempt's).
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v-sign-in-lesson"
        isSignedIn
      />,
    );

    await vi.waitFor(() => expect(callsTo("record_lesson_attempts")).toHaveLength(1));
    expect(rpc).toHaveBeenCalledWith("record_lesson_attempts", {
      p_attempts: [expect.objectContaining({ attempt_id: "anon-on-open-lesson", lesson_version_id: "v-open-lesson" })],
    });
  });

  it("does not record when isSignedIn is true but no lessonVersionId is supplied (preview/demo callers)", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        isSignedIn
      />,
    );

    await scoreTheSelectionItem();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("LessonPlayer — PROG-001 lesson opens", () => {
  it("records a signed-in learner's open once on mount, before any answer", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    await vi.waitFor(() => expect(callsTo("record_lesson_open")).toHaveLength(1));
    expect(rpc).toHaveBeenCalledWith("record_lesson_open", { p_lesson_version_id: "v1" });

    // Answering is not another open.
    fireEvent.click(screen.getByRole("radio", { name: "She goes to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    await vi.waitFor(() => expect(callsTo("record_lesson_attempts")).toHaveLength(1));
    expect(callsTo("record_lesson_open")).toHaveLength(1);
  });

  it("notes a signed-out learner's open locally, with no request (PROG-003)", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn={false}
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    expect(JSON.parse(window.localStorage.getItem(OPENS_STORAGE_KEY) ?? "null")).toEqual({ version: 1, opens: ["v1"] });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("keeps a signed-in learner's open out of the local store (PROG-003)", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    await vi.waitFor(() => expect(callsTo("record_lesson_open")).toHaveLength(1));
    expect(window.localStorage.getItem(OPENS_STORAGE_KEY)).toBeNull();
  });

  it("records nothing on the server for a signed-out learner", async () => {
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn={false}
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("LessonPlayer — PROG-026 listens heard before sign-in", () => {
  it("uploads them on a signed-in mount and empties the store", async () => {
    recordAnonListen("v0", "a1");
    recordAnonListen("v0", "a2");
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    await vi.waitFor(() => expect(callsTo("record_lesson_listen")).toHaveLength(2));
    expect(rpc).toHaveBeenCalledWith("record_lesson_listen", { p_lesson_version_id: "v0", p_block_id: "a1" });
    expect(rpc).toHaveBeenCalledWith("record_lesson_listen", { p_lesson_version_id: "v0", p_block_id: "a2" });
    await vi.waitFor(() =>
      expect(JSON.parse(window.localStorage.getItem(LISTENS_STORAGE_KEY) ?? "null")).toEqual({ version: 1, listens: [] }),
    );
  });

  it("keeps them, with no request, for a signed-out learner", async () => {
    recordAnonListen("v0", "a1");
    render(
      <LessonPlayer
        document={documentFor(exampleRaw("selection — MCQ single"))}
        attemptId="attempt-1"
        practiceRenderer={practiceRenderer}
        lessonVersionId="v1"
        isSignedIn={false}
      />,
    );

    expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(callsTo("record_lesson_listen")).toHaveLength(0);
    expect(JSON.parse(window.localStorage.getItem(LISTENS_STORAGE_KEY) ?? "null").listens).toHaveLength(1);
  });
});
