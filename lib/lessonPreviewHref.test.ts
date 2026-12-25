import { describe, expect, it } from "vitest";
import { pageLangForPath } from "./alliengll/surfaceLang";
import { lessonPreviewHref, lessonVisitorViewHref } from "./lessonPreviewHref";

const id = "2f3ea82e-286c-470d-bcb7-75895b09d9ca";

describe("lessonPreviewHref", () => {
  it("puts the version in the query", () => {
    expect(lessonPreviewHref(id, "v1")).toBe(`/preview/lessons/${id}?version=v1`);
  });
});

describe("lessonVisitorViewHref", () => {
  it("is the visitor page beside the preview", () => {
    expect(lessonVisitorViewHref(id)).toBe(`/preview/lessons/${id}/visitor`);
  });

  it("encodes an id that is not a plain uuid", () => {
    expect(lessonVisitorViewHref("a/b")).toBe("/preview/lessons/a%2Fb/visitor");
  });

  // docs/decisions/0364: the Visitor view's lesson chrome follows the saved choice, as a lesson's does.
  it("lands on a path whose lesson chrome follows the saved choice", () => {
    expect(pageLangForPath(lessonVisitorViewHref(id), "ru")).toBe("ru");
    expect(pageLangForPath(lessonVisitorViewHref(id), "en")).toBe("en");
  });
});
