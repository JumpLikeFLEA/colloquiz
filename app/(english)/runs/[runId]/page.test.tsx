import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import type { FinalScreen } from "@/lib/finalScreen";
import type { FinalAnalysisView } from "@/lib/voice/analysis/finalView";

/**
 * docs/decisions/0364: the before/after screen follows the saved EN/RU choice, with the switch in
 * its top bar, signed out and with a screen to show. The reads are mocked: what the page decides
 * from them is lib/voice/beforeAfter.ts's, tested there.
 */

const state = vi.hoisted(() => ({
  lang: "en" as "en" | "ru",
  screen: { state: "not_found" } as FinalScreen,
  analysis: { kind: "none" } as FinalAnalysisView,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: state.lang }) }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/lib/signedInAccount", () => ({ getSignedInAccount: async () => null }));
vi.mock("@/lib/finalScreen", () => ({ getFinalScreen: async () => state.screen }));
vi.mock("@/lib/voice/analysis/learnerRead", () => ({ getFinalAnalysis: async () => state.analysis }));
vi.mock("../../setSurfaceLang", () => ({ setSurfaceLang: async () => {} }));
vi.mock("../../BandTopBar", () => ({
  BandTopBar: ({ back, toggle }: { back?: { href: string; label: string }; toggle?: ReactNode }) => (
    <header>
      {toggle}
      {back && <a href={back.href}>{back.label}</a>}
    </header>
  ),
}));

import FinalScreenPage from "./page";

const RUN = { runId: "c0050000-0000-4000-8000-00000000f1a1", runTitle: "Spring run", courseSlug: "cohort", courseTitle: "Cohort Course" };
const location = (slug: string, title: string) => ({
  lessonId: `l-${slug}`,
  blockId: "v1",
  slug,
  title,
  linkable: true,
  prompt: [{ text: "Tell us about your week." }],
});

const render = async () => renderToStaticMarkup(await FinalScreenPage({ params: Promise.resolve({ runId: RUN.runId }) }));

beforeEach(() => {
  state.lang = "en";
  state.analysis = { kind: "none" };
});

describe("/runs/<run> in the saved language (0364)", () => {
  it("signed out, in Russian: the switch, «До и после», «К курсу» and the sign-in card, no English", async () => {
    state.screen = { state: "signed_out", ...RUN };
    state.lang = "ru";
    const html = await render();
    expect(html).toContain('aria-label="Язык"');
    for (const ru of ["До и после", "К курсу", "Войдите, чтобы увидеть свои записи до и после", "Войти"]) expect(html).toContain(ru);
    for (const en of ["Before and after", "Back to course", "Sign in to see your before and after"]) expect(html).not.toContain(en);
  });

  it("signed out, in English: unchanged", async () => {
    state.screen = { state: "signed_out", ...RUN };
    const html = await render();
    expect(html).toContain('aria-label="Language"');
    for (const en of ["Before and after", "Back to course", "Sign in to see your before and after"]) expect(html).toContain(en);
    expect(html).not.toMatch(/[а-яё]/i);
  });

  it("ok, in Russian: the slots, the template with the lesson link, the comment and the AI card in Russian", async () => {
    state.screen = {
      state: "ok",
      ...RUN,
      view: {
        before: { kind: "missing", location: location("week-1", "Week one") },
        after: { kind: "removed", location: location("week-4", "Week four"), submittedAt: "2026-11-01T00:00:00Z" },
        comment: { kind: "pending" },
      },
      playback: {},
    };
    state.analysis = { kind: "working" };
    state.lang = "ru";
    const html = await render();
    for (const ru of [
      "Одно и то же задание, записанное в начале курса и в конце.",
      ">До<",
      ">После<",
      "Вы ещё не отправили запись для этого задания.",
      "Эта запись удалена после окончания курса. Вы её записывали.",
      "Итоговый комментарий",
    ]) expect(html).toContain(ru);
    // «Запишите её в уроке <link>.» with the authored title as written.
    expect(html).toMatch(/Запишите её в уроке <a [^>]*href="\/courses\/cohort\/week-1"[^>]*>Week one<\/a>\./);
    for (const en of ["The same task", "Record it in", "Final comment", ">Before<", ">After<"]) expect(html).not.toContain(en);
  });

  it("ok, in English: the lesson link sits in the same sentence as before", async () => {
    state.screen = {
      state: "ok",
      ...RUN,
      view: {
        before: { kind: "missing", location: location("week-1", "Week one") },
        after: { kind: "unknown" },
        comment: { kind: "pending" },
      },
      playback: {},
    };
    const html = await render();
    expect(html).toMatch(/Record it in <a [^>]*href="\/courses\/cohort\/week-1"[^>]*>Week one<\/a>\./);
    expect(html).not.toMatch(/[а-яё]/i);
  });
});
