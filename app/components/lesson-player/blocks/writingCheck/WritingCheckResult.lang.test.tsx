import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { StoredWritingCheck } from "@/lib/writing/analysis/schema";
import { LessonCopyProvider } from "../../LessonCopyContext";
import { WritingCheckResult } from "./WritingCheckResult";

/**
 * docs/decisions/0364 with 0313 Decision 17: the finished check's box is Russian at A2 under either
 * saved choice; at B1 it follows the page, Russian under "ru" and English under "en" and with no
 * language at all (Studio renders it outside any lesson page).
 */

afterEach(cleanup);

const BODY = "Yesterday I go to the sea with my friends.";
const at = (q: string) => ({ start: BODY.indexOf(q), end: BODY.indexOf(q) + q.length });
const RESULT: StoredWritingCheck = {
  v: 1,
  taskFit: "on_task",
  summary: "A clear little story.",
  strengths: [{ quote: "with my friends", span: at("with my friends"), note: "A natural phrase." }],
  errors: [
    { quote: "I go", span: at("I go"), correction: "I went", category: "grammar", explanation: "It happened yesterday." },
    { quote: "the sea", span: at("the sea"), correction: "the seaside", category: "vocabulary", explanation: "More natural here." },
  ],
  mainError: 0,
  expressions: [],
  upgrades: [],
  improved: "Yesterday I went to the seaside with my friends.",
  goal: "Use the past simple for yesterday.",
  level: "B1",
};

const RU = ["Что исправить", "Твой текст", "Что получилось", "Твой текст с исправлениями", "Цель на следующий текст", "Ещё исправления: 1"];
const EN = ["One thing to fix", "Your text", "What worked", "Your text, corrected", "Your goal for next time", "See 1 more to fix"];

function draw(level: "A2" | "B1", lang: "en" | "ru" | null) {
  const box: ReactNode = <WritingCheckResult body={BODY} result={{ ...RESULT, level }} headline={null} />;
  return render(lang ? <LessonCopyProvider lang={lang}>{box}</LessonCopyProvider> : box);
}

function expectRussian() {
  for (const t of RU) expect(screen.getByText(t), t).toBeTruthy();
  for (const t of EN) expect(screen.queryByText(t), t).toBeNull();
}
function expectEnglish() {
  for (const t of EN) expect(screen.getByText(t), t).toBeTruthy();
  for (const t of RU) expect(screen.queryByText(t), t).toBeNull();
}

describe("WritingCheckResult's language (0364, 0313 D17)", () => {
  it("is Russian at A2 under either choice", () => {
    draw("A2", "en");
    expectRussian();
    cleanup();
    draw("A2", "ru");
    expectRussian();
  });

  it("is Russian at B1 under ru", () => {
    draw("B1", "ru");
    expectRussian();
  });

  it("is English at B1 under en and with no language (Studio)", () => {
    draw("B1", "en");
    expectEnglish();
    cleanup();
    draw("B1", null);
    expectEnglish();
  });
});
