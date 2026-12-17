import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PublicCourseLesson } from "@/lib/coursePageProgress";
import { courseCopy } from "./courseCopy";
import { LessonListItem } from "./LessonListItem";

/** PAY-001 (docs/decisions/0136) — the cue follows the SQL state, not the access level. */

afterEach(cleanup);

const base: PublicCourseLesson = {
  slug: "l",
  title: "Lesson",
  description: null,
  itemCount: 0, audioCount: 0,
  estimatedMinutes: null,
  accessLevel: "anyone",
  state: "open",
  opensAt: null,
  week: null,
  ordinal: 1,
};

function row(lesson: Partial<PublicCourseLesson>) {
  render(
    <ol>
      <LessonListItem lang="en" href="/x" position={1} lesson={{ ...base, ...lesson }} showFreeBadge={false} progress={{ complete: false, bestPercent: null, inProgress: null }} />
    </ol>,
  );
}

describe("LessonListItem cue", () => {
  it("needs_entitlement shows the paid pill", () => {
    row({ accessLevel: "entitled", state: "needs_entitlement" });
    expect(screen.getByText(courseCopy.en.paidBadge)).toBeTruthy();
  });
  it("needs_sign_in shows the sign-in pill", () => {
    row({ accessLevel: "signed_in", state: "needs_sign_in" });
    expect(screen.getByText(courseCopy.en.signInBadge)).toBeTruthy();
  });
  it("an open lesson shows neither, even when its level is entitled (a grant)", () => {
    row({ accessLevel: "entitled", state: "open" });
    expect(screen.queryByText(courseCopy.en.paidBadge)).toBeNull();
    expect(screen.queryByText(courseCopy.en.signInBadge)).toBeNull();
  });
});

describe("LessonListItem in-progress chip (PROG-027, 0330)", () => {
  function progressRow(answered: number, total: number) {
    render(
      <ol>
        <LessonListItem lang="en" href="/x" position={1} lesson={base} showFreeBadge={false}
          progress={{ complete: false, bestPercent: null, inProgress: { answered, total } }} />
      </ol>,
    );
  }
  it("a started lesson with no exercise answered says Started, never 0 of N", () => {
    progressRow(0, 0);
    expect(screen.getByText(courseCopy.en.startedLabel)).toBeTruthy();
    expect(screen.queryByText(courseCopy.en.inProgressLabel(0, 0))).toBeNull();
  });
  it("an exercise answered keeps N of M exercises (control)", () => {
    progressRow(1, 3);
    expect(screen.getByText(courseCopy.en.inProgressLabel(1, 3))).toBeTruthy();
    expect(screen.queryByText(courseCopy.en.startedLabel)).toBeNull();
  });
});
