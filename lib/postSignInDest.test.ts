import { describe, expect, it } from "vitest";
import { LANDING_VIEW_HREF } from "./landingView";
import { landingRedirect, LEARNER_HOME, postSignInDest, signInDestDependsOnRole, STUDIO_HOME, wordmarkHref } from "./postSignInDest";

describe("postSignInDest", () => {
  it("sends an editor with next=/ to /studio", () => {
    expect(postSignInDest("/", true)).toBe(STUDIO_HOME);
    expect(STUDIO_HOME).toBe("/studio");
  });

  it("leaves a learner's next=/ on / for the landing to decide (0353)", () => {
    expect(postSignInDest("/", false)).toBe("/");
    expect(LEARNER_HOME).toBe("/my");
  });

  it("lets an explicit deeper next win for both", () => {
    for (const next of [
      "/courses/future-imperfect/true-or-false",
      "/invite/00000000000000000000000000000000",
      "/app",
      "/app/admin/review",
      "/studio/reviews",
    ]) {
      expect(postSignInDest(next, true)).toBe(next);
      expect(postSignInDest(next, false)).toBe(next);
    }
  });

  it("treats a root with a query or hash as an explicit target", () => {
    for (const next of ["/?source=reel", "/#catalogue", LANDING_VIEW_HREF]) {
      expect(postSignInDest(next, true)).toBe(next);
      expect(postSignInDest(next, false)).toBe(next);
    }
  });
});

describe("signInDestDependsOnRole", () => {
  it("is true only where postSignInDest can change the destination", () => {
    for (const next of ["/", "/?source=reel", "/#catalogue", "/courses/x", "/app", "/studio"]) {
      const changes = postSignInDest(next, true) !== postSignInDest(next, false);
      expect(signInDestDependsOnRole(next)).toBe(changes);
    }
  });
});

describe("landingRedirect", () => {
  const learner = { isEditor: false, hasCourse: true };
  const newLearner = { isEditor: false, hasCourse: false };
  const editor = { isEditor: true, hasCourse: false };

  it("sends a learner with a course to /my and an editor to /studio", () => {
    expect(landingRedirect(undefined, learner)).toBe("/my");
    expect(landingRedirect(undefined, editor)).toBe("/studio");
    expect(landingRedirect(undefined, { isEditor: true, hasCourse: true })).toBe("/studio");
  });

  it("shows the landing to a learner with no course yet (0353)", () => {
    expect(landingRedirect(undefined, newLearner)).toBeNull();
    expect(landingRedirect("other", newLearner)).toBeNull();
  });

  it("shows the landing to a visitor, whatever the view", () => {
    expect(landingRedirect(undefined, null)).toBeNull();
    expect(landingRedirect("landing", null)).toBeNull();
  });

  it("shows the landing to a signed-in person who follows LANDING_VIEW_HREF", () => {
    const view = new URL(LANDING_VIEW_HREF, "https://example.invalid").searchParams.get("view") ?? undefined;
    expect(view).toBeDefined();
    expect(landingRedirect(view, learner)).toBeNull();
    expect(landingRedirect(view, editor)).toBeNull();
  });

  it("an unknown or repeated view is not the landing view", () => {
    expect(landingRedirect("other", learner)).toBe("/my");
    expect(landingRedirect(["landing", "landing"], learner)).toBe("/my");
  });
});

describe("wordmarkHref", () => {
  it("links a visitor to the landing", () => {
    expect(wordmarkHref(null)).toBe("/");
  });

  it("links an editor to /my, not /studio (0308 Decision 5)", () => {
    expect(wordmarkHref({ isEditor: true })).toBe(LEARNER_HOME);
  });

  it("links a learner to /, where the landing sends one with a course on to /my (0353)", () => {
    expect(wordmarkHref({ isEditor: false })).toBe("/");
    expect(landingRedirect(undefined, { isEditor: false, hasCourse: true })).toBe(LEARNER_HOME);
    expect(landingRedirect(undefined, { isEditor: false, hasCourse: false })).toBeNull();
  });
});
