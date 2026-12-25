import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WritingTaskBlock } from "@/lib/lessons";
import type { WritingCheckContext, WritingCheckView } from "@/lib/writing/analysis/view";
import { checkHeadline } from "@/lib/writing/analysis/headlineText";
import type { StoredWritingCheck } from "@/lib/writing/analysis/schema";
import type { WritingTaskState } from "@/lib/writing/state";
import { WritingTaskBlockView } from "../WritingTaskBlock";
import { LessonCopyProvider } from "../../LessonCopyContext";
import { WritingCheck } from "./WritingCheck";

/**
 * WRITE-010 (docs/decisions/0313) — the AI check's states on the writing card: the button (disabled
 * while empty), checking, the result, failed with Try again, already checked (a reload shows the
 * stored check), the daily cap, the visitor's sign-in line, and the check beside Send and the
 * teacher's feedback on a ticked task. The routes are faked.
 */

const block: WritingTaskBlock = { id: "w1", kind: "task", type: "writing", prompt: [{ text: "Write about your day." }], sendToTeacher: false };
const PATH = "/courses/c/l";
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
  expressions: [{ expression: "with my friends", quote: "with my friends", span: at("with my friends") }],
  upgrades: [],
  improved: "Yesterday I went to the seaside with my friends.",
  goal: "Use the past simple for yesterday.",
  level: "B1",
};
// The headline as the server words it (headlineText.ts): the card only draws the string it is sent.
const view = (status: WritingCheckView["status"], result: StoredWritingCheck | null = null): WritingCheckView => ({
  id: "c1",
  status,
  body: BODY,
  result,
  headline: result ? checkHeadline("c1", BODY, result) : null,
});
// RESULT lists two errors: a "has errors" line, its variant from the id. The card draws the first
// sentence in its own span, so a text query finds HEADLINE.lead.
const HEADLINE = checkHeadline("c1", BODY, RESULT);
const joined = (h: { lead: string; rest: string }) => (h.rest ? `${h.lead} ${h.rest}` : h.lead);
const signedIn = (checks: Record<string, WritingCheckView> = {}): WritingCheckContext => ({ lessonId: "lesson-1", signInNext: PATH, checks });

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
function mockFetch(impl: (url: string) => Response) {
  const fn = vi.fn(async (url: string) => impl(url));
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderCard(checkContext: WritingCheckContext | undefined, opts: { block?: WritingTaskBlock; state?: WritingTaskState } = {}) {
  return render(
    <WritingTaskBlockView
      block={opts.block ?? block}
      lessonPath={PATH}
      context={opts.state ? { lessonId: "lesson-1", blocks: { w1: opts.state } } : undefined}
      checkContext={checkContext}
    />,
  );
}
const type = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("WritingCheck — on the card", () => {
  it("is absent while the check is off (no context): the card is as before", async () => {
    renderCard(undefined);
    await screen.findByRole("textbox");
    expect(screen.queryByText("Check with AI")).toBeNull();
    expect(screen.queryByTestId("writing-check-sign-in")).toBeNull();
  });

  it("offers the button, disabled while the text is empty", async () => {
    renderCard(signedIn());
    const button = (await screen.findByRole("button", { name: "Check with AI" })) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    type("   ");
    expect(button.disabled).toBe(true);
    type(BODY);
    expect(button.disabled).toBe(false);
    expect(screen.getByText("One AI check per task. It reads your text as it is now.")).toBeTruthy();
  });

  it("asks a visitor to sign in, with a link back to this card", async () => {
    renderCard({ lessonId: null, signInNext: PATH, checks: {} });
    const box = await screen.findByTestId("writing-check-sign-in");
    expect(box.textContent).toContain("Sign in to check your text and get AI feedback on it.");
    const link = screen.getByRole("link", { name: "Sign in to check" });
    expect(link.getAttribute("href")).toBe(`/login?next=${encodeURIComponent(`${PATH}#writing-card-w1`)}`);
    expect(document.getElementById("writing-card-w1")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Check with AI" })).toBeNull();
  });

  it("sends the normalised text, then shows checking", async () => {
    const fetch = mockFetch(() => json(200, { ok: true, checkId: "c9" }));
    renderCard(signedIn());
    type(`  ${BODY}  `);
    fireEvent.click(await screen.findByRole("button", { name: "Check with AI" }));
    expect(await screen.findByText("Reading your text…")).toBeTruthy();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/writing/checks");
    expect(JSON.parse(String(init.body))).toEqual({ lessonId: "lesson-1", blockId: "w1", body: BODY });
    expect(screen.queryByRole("button", { name: "Check with AI" })).toBeNull();
  });

  it("shows a stored check after a reload, with no button and no request", async () => {
    const fetch = mockFetch(() => json(500, {}));
    renderCard(signedIn({ w1: view("done", RESULT) }));
    expect(await screen.findByText(HEADLINE.lead)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check with AI" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names the daily cap and hides the button", async () => {
    mockFetch(() => json(429, { ok: false, error: "daily_cap", retryAt: "2026-12-12T18:30:00.000000Z", checkId: null }));
    renderCard(signedIn());
    type(BODY);
    fireEvent.click(await screen.findByRole("button", { name: "Check with AI" }));
    expect(await screen.findByText(/You've used today's AI checks\. You can check again after /)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Check with AI" })).toBeNull();
  });

  it("says the check is off when the switch went off after the page was drawn", async () => {
    mockFetch(() => json(503, { ok: false, error: "off" }));
    renderCard(signedIn());
    type(BODY);
    fireEvent.click(await screen.findByRole("button", { name: "Check with AI" }));
    expect(await screen.findByText("AI feedback is off right now. Your text stays on this device.")).toBeTruthy();
  });

  it("keeps the button after a failed request, with the error line", async () => {
    mockFetch(() => {
      throw new Error("offline");
    });
    renderCard(signedIn());
    type(BODY);
    fireEvent.click(await screen.findByRole("button", { name: "Check with AI" }));
    expect(await screen.findByText("Couldn't start the check. Check your connection and try again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check with AI" })).toBeTruthy();
  });

  it("follows the existing check when the task was already checked elsewhere", async () => {
    mockFetch((url) =>
      url === "/api/writing/checks"
        ? json(409, { ok: false, error: "already_checked", checkId: "c1" })
        : json(200, { ok: true, check: view("done", RESULT) }),
    );
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderCard(signedIn());
    type(BODY);
    fireEvent.click(await screen.findByRole("button", { name: "Check with AI" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(await screen.findByText(HEADLINE.lead)).toBeTruthy();
  });

  it("sits beside Send and under the teacher's feedback on a ticked task", async () => {
    const ticked = { ...block, sendToTeacher: true };
    renderCard(signedIn(), { block: ticked, state: { route: "cohort", locked: false, submission: null, feedback: null } });
    expect(await screen.findByRole("button", { name: "Send" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Check with AI" })).toBeTruthy();
    cleanup();

    const locked: WritingTaskState = {
      route: "linked",
      locked: true,
      submission: { id: "s1", body: BODY, updatedAt: "2026-12-12T10:00:00Z" },
      feedback: { body: { paragraphs: [{ runs: [{ text: "Well done." }] }] }, publishedAt: "2026-12-12T11:00:00Z" },
    };
    renderCard(signedIn(), { block: ticked, state: locked });
    const button = (await screen.findByRole("button", { name: "Check with AI" })) as HTMLButtonElement;
    // The locked answer is the text it checks.
    expect(button.disabled).toBe(false);
    expect(screen.getByText("Feedback")).toBeTruthy();
    const order = [screen.getByText("Feedback"), button];
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("WritingCheck — polling and the result", () => {
  it("polls a pending check until it is done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchStatus = vi.fn().mockResolvedValueOnce({ ok: true, check: view("analysing") }).mockResolvedValue({ ok: true, check: view("done", RESULT) });
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("pending")} text={BODY} fetchStatus={fetchStatus} />);
    expect(screen.getByText("Reading your text…")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(screen.getByText("Reading your text…")).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByText(HEADLINE.lead)).toBeTruthy();
    expect(fetchStatus).toHaveBeenCalledWith("c1");
  });

  it("offers Try again on a failed check, which asks for a new one", async () => {
    const fetch = mockFetch(() => json(200, { ok: true, checkId: "c2" }));
    const fetchStatus = vi.fn().mockResolvedValue({ ok: true, check: { ...view("pending"), id: "c2" } });
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("failed")} text={BODY} fetchStatus={fetchStatus} />);
    expect(screen.getByText("We couldn't check your text. It doesn't count towards your limit.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Reading your text…")).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("draws the result: headline, one fix with the rest folded, marks, what worked, the corrected text, phrases, goal and disclaimer", () => {
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", RESULT)} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByRole("region", { name: "AI feedback" })).toBeTruthy();
    // One h4: the first sentence bold and large, the rest on its own line, smaller (WRITE-012).
    const h4 = screen.getByTestId("writing-check-headline").querySelector("h4")!;
    expect(h4.textContent).toBe(joined(HEADLINE));
    const [lead, rest] = Array.from(h4.querySelectorAll("span"));
    expect([lead.textContent, lead.className]).toEqual([HEADLINE.lead, "block text-lg font-bold"]);
    expect([rest.textContent, rest.className]).toEqual([HEADLINE.rest, "block text-base font-medium"]);
    expect(screen.getByText("A clear little story.")).toBeTruthy();
    expect(screen.getByText("One thing to fix")).toBeTruthy();
    expect(screen.getByText("It happened yesterday.")).toBeTruthy();
    expect(screen.getByText("See 1 more to fix")).toBeTruthy();
    const marks = Array.from(document.querySelectorAll("mark")).map((m) => m.textContent);
    expect(marks).toEqual(["I go", "the sea", "with my friends"]);
    expect(screen.getByText("A natural phrase.")).toBeTruthy();
    expect(screen.getByText("Yesterday I went to the seaside with my friends.")).toBeTruthy();
    expect(screen.getByText("Lesson phrases you used")).toBeTruthy();
    expect(screen.getByText("Use the past simple for yesterday.")).toBeTruthy();
    expect(screen.getByText(/It is not a grade\./)).toBeTruthy();
    // Feedback, not a grade (0313 Decision 5): no percentage or score anywhere.
    expect(document.body.textContent).not.toMatch(/\d+\s*%|score/i);
  });

  it("draws an off-task text as one muted card, with no praise, marks or fixes", () => {
    const off = { ...RESULT, taskFit: "off_task" as const, summary: "This is about the sea, not your day." };
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", off)} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByTestId("writing-check-off-task")).toBeTruthy();
    // Off task: one muted line, not split.
    expect(screen.getByText(joined(checkHeadline("c1", BODY, off)))).toBeTruthy();
    expect(screen.queryByText(HEADLINE.lead)).toBeNull();
    expect(screen.queryByTestId("writing-check-headline")).toBeNull();
    expect(screen.queryByText("One thing to fix")).toBeNull();
    expect(document.querySelectorAll("mark")).toHaveLength(0);
  });

  it("draws upgrades as options after the corrected text, never marked in the learner's text (check-v2)", () => {
    const withUpgrade = {
      ...RESULT,
      upgrades: [{ quote: "to the sea", span: at("to the sea"), better: "to the seaside", note: "To sound more natural, try this." }],
    };
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", withUpgrade)} text="" fetchStatus={vi.fn()} />);
    const section = screen.getByTestId("writing-check-upgrades");
    expect(section.textContent).toContain("To sound more natural");
    expect(section.textContent).toContain("“to the seaside”");
    expect(section.textContent).toContain("To sound more natural, try this.");
    expect(section.querySelector("del")).toBeNull();
    const improved = screen.getByText("Your text, corrected");
    expect(improved.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(Array.from(document.querySelectorAll("mark")).map((m) => m.textContent)).not.toContain("to the sea");
  });

  it("draws no headline line when the view carries none, and the rest as before", () => {
    const bare = { ...view("done", RESULT), headline: null };
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={bare} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByTestId("writing-check-headline").querySelector("h4")).toBeNull();
    expect(screen.getByText("A clear little story.")).toBeTruthy();
  });

  it("has no upgrades section when there are none", () => {
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", RESULT)} text="" fetchStatus={vi.fn()} />);
    expect(screen.queryByTestId("writing-check-upgrades")).toBeNull();
  });

  it("draws the box in Russian for a result checked at A2, and in English at B1 (0313 Decision 17)", () => {
    const a2 = { ...RESULT, level: "A2" as const, upgrades: [] };
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", a2)} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Отзыв ИИ" })).toBeTruthy();
    for (const t of [checkHeadline("c1", BODY, a2).lead, "Что исправить", "Твой текст", "Что получилось", "Твой текст с исправлениями", "Цель на следующий текст", "Ещё исправления: 1"]) {
      expect(screen.getByText(t)).toBeTruthy();
    }
    expect(screen.getByText(/Это не оценка\./)).toBeTruthy();
    expect(screen.queryByText("One thing to fix")).toBeNull();
    cleanup();
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", { ...RESULT, level: "B1" })} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByRole("region", { name: "AI feedback" })).toBeTruthy();
    expect(screen.getByText("One thing to fix")).toBeTruthy();
  });

  it("shows a done check whose result does not read as a failure, with no retry", () => {
    render(<WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={view("done", null)} text="" fetchStatus={vi.fn()} />);
    expect(screen.getByText("We couldn't show this feedback.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("WritingCheck — the headline after an EN/RU switch (0364)", () => {
  // A switch re-renders the page in place: the provider gets the new language and the page hands
  // the card the same check with its headline worded again on the server (writingCheckContext.ts).
  const en = checkHeadline("c1", BODY, RESULT, "en");
  const ru = checkHeadline("c1", BODY, RESULT, "ru");
  const at = (lang: "en" | "ru", initial: WritingCheckView | null, fetchStatus = vi.fn()) => (
    <LessonCopyProvider lang={lang}>
      <WritingCheck blockId="w1" lessonId="lesson-1" signInNext={PATH} initial={initial} text="" fetchStatus={fetchStatus} />
    </LessonCopyProvider>
  );

  it("words a stored B1 check's headline again in the new language, both ways", () => {
    expect(ru.lead).not.toBe(en.lead);
    const { rerender } = render(at("en", { ...view("done", RESULT), headline: en }));
    expect(screen.getByText(en.lead)).toBeTruthy();
    rerender(at("ru", { ...view("done", RESULT), headline: ru }));
    expect(screen.getByText(ru.lead)).toBeTruthy();
    expect(screen.queryByText(en.lead)).toBeNull();
    rerender(at("en", { ...view("done", RESULT), headline: en }));
    expect(screen.getByText(en.lead)).toBeTruthy();
    expect(screen.queryByText(ru.lead)).toBeNull();
  });

  it("takes the new headline for a check that finished by polling before the switch", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchStatus = vi.fn().mockResolvedValue({ ok: true, check: { ...view("done", RESULT), headline: en } });
    const { rerender } = render(at("en", view("pending"), fetchStatus));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(screen.getByText(en.lead)).toBeTruthy();
    rerender(at("ru", { ...view("done", RESULT), headline: ru }, fetchStatus));
    expect(screen.getByText(ru.lead)).toBeTruthy();
    expect(screen.queryByText(en.lead)).toBeNull();
  });

  it("keeps the polled headline while the page carries another check or none", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fetchStatus = vi.fn().mockResolvedValue({ ok: true, check: { ...view("done", RESULT), headline: en } });
    const { rerender } = render(at("en", view("pending"), fetchStatus));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    rerender(at("en", { ...view("done", RESULT), id: "other", headline: ru }, fetchStatus));
    expect(screen.getByText(en.lead)).toBeTruthy();
    rerender(at("en", null, fetchStatus));
    expect(screen.getByText(en.lead)).toBeTruthy();
  });
});
