import { describe, expect, it } from "vitest";
import { formatTimecode, parseLinkTime, parseTimecode, parseYouTubeInput, videoClipLabel } from "./youtubeLink";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeInput", () => {
  it.each([
    [ID],
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?feature=share&v=${ID}`],
    [`http://m.youtube.com/watch?v=${ID}`],
    [`youtube.com/watch?v=${ID}`],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abcDEF123`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube-nocookie.com/embed/${ID}?rel=0`],
    [`https://www.youtube.com/live/${ID}?feature=share`],
    [`  https://youtu.be/${ID}  `],
  ])("reads the id from %s", (input) => {
    expect(parseYouTubeInput(input)).toEqual({ id: ID });
  });

  it.each([
    [`https://youtu.be/${ID}?t=65`, 65],
    [`https://www.youtube.com/watch?v=${ID}&t=65s`, 65],
    [`https://www.youtube.com/watch?v=${ID}&t=1m5s`, 65],
    [`https://www.youtube.com/watch?v=${ID}&t=1h2m3s`, 3723],
    [`https://www.youtube.com/embed/${ID}?start=90`, 90],
  ])("reads the start from %s", (input, start) => {
    expect(parseYouTubeInput(input)).toEqual({ id: ID, start });
  });

  it("drops t=0", () => {
    expect(parseYouTubeInput(`https://youtu.be/${ID}?t=0`)).toEqual({ id: ID });
  });

  it.each([
    [""],
    ["hello"],
    ["short"],
    [`https://vimeo.com/${ID}`],
    [`https://example.com/watch?v=${ID}`],
    ["https://www.youtube.com/watch?v=tooShort"],
    ["https://www.youtube.com/@channel"],
    ["https://www.youtube.com/playlist?list=PL123"],
  ])("returns null for %s", (input) => {
    expect(parseYouTubeInput(input)).toBeNull();
  });
});

describe("parseLinkTime", () => {
  it("rejects junk", () => {
    expect(parseLinkTime("abc")).toBeNull();
    expect(parseLinkTime("")).toBeNull();
    expect(parseLinkTime(null)).toBeNull();
    expect(parseLinkTime("1x")).toBeNull();
  });
});

describe("parseTimecode", () => {
  it.each([
    ["65", 65],
    ["0", 0],
    ["1:05", 65],
    ["0:00", 0],
    ["12:30", 750],
    ["75:00", 4500],
    ["1:02:05", 3725],
    [" 2:30 ", 150],
  ])("reads %s", (input, seconds) => {
    expect(parseTimecode(input)).toBe(seconds);
  });

  it.each([[""], ["1:5"], ["1:60"], ["1:60:00"], ["a:bc"], ["-5"], ["1.5"], ["1:02:03:04"]])(
    "rejects %s",
    (input) => {
      expect(parseTimecode(input)).toBeNull();
    },
  );
});

describe("videoClipLabel", () => {
  it("names the clip", () => {
    expect(videoClipLabel(65, 150)).toBe(" · 1:05–2:30");
    expect(videoClipLabel(65)).toBe(" · from 1:05");
    expect(videoClipLabel(undefined, 150)).toBe(" · to 2:30");
    expect(videoClipLabel()).toBe("");
  });
});

describe("formatTimecode", () => {
  it.each([
    [0, "0:00"],
    [65, "1:05"],
    [750, "12:30"],
    [3725, "1:02:05"],
  ])("formats %i as %s", (seconds, text) => {
    expect(formatTimecode(seconds)).toBe(text);
  });

  it("round-trips through parseTimecode", () => {
    for (const s of [0, 9, 61, 599, 3600, 3661, 7322]) {
      expect(parseTimecode(formatTimecode(s))).toBe(s);
    }
  });
});
