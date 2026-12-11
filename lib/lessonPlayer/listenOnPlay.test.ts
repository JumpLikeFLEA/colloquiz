import { describe, expect, it, vi } from "vitest";
import { watchListen, type WatchedAudio } from "./listenOnPlay";

function fakeAudio(duration: number) {
  const target = new EventTarget();
  const state = { ranges: [] as [number, number][], ended: false };
  const audio: WatchedAudio & { fire(type: string): void; state: typeof state } = {
    get played() {
      return { length: state.ranges.length, start: (i: number) => state.ranges[i][0], end: (i: number) => state.ranges[i][1] };
    },
    duration,
    get ended() {
      return state.ended;
    },
    addEventListener: (t, l) => target.addEventListener(t, l),
    removeEventListener: (t, l) => target.removeEventListener(t, l),
    fire: (t) => target.dispatchEvent(new Event(t)),
    state,
  };
  return audio;
}

describe("watchListen (PLAY-027)", () => {
  it("reports once, at 80% played, and not on a scrub to the end", () => {
    const audio = fakeAudio(100);
    const onListened = vi.fn();
    watchListen(audio, onListened);

    audio.state.ranges = [[0, 3], [97, 100]];
    audio.state.ended = true;
    audio.fire("ended");
    expect(onListened).not.toHaveBeenCalled();

    audio.state.ranges = [[0, 82]];
    audio.state.ended = false;
    audio.fire("timeupdate");
    audio.fire("timeupdate");
    audio.fire("ended");
    expect(onListened).toHaveBeenCalledTimes(1);
  });

  it("a second watch of the same element attaches nothing (a pause and replay)", () => {
    const audio = fakeAudio(100);
    const onListened = vi.fn();
    watchListen(audio, onListened);
    watchListen(audio, onListened);
    audio.state.ranges = [[0, 90]];
    audio.fire("timeupdate");
    expect(onListened).toHaveBeenCalledTimes(1);
  });

  it("a short clip counts on ended", () => {
    const audio = fakeAudio(5);
    const onListened = vi.fn();
    watchListen(audio, onListened);
    audio.state.ranges = [[0, 5]];
    audio.fire("timeupdate");
    expect(onListened).not.toHaveBeenCalled();
    audio.state.ended = true;
    audio.fire("ended");
    expect(onListened).toHaveBeenCalledTimes(1);
  });
});
