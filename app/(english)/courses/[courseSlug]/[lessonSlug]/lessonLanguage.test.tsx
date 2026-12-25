import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PLAYGROUND_EXAMPLES } from "@/lib/items/__fixtures__/playgroundExamples";
import type { TheoryBlock } from "@/lib/lessons";
import { LessonPlayer, practiceRenderer } from "@/app/components/lesson-player";
import { LessonCopyProvider } from "@/app/components/lesson-player/LessonCopyContext";

/**
 * docs/decisions/0364 — the lesson's own screens in the saved language: the band with its switch,
 * the denied screens (paid with and without "Buy the course", sign-in, scheduled), and the player
 * with the Russian strings the page sends or with none (Studio's and the demo's English). Under
 * "ru" each shows the spec's Russian and none of its English twins; under "en" it is unchanged.
 */

// The switch's Server Action reads next/headers to write; never called here.
vi.mock("../../../setSurfaceLang", () => ({ setSurfaceLang: async () => {} }));
// BandTopBar is an async Server Component, which renderToStaticMarkup cannot render (the
// start/page.test.tsx precedent). A sync stand-in keeps what the band hands it.
vi.mock("../../../BandTopBar", () => ({
  BandTopBar: ({ back, toggle }: { back?: { href: string; label: string }; toggle?: ReactNode }) => (
    <header>
      {toggle}
      {back && <a href={back.href}>{back.label}</a>}
    </header>
  ),
}));

import { LessonBand } from "./LessonBand";
import { LessonUnavailable } from "./LessonUnavailable";
import { lessonCopyPayload } from "./lessonCopyPayload";

afterEach(cleanup);

const band = (lang: "en" | "ru") =>
  renderToStaticMarkup(
    <LessonBand
      lang={lang}
      courseSlug="future"
      courseTitle="Future Imperfect"
      title="Will or going to"
      description={null}
      position={{ index: 2, total: 8 }}
      estimatedMinutes={12}
      itemCount={5}
      account={null}
    />,
  );

describe("LessonBand (0364)", () => {
  it("in Russian: the switch named «Язык» with RU pressed, «К курсу», «Урок 2 из 8», «12 мин», «5 заданий»", () => {
    const html = band("ru");
    expect(html).toContain('aria-label="Язык"');
    expect(html).toMatch(/aria-pressed="true"[^>]*lang="ru"/);
    for (const ru of ["К курсу", "Урок 2 из 8", "12 мин", "5 заданий"]) expect(html).toContain(ru);
    for (const en of ["Back to course", "Lesson 2 of 8", "12 min", "exercises", 'aria-label="Language"']) expect(html).not.toContain(en);
    // Authored content is not translated.
    expect(html).toContain("Will or going to");
  });

  it("in English: unchanged, with the switch named Language and EN pressed", () => {
    const html = band("en");
    expect(html).toContain('aria-label="Language"');
    expect(html).toMatch(/aria-pressed="true"[^>]*lang="en"/);
    for (const en of ["Back to course", "Lesson 2 of 8", "12 min", "5 exercises"]) expect(html).toContain(en);
    expect(html).not.toMatch(/[а-яё]/i);
  });

  it("uses the Russian plural forms", () => {
    const one = renderToStaticMarkup(
      <LessonBand lang="ru" courseSlug="f" courseTitle="F" title="T" description={null} position={null} estimatedMinutes={null} itemCount={1} account={null} />,
    );
    const few = renderToStaticMarkup(
      <LessonBand lang="ru" courseSlug="f" courseTitle="F" title="T" description={null} position={null} estimatedMinutes={null} itemCount={3} account={null} />,
    );
    expect(one).toContain("1 задание");
    expect(few).toContain("3 задания");
  });
});

const teaser: TheoryBlock[] = [
  { id: "p1", kind: "theory", type: "prose", text: [{ text: "Use going to for plans." }] },
  { id: "e1", kind: "theory", type: "example", text: [{ text: "I'm going to call her." }] },
];

