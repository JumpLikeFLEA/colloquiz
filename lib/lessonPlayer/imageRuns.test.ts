import { describe, expect, it } from "vitest";
import type { LessonBlock } from "../lessons";
import { groupImageRuns } from "./imageRuns";

const image = (id: string): LessonBlock => ({ id, kind: "theory", type: "image", url: `https://example.com/${id}.png` });
const prose = (id: string): LessonBlock => ({ id, kind: "theory", type: "prose", text: [{ text: id }] });

const shape = (blocks: LessonBlock[]) =>
  groupImageRuns(blocks).map((e) => (e.kind === "block" ? e.block.id : `[${e.images.map((i) => i.id).join(",")}]`));

describe("groupImageRuns", () => {
  it("leaves a single image as its own block", () => {
    expect(shape([prose("p1"), image("i1"), prose("p2")])).toEqual(["p1", "i1", "p2"]);
  });

  it("groups two or more adjacent images into one carousel, in order", () => {
    expect(shape([prose("p1"), image("i1"), image("i2"), image("i3"), prose("p2")])).toEqual(["p1", "[i1,i2,i3]", "p2"]);
  });

  it("keeps runs separated by another block apart", () => {
    expect(shape([image("a"), image("b"), prose("p"), image("c"), image("d")])).toEqual(["[a,b]", "p", "[c,d]"]);
  });

  it("does not group an image with an audio or video block", () => {
    const audio: LessonBlock = { id: "au", kind: "theory", type: "audio", url: "https://example.com/a.mp3" };
    expect(shape([image("a"), audio, image("b")])).toEqual(["a", "au", "b"]);
  });

  it("keys a carousel by its first image's id", () => {
    const [entry] = groupImageRuns([image("first"), image("second")]);
    expect(entry).toMatchObject({ kind: "carousel", id: "first" });
  });

  it("returns nothing for an empty document", () => {
    expect(groupImageRuns([])).toEqual([]);
  });
});
