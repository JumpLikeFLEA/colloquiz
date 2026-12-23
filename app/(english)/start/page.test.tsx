import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { LiveState } from "@/lib/onboarding/playable";

const state = vi.hoisted(() => ({ lang: "en", live: {} as LiveState, catalogue: null as unknown }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.lang === "ru" ? { value: "ru" } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/signedInAccount", () => ({ getSignedInAccount: async () => null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
// BandTopBar is an async Server Component (0353: it asks getSignedInAccount for the logo's link),
// which renderToStaticMarkup cannot render. A sync stand-in keeps the back link.
vi.mock("../BandTopBar", () => ({
  BandTopBar: ({ back }: { back?: { href: string; label: string } }) => (back ? <a href={back.href}>{back.label}</a> : null),
}));
vi.mock("@/lib/onboarding/liveRead", () => ({
  readQuizLiveState: async () => ({ live: state.live, catalogue: state.catalogue }),
}));

import StartPage from "./page";

const course = (title: string, firstOpenLessonSlug: string | null, level = "A2") => ({ live: true, title, level, firstOpenLessonSlug });

/** The page's searchParams object for a query string: a repeated key is an array, as Next gives it. */
function searchParamsOf(qs: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [k, v] of new URLSearchParams(qs)) (out[k] ??= []).push(v);
  return out;
}
const render = async (qs: string) => renderToStaticMarkup(await StartPage({ searchParams: Promise.resolve(searchParamsOf(qs)) }));
const redirectTarget = async (qs: string) => {
  try {
    await render(qs);
  } catch (e) {
    return (e as Error).message.replace("REDIRECT ", "");
  }
  return null;
};
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));

beforeEach(() => {
  state.lang = "en";
  state.live = {};
  state.catalogue = null;
});

describe("/start steps", () => {
  it("Q1 on a bare URL: the intro, six checkboxes, Next, step 1 of 3, no error", async () => {
    const html = await render("");
    expect(html).toContain("Let&#x27;s find where you should start");
    expect(html).toContain("2–4 questions · 30 seconds");
    expect(html).toContain("What do you need English for most right now?");
    expect(html.match(/type="checkbox"/g)).toHaveLength(6);
    expect(html).toContain("Question 1");
    expect(html).toContain('aria-valuemax="3"');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('checked=""');
  });

  it("Q1 with nothing ticked: 'Pick at least one'", async () => {
    expect(await render("s=1")).toContain("Pick at least one");
  });

  it("Q1 with three ticked: 'You can pick up to two' and the three picks kept", async () => {
    const html = await render("s=1&g=talk&g=travel&g=work");
    expect(html).toContain("You can pick up to two");
    expect(html.match(/checked=""/g)).toHaveLength(3);
  });

  it("a good Q1 submission redirects to the canonical URL, dropping Q3 answers that no longer apply", async () => {
    expect(await redirectTarget("s=1&g=talk&g=work")).toBe("/start?g=talk&g=work");
    // Editing: the old goals travel as og; the level survives, a Q3 whose question changed does not.
    expect(await redirectTarget("s=1&og=talk&g=travel&l=1&talk=2")).toBe("/start?g=travel&l=1");
  });

  it("Q2 after goals: four answer links carrying the goals, and Back to Q1; step 2 of 3", async () => {
    const html = await render("g=talk");
    expect(html).toContain("Which sounds most like you?");
    expect(html).toContain("Question 2");
    expect(hrefs(html).filter((h) => h.startsWith("/start?"))).toEqual([
      "/start?g=talk&l=1",
      "/start?g=talk&l=2",
      "/start?g=talk&l=3",
      "/start?g=talk&l=4",
      "/start?g=talk&q=1",
    ]);
    expect(html).not.toContain('role="alert"');
  });

  it("Q2 with an unreadable level: the step is asked again with 'Pick an answer'", async () => {
    expect(await render("g=talk&l=9")).toContain("Pick an answer");
  });

  it("Q3 names the goal in the label and asks the branch's question; step 3 of 3", async () => {
    const html = await render("g=talk&l=1");
    expect(html).toContain("Question 3 · To talk with people more freely");
    expect(html).toContain("What happens most often when you talk to someone?");
    expect(html).toContain('aria-valuenow="3"');
  });

  it("talk + work at A2 asks three questions (work asks nothing: p1 is already there)", async () => {
    expect(await render("g=talk&g=work&l=1")).toContain('aria-valuemax="3"');
    expect(await render("g=talk&g=work&l=1&talk=1")).toContain("Your result");
  });

  it("talk + travel at A2 asks four", async () => {
    expect(await render("g=talk&g=travel&l=1&talk=1")).toContain('aria-valuemax="4"');
  });

  it("a Q3 with an out-of-range answer is asked again with 'Pick an answer'", async () => {
    expect(await render("g=talk&l=1&talk=9")).toContain("Pick an answer");
  });

  it("a revisited step marks the picked answer and offers a way forward", async () => {
    const html = await render("g=talk&l=2&q=2");
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("Next"); // talk's Q3 is unanswered: the way forward is a question, not the result
    expect(html).not.toContain("Show my route");
  });

  it("a revisited step before a finished result forwards with 'Show my route'", async () => {
    expect(await render("g=travel&l=1&travel=1&q=2")).toContain("Show my route");
  });

  it("ignores tracking params and resumes where the answers end", async () => {
    expect(await render("g=talk&fbclid=x&utm_source=y")).toContain("Which sounds most like you?");
  });

  it("speaks Russian with the saved choice", async () => {
    state.lang = "ru";
    const html = await render("g=talk&l=1");
    expect(html).toContain("Вопрос 3 · свободнее разговаривать с людьми");
    expect(html).toContain("Что чаще всего происходит в разговоре?");
  });
});

