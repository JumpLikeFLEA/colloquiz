import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import { OPENS_STORAGE_KEY } from "@/lib/lessonPlayer/anonOpens";
import { LISTENS_STORAGE_KEY, readAnonListens, recordAnonListen } from "@/lib/lessonPlayer/anonListens";
import { ATTEMPT_STORAGE_KEY } from "@/lib/lessonPlayer/attemptStore";
import { LessonPlayer, practiceRenderer } from "@/app/components/lesson-player";
import type { LessonProgress } from "./LessonPlayer";

/**
 * PLAY-027 (docs/decisions/0310) — a clip counts as listened in the player:
 * the "Listened" line, the store and the upload, the step counts and the
 * completion card. The rule itself is `lib/lessonPlayer/listenThreshold.ts`
 * (tested there); here the `<audio>` element's played ranges are set by hand
 * and a `timeupdate` or `ended` fired, as the browser would.
 */

const rpc = vi.fn().mockResolvedValue({ data: { ok: true }, error: null });
const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: "u1" } } } });

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession }, rpc }),
}));

afterEach(() => {
  cleanup();
  rpc.mockClear();
  window.localStorage.removeItem(ATTEMPT_STORAGE_KEY);
  window.localStorage.removeItem(OPENS_STORAGE_KEY);
  window.localStorage.removeItem(LISTENS_STORAGE_KEY);
});

const clip = (id: string) => ({ id, kind: "theory", type: "audio", url: `https://example.com/${id}.mp3` });

function exercise(): Record<string, unknown> {
  const example = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single");
  if (!example) throw new Error("no selection example");
  return { ...(example.raw as Record<string, unknown>), kind: "practice" };
}

/** Starts the clip (its first `play` loads listenOnPlay.ts), sets what the
 * element reports, then fires the event the watcher listens to. */
async function play(audio: HTMLAudioElement, state: { ranges: [number, number][]; duration: number; ended: boolean }) {
  fireEvent.play(audio);
  await import("@/lib/lessonPlayer/listenOnPlay");
  await settle();
  const ranges = state.ranges;
  Object.defineProperty(audio, "played", {
    configurable: true,
    value: { length: ranges.length, start: (i: number) => ranges[i][0], end: (i: number) => ranges[i][1] },
  });
  Object.defineProperty(audio, "duration", { configurable: true, value: state.duration });
  Object.defineProperty(audio, "ended", { configurable: true, value: state.ended });
  if (state.ended) fireEvent.ended(audio);
  else fireEvent.timeUpdate(audio);
}

const audios = () => Array.from(document.querySelectorAll("audio"));
const listenedLines = () => document.querySelectorAll("[data-listened]").length;
const callsTo = (name: string) => rpc.mock.calls.filter(([fn]) => fn === name);
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function answerTheExercise() {
  expect(await screen.findByText("Which sentence is correct?")).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: "She goes to school every day." }));
  fireEvent.click(screen.getByRole("button", { name: "Check" }));
}

describe("LessonPlayer — PLAY-027 listens", () => {
  it("a scrub to the end does not count; a real listen does, and is stored for an anonymous learner", async () => {
    render(<LessonPlayer document={[clip("a1")]} attemptId="listen-anon" lessonVersionId="v1" isSignedIn={false} />);
    const [audio] = audios();

    await play(audio, { ranges: [[0, 4], [96, 100]], duration: 100, ended: true });
    expect(listenedLines()).toBe(0);
    expect(readAnonListens()).toEqual([]);

    await play(audio, { ranges: [[0, 85]], duration: 100, ended: false });
    expect(screen.getByText("Listened")).toBeDefined();
    await vi.waitFor(() => expect(readAnonListens()).toEqual([{ lessonVersionId: "v1", blockId: "a1" }]));
    await settle();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a signed-in learner's listen is sent through record_lesson_listen", async () => {
    render(<LessonPlayer document={[clip("a1")]} attemptId="listen-signed-in" lessonVersionId="v1" isSignedIn />);
    await play(audios()[0], { ranges: [[0, 85]], duration: 100, ended: false });
    await vi.waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("record_lesson_listen", { p_lesson_version_id: "v1", p_block_id: "a1" }),
    );
  });

  it("the author's preview ticks the clip and records nothing (owner, PLAY-027)", async () => {
    render(<LessonPlayer document={[clip("a1")]} attemptId="listen-preview" lessonVersionId="v1" isSignedIn preview />);
    await play(audios()[0], { ranges: [[0, 85]], duration: 100, ended: false });
    expect(screen.getByText("Listened")).toBeDefined();
    await settle();
    await settle();
    expect(readAnonListens()).toEqual([]);
    expect(callsTo("record_lesson_listen")).toHaveLength(0);
  });

  it("a reload keeps a listen: from this browser's store, or from the server's", () => {
    recordAnonListen("v1", "a1");
    render(<LessonPlayer document={[clip("a1"), clip("a2")]} attemptId="listen-reload-local" lessonVersionId="v1" isSignedIn={false} />);
    expect(listenedLines()).toBe(1);
    cleanup();
    window.localStorage.removeItem(LISTENS_STORAGE_KEY);
    render(
      <LessonPlayer
        document={[clip("a1"), clip("a2")]}
        attemptId="listen-reload-server"
        lessonVersionId="v1"
        earlierListens={["a2"]}
      />,
    );
    expect(listenedLines()).toBe(1);
  });

  it("a listen on another version of the lesson does not count here", () => {
    recordAnonListen("old", "a1");
    render(<LessonPlayer document={[clip("a1")]} attemptId="listen-other-version" lessonVersionId="v1" isSignedIn={false} />);
    expect(listenedLines()).toBe(0);
  });

  it("an audio-only lesson: clips are steps, and the lesson completes once both are heard", async () => {
    const seen: LessonProgress[] = [];
    render(
      <LessonPlayer
        document={[clip("a1"), clip("a2")]}
        attemptId="listen-steps"
        lessonVersionId="v1"
        renderProgress={(p) => {
          seen.push(p);
          return null;
        }}
      />,
    );
    expect(seen.at(-1)).toMatchObject({ answered: 0, total: 2, complete: false });
    expect(screen.getByText("2 audio clips left")).toBeDefined();

    await play(audios()[0], { ranges: [[0, 85]], duration: 100, ended: false });
    expect(seen.at(-1)).toMatchObject({ answered: 1, total: 2, complete: false });
    expect(screen.getByText("1 audio clip left")).toBeDefined();

    // A short clip counts on ended.
    await play(audios()[1], { ranges: [[0, 6]], duration: 6, ended: true });
    expect(seen.at(-1)).toMatchObject({ answered: 2, total: 2, complete: true });
    expect(screen.queryByText(/audio clips? left/)).toBeNull();
  });

  it("a mixed lesson: every exercise answered is not a completion while a clip is unheard", async () => {
    render(
      <LessonPlayer document={[clip("a1"), exercise()]} attemptId="listen-mixed" practiceRenderer={practiceRenderer} />,
    );
    expect(screen.getByText("1 exercise and 1 audio clip left")).toBeDefined();

    await answerTheExercise();
    expect(screen.getByText("1 audio clip left")).toBeDefined();
    expect(screen.queryByText("Lesson complete")).toBeNull();
    expect(screen.queryByText("Your score")).toBeNull();

    await play(audios()[0], { ranges: [[0, 85]], duration: 100, ended: false });
    expect(screen.getByText("Lesson complete")).toBeDefined();
    expect(screen.getByText("Your score")).toBeDefined();
  });
});
