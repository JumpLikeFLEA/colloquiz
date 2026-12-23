import { describe, expect, it } from "vitest";
import { whatsNextPath } from "./entry";

describe("whatsNextPath", () => {
  it("links a package course, a song course and a film course to its What's next page", () => {
    expect(whatsNextPath("no-way")).toBe("/courses/no-way/next");
    expect(whatsNextPath("songs-in-the-end")).toBe("/courses/songs-in-the-end/next");
    expect(whatsNextPath("being-human-is-hard")).toBe("/courses/being-human-is-hard/next");
  });

  it("gives none for a course the spec does not list, an inherited key included", () => {
    expect(whatsNextPath("present-perfect")).toBeNull();
    expect(whatsNextPath("constructor")).toBeNull();
    expect(whatsNextPath("")).toBeNull();
  });
});