describe("/start result", () => {
  it("a playable route: the start course first with its badge, a Start for free link to the lesson, courses linked, no price", async () => {
    state.live = { "no-way": course("No way!", "intro") };
    const html = await render("g=talk&l=1&talk=1");
    expect(html).toContain("Your result");
    expect(html).toContain("Route · A2");
    expect(html).toContain("Start speaking");
    expect(html).toContain("You said: &quot;I get lost and don&#x27;t know how to react&quot;. This route is about exactly that.");
    expect(html).toContain("Start here: lesson 1 is free");
    expect(hrefs(html)).toContain("/courses/no-way/intro");
    expect(hrefs(html)).toContain("/courses/no-way");
    expect(html.match(/Coming soon/g)).toHaveLength(3); // the other three p1 courses are not live
    expect(html).toContain("Start over");
    expect(hrefs(html)).toContain("/courses");
    expect(html).not.toMatch(/[$€]|price/i);
  });

  it("a route with nothing playable: the note, and a start link into p1's first playable course", async () => {
    state.live = { "tricky-pairs": course("Tricky Pairs", null, "A2"), "no-way": course("No way!", "intro") };
    const html = await render("g=talk&l=3&talk=2");
    expect(html).toContain("Sound livelier");
    expect(html).toContain("This route is still being filled. Meanwhile, start with the free lesson of &quot;No way!&quot;.");
    expect(hrefs(html)).toContain("/courses/no-way/intro");
    expect(hrefs(html)).toContain("/courses/tricky-pairs"); // live, so linked, though not playable
  });

  it("nothing playable anywhere and no catalogue course: the note and button are left out", async () => {
    state.live = {};
    const html = await render("g=talk&l=3&talk=2");
    expect(html).not.toContain("Start for free");
    expect(html).not.toContain("still being filled");
  });

  it("two routes: two cards, each with its own start button", async () => {
    state.live = { "no-way": course("No way!", "a"), "groundhog-day": course("Groundhog Day", "b") };
    const html = await render("g=talk&g=grammar&l=1&talk=1&grammar=1");
    expect(html).toContain("Start speaking");
    expect(html).toContain("Tenses in action");
    expect(html.match(/Start for free/g)).toHaveLength(2);
    expect(hrefs(html)).toContain("/courses/no-way/a");
    expect(hrefs(html)).toContain("/courses/groundhog-day/b");
  });

  it("fun + B1: the songs showcase lists only live song courses, with the also-fits line", async () => {
    state.live = { "songs-enjoy-the-silence": course("Learn English With Songs: Depeche Mode “Enjoy the Silence”", null, "B1") };
    const html = await render("g=fun&l=3");
    expect(html).toContain("Learning with songs");
    expect(html).toContain("Pick a song you love; the first lesson is free.");
    expect(hrefs(html)).toContain("/courses/songs-enjoy-the-silence");
    expect(html).not.toContain("songs-in-the-end");
    expect(html).toContain("The &quot;Sound livelier&quot; route fits too: Tricky Pairs, Drama Queen, Conspiracy Theory");
    expect(html).not.toContain("Start for free"); // the showcase is not a route
  });

  it("fun + B1 with talk: p4 is already a route, so the also-fits line is dropped", async () => {
    state.live = {};
    const html = await render("g=talk&g=fun&l=3&talk=1");
    expect(html).toContain("Sound livelier");
    expect(html).not.toContain("fits too");
  });

  it("work + A2: p1 with the next-step line", async () => {
    state.live = { "whats-the-word": course("What's the word?", "a") };
    const html = await render("g=work&l=1&work=1");
    expect(html).toContain("Start speaking");
    expect(html).toContain("Next step: &quot;English for work&quot;");
  });

  it("fun + A2: the songs note shows while no A2 song course is live, and hides once one is", async () => {
    state.live = {};
    expect(await render("g=fun&l=1")).toContain("Song courses open up at B1");
    state.live = { "songs-lonely-day": course("Lonely Day", "a", "A2") };
    expect(await render("g=fun&l=1")).not.toContain("Song courses open up at B1");
  });

  it("Russian: the quote is lower-cased and the badge is the partner's line", async () => {
    state.lang = "ru";
    state.live = { "no-way": course("No way!", "a") };
    const html = await render("g=talk&l=1&talk=1");
    expect(html).toContain("Вы сказали: «теряюсь и не знаю, как отреагировать». Этот маршрут как раз про это.");
    expect(html).toContain("Начните отсюда, урок 1 бесплатно");
    expect(html).toContain("Начать бесплатно");
    expect(html).toContain("Пройти заново");
  });
});
