import { describe, expect, it } from "vitest";
import { shouldConfirmLeave, type LeaveClick } from "./unsavedChangesGuard";

const here = "http://localhost:3000/studio/courses/c1/lessons/l1";
const click = (over: Partial<LeaveClick> = {}): LeaveClick => ({
  button: 0,
  modified: false,
  href: "/studio/courses",
  target: null,
  download: false,
  ...over,
});

describe("shouldConfirmLeave (docs/decisions/0259)", () => {
  it("asks on a plain click to another Studio page", () => {
    expect(shouldConfirmLeave(click(), here)).toBe(true);
    expect(shouldConfirmLeave(click({ href: "http://localhost:3000/studio/learners" }), here)).toBe(true);
  });

  it("asks on a link to the same path with another query", () => {
    expect(shouldConfirmLeave(click({ href: `${here}?x=1` }), here)).toBe(true);
  });

  it("does not ask when the page stays open", () => {
    expect(shouldConfirmLeave(click({ modified: true }), here)).toBe(false);
    expect(shouldConfirmLeave(click({ button: 1 }), here)).toBe(false);
    expect(shouldConfirmLeave(click({ target: "_blank" }), here)).toBe(false);
    expect(shouldConfirmLeave(click({ download: true }), here)).toBe(false);
  });

  it("does not ask for another origin, a hash on this page or no href", () => {
    expect(shouldConfirmLeave(click({ href: "https://www.youtube.com/watch?v=x" }), here)).toBe(false);
    expect(shouldConfirmLeave(click({ href: `${here}#block-3` }), here)).toBe(false);
    expect(shouldConfirmLeave(click({ href: null }), here)).toBe(false);
  });

  it("treats target=_self as this tab", () => {
    expect(shouldConfirmLeave(click({ target: "_self" }), here)).toBe(true);
  });
});
