import { describe, expect, it } from "vitest";
import { LANDING_VIEW_HREF } from "./landingView";
import { landingRedirect, LEARNER_HOME, postSignInDest, signInDestDependsOnRole, STUDIO_HOME } from "./postSignInDest";

describe("postSignInDest", () => {
  it("sends an editor with next=/ to /studio", () => {
    expect(postSignInDest("/", true)).toBe(STUDIO_HOME);
    expect(STUDIO_HOME).toBe("/studio");
  });

  it("sends a learner with next=/ to /my (0308)", () => {
    expect(postSignInDest("/", false)).toBe(LEARNER_HOME);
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
  it("sends a signed-in learner to /my and an editor to /studio", () => {
    expect(landingRedirect(undefined, { isEditor: false })).toBe("/my");
    expect(landingRedirect(undefined, { isEditor: true })).toBe("/studio");
  });

  it("shows the landing to a visitor, whatever the view", () => {
    expect(landingRedirect(undefined, null)).toBeNull();
    expect(landingRedirect("landing", null)).toBeNull();
  });

  it("shows the landing to a signed-in person who follows LANDING_VIEW_HREF", () => {
    const view = new URL(LANDING_VIEW_HREF, "https://example.invalid").searchParams.get("view") ?? undefined;
    expect(view).toBeDefined();
    expect(landingRedirect(view, { isEditor: false })).toBeNull();
    expect(landingRedirect(view, { isEditor: true })).toBeNull();
  });

  it("an unknown or repeated view is not the landing view", () => {
    expect(landingRedirect("other", { isEditor: false })).toBe("/my");
    expect(landingRedirect(["landing", "landing"], { isEditor: false })).toBe("/my");
  });
});