describe("LessonUnavailable in Russian (0364)", () => {
  it("needs_entitlement without Buy: the Russian notice and «К курсу», no English", () => {
    render(<LessonUnavailable lang="ru" band={null} courseSlug="f" lessonPath="/courses/f/l" state={{ access: "needs_entitlement", howToJoinUrl: "https://x.test" }} />);
    expect(screen.getByText("Этот урок откроется после покупки курса.")).toBeDefined();
    expect(screen.getByRole("link", { name: "Как получить доступ" })).toBeDefined();
    expect(screen.getByRole("link", { name: "К курсу" })).toBeDefined();
    expect(screen.queryByRole("link", { name: "Купить курс" })).toBeNull();
    for (const en of ["This lesson opens when you buy the course.", "How to get access", "Back to course"]) expect(screen.queryByText(en)).toBeNull();
  });

  it("needs_entitlement with Buy: «Купить курс» first", () => {
    render(<LessonUnavailable lang="ru" band={null} courseSlug="f" lessonPath="/courses/f/l" state={{ access: "needs_entitlement" }} buyHref="/courses/f/buy" />);
    expect(screen.getByRole("link", { name: "Купить курс" }).getAttribute("href")).toBe("/courses/f/buy");
    expect(screen.queryByText("Buy the course")).toBeNull();
  });

  it("needs_sign_in: the Russian card, the teaser's labels in Russian, the content as written", () => {
    const { container } = render(
      <LessonUnavailable
        lang="ru"
        band={null}
        courseSlug="f"
        lessonPath="/courses/f/l"
        state={{ access: "needs_sign_in", teaser, openLesson: { slug: "open", title: "An open lesson" } }}
      />,
    );
    for (const ru of ["Войдите, чтобы открыть этот урок", "Это бесплатно. Нужен только аккаунт.", "Пример"]) expect(screen.getByText(ru)).toBeDefined();
    expect(screen.getByRole("link", { name: "Войти или создать аккаунт" })).toBeDefined();
    expect(container.textContent).toContain("Или начните с открытого урока:");
    expect(container.textContent).toContain("Use going to for plans.");
    for (const en of ["Sign in to open this lesson", "Sign in or create an account", "Example", "Back to course"]) expect(screen.queryByText(en)).toBeNull();
  });

  it("scheduled: «Он откроется …» with the date in Russian (ru-RU)", () => {
    const { container } = render(
      <LessonUnavailable lang="ru" band={null} courseSlug="f" lessonPath="/courses/f/l" state={{ access: "scheduled", opensAt: "2026-11-09T17:00:00.000Z" }} />,
    );
    expect(screen.getByText("Этот урок ещё не открыт")).toBeDefined();
    const line = container.querySelector("time")?.parentElement?.textContent ?? "";
    expect(line).toMatch(/^Он откроется .+\.$/);
    expect(container.querySelector("time")?.textContent).toMatch(/ноябр/);
    expect(screen.queryByText("This lesson isn’t open yet")).toBeNull();
  });

  it("scheduled in English: the English line with an en-GB date, as before", () => {
    const { container } = render(
      <LessonUnavailable lang="en" band={null} courseSlug="f" lessonPath="/courses/f/l" state={{ access: "scheduled", opensAt: "2026-11-09T17:00:00.000Z" }} />,
    );
    expect(container.querySelector("time")?.parentElement?.textContent).toMatch(/^It opens on .+November.+\.$/);
  });
});

const raw = PLAYGROUND_EXAMPLES.find((e) => e.label === "selection — MCQ single")!.raw;
const document = [{ ...(raw as Record<string, unknown>), kind: "practice" }];
const NONE = { voice: false, writing: false, askTeacher: false, signedIn: false, whatsNext: false };

describe("the player's strings (0364)", () => {
  it("with the Russian the page sends: «Проверить», «Задание 1 из 1», and no English twin", async () => {
    render(
      <LessonCopyProvider lang="ru" copy={lessonCopyPayload("ru", NONE)}>
        <LessonPlayer document={document} attemptId="a1" practiceRenderer={practiceRenderer} />
      </LessonCopyProvider>,
    );
    expect(await screen.findByRole("button", { name: "Проверить" })).toBeDefined();
    expect(screen.getByText("Задание 1 из 1")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
    expect(screen.queryByText("Exercise 1 of 1")).toBeNull();
    expect(screen.getByText(/Осталось 1 задание/)).toBeDefined();
  });

  it("checked in Russian: the completion card and the review are Russian", async () => {
    render(
      <LessonCopyProvider lang="ru" copy={lessonCopyPayload("ru", NONE)}>
        <LessonPlayer document={document} attemptId="a1" practiceRenderer={practiceRenderer} courseSlug="f" />
      </LessonCopyProvider>,
    );
    fireEvent.click(await screen.findByRole("radio", { name: "She go to school every day." }));
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(screen.getByText("Урок пройден")).toBeDefined();
    expect(screen.getByText("Ваш результат")).toBeDefined();
    expect(screen.getByText("Разбор ответов")).toBeDefined();
    expect(screen.queryByText("Lesson complete")).toBeNull();
  });

  it("with none (Studio and the demo): the English default, «Check» and «Exercise 1 of 1»", async () => {
    render(<LessonPlayer document={document} attemptId="a1" practiceRenderer={practiceRenderer} />);
    expect(await screen.findByRole("button", { name: "Check" })).toBeDefined();
    expect(screen.getByText("Exercise 1 of 1")).toBeDefined();
    expect(screen.queryByText(/[а-яё]/i)).toBeNull();
  });
});
