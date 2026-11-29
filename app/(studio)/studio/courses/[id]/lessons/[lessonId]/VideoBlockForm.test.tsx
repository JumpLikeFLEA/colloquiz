import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { VideoBlockSchema, type TheoryBlock } from "@/lib/lessons";
import { VideoBlockForm } from "./VideoBlockForm";

// docs/decisions/0269: the author pastes a YouTube link and sets the clip.
// Rendered in a state holder so the form edits the block it just reported.

type VideoBlock = Extract<TheoryBlock, { type: "video" }>;
const ID = "dQw4w9WgXcQ";
const empty: VideoBlock = { id: "v1", kind: "theory", type: "video", youtubeId: "" };
let latest: VideoBlock = empty;

function Harness({ initial }: { initial: VideoBlock }) {
  const [block, setBlock] = useState(initial);
  return (
    <VideoBlockForm
      block={block}
      onChange={(next) => {
        latest = next;
        setBlock(next);
      }}
    />
  );
}

afterEach(() => {
  cleanup();
  latest = empty;
});

const link = () => screen.getByLabelText("YouTube link") as HTMLInputElement;
const start = () => screen.getByLabelText("Start (optional)") as HTMLInputElement;
const end = () => screen.getByLabelText("End (optional)") as HTMLInputElement;

describe("VideoBlockForm", () => {
  it("stores the id from a pasted link and fills Start from its t=", () => {
    render(<Harness initial={empty} />);
    fireEvent.change(link(), { target: { value: `https://www.youtube.com/watch?v=${ID}&t=65s` } });
    expect(latest).toEqual({ ...empty, youtubeId: ID, start: 65 });
    expect(link().value).toBe(`https://www.youtube.com/watch?v=${ID}&t=65s`);
    expect(start().value).toBe("1:05");
  });

  it("does not overwrite a Start the author set", () => {
    render(<Harness initial={{ ...empty, youtubeId: ID, start: 10 }} />);
    fireEvent.change(link(), { target: { value: `https://youtu.be/${ID}?t=65` } });
    expect(latest.start).toBe(10);
    expect(start().value).toBe("0:10");
  });

  it("keeps unreadable link text so the schema rejects it", () => {
    render(<Harness initial={empty} />);
    fireEvent.change(link(), { target: { value: "https://vimeo.com/123" } });
    expect(latest.youtubeId).toBe("https://vimeo.com/123");
    expect(VideoBlockSchema.safeParse(latest).success).toBe(false);
  });

  it("shows an existing block's id as a link", () => {
    render(<Harness initial={{ ...empty, youtubeId: ID, start: 65, end: 150 }} />);
    expect(link().value).toBe(`https://youtu.be/${ID}`);
    expect(start().value).toBe("1:05");
    expect(end().value).toBe("2:30");
  });

  it("stores typed timecodes as seconds and removes a cleared one", () => {
    render(<Harness initial={{ ...empty, youtubeId: ID }} />);
    fireEvent.change(start(), { target: { value: "1:05" } });
    fireEvent.change(end(), { target: { value: "2:30" } });
    expect(latest).toEqual({ ...empty, youtubeId: ID, start: 65, end: 150 });
    expect(VideoBlockSchema.safeParse(latest).success).toBe(true);
    fireEvent.change(start(), { target: { value: "" } });
    expect("start" in latest).toBe(false);
  });

  it("flags an unreadable timecode once the field loses focus, and stores nothing", () => {
    render(<Harness initial={{ ...empty, youtubeId: ID, end: 150 }} />);
    fireEvent.focus(end());
    fireEvent.change(end(), { target: { value: "2:3" } });
    expect(screen.queryByText("Enter a time like 1:05")).toBeNull();
    expect("end" in latest).toBe(false);
    fireEvent.blur(end());
    expect(screen.getByText("Enter a time like 1:05")).toBeTruthy();
    expect(end().value).toBe("2:3");
  });
});
