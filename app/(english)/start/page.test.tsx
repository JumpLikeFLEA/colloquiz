import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { LiveState } from "@/lib/onboarding/playable";

const state = vi.hoisted(() => ({
  lang: "en",
  live: {} as LiveState,
  catalogue: null as unknown,
  payments: false,
  signedIn: false,
  readOptions: [] as unknown[],
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (state.lang === "ru" ? { value: "ru" } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/signedInAccount", () => ({
  getSignedInAccount: async () => (state.signedIn ? { email: "learner@example.com", username: null, isEditor: false, unreadMessages: 0 } : null),
}));
vi.mock("@/lib/payments/checkoutServer", () => ({ paymentsOn: () => state.payments }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
// BandTopBar is an async Server Component (0353: it asks getSignedInAccount for the logo's link),
// which renderToStaticMarkup cannot render. A sync stand-in keeps the back link.
vi.mock("../BandTopBar", () => ({
  BandTopBar: ({ back }: { back?: { href: string; label: string } }) => (back ? <a href={back.href}>{back.label}</a> : null),
}));
vi.mock("@/lib/onboarding/liveRead", () => ({
  readQuizLiveState: async (_client: unknown, _result: unknown, options: unknown) => {
    state.readOptions.push(options);
    return { live: state.live, catalogue: state.catalogue };
  },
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
  state.payments = false;
  state.signedIn = false;
  state.readOptions = [];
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

describe("/start result prices (PAY-012, docs/decisions/0358)", () => {
  const EUR20 = { currency: "EUR" as const, amountMinor: 2000 };
  const USD22 = { currency: "USD" as const, amountMinor: 2200 };
  // talk A2, answer 3: p1 starting at What's the word?; liveRead decides which course has an offer.
  const p1Priced = (): LiveState => ({
    "whats-the-word": { ...course("What's the Word?", "round-1"), offer: EUR20 },
    "talking-about-nothing": { ...course("Talking About Nothing", "l1"), offer: USD22 },
    "no-way": course("No way!", "intro"),
  });
  const buyLinks = (html: string) => [...html.matchAll(/<a [^>]*data-testid="start-buy"[^>]*>([^<]*)<\/a>/g)].map((m) => m[0]);

  it("passes paymentsOn() into the read", async () => {
    state.payments = true;
    await render("g=talk&l=1&talk=3");
    state.payments = false;
    await render("g=talk&l=1&talk=3");
    expect(state.readOptions).toEqual([{ payments: true }, { payments: false }]);
  });

  it("signed out: each priced row has the course hero's label and the sign-in with the buy page as next; Start for free stays", async () => {
    state.payments = true;
    state.live = p1Priced();
    const html = await render("g=talk&l=1&talk=3");
    expect(html).toContain("Buy the course · €20");
    expect(html).toContain("Buy the course · $22"); // USD when the course has only USD
    expect(buyLinks(html)).toHaveLength(2);
    expect(hrefs(html)).toContain("/login?next=%2Fcourses%2Fwhats-the-word%2Fbuy");
    expect(hrefs(html)).toContain("/login?next=%2Fcourses%2Ftalking-about-nothing%2Fbuy");
    expect(hrefs(html)).not.toContain("/courses/whats-the-word/buy");
    expect(html).toContain("Start for free");
    expect(hrefs(html)).toContain("/courses/whats-the-word/round-1");
    // The No way! row (no offer) has no price: the old "no price" assertion, row by row.
    const noWayRow = html.match(/<li[^>]*>(?:(?!<\/li>).)*No way!(?:(?!<\/li>).)*<\/li>/)![0];
    expect(noWayRow).not.toMatch(/[$€]|Buy/);
  });

  it("each buy link is described by its own course title, and the ids are unique", async () => {
    state.payments = true;
    state.live = p1Priced();
    const html = await render("g=talk&l=1&talk=3");
    const described = buyLinks(html).map((a) => a.match(/aria-describedby="([^"]+)"/)![1]);
    expect(described).toEqual(["route-p1-whats-the-word", "route-p1-talking-about-nothing"]);
    for (const id of described) expect(html.match(new RegExp(`id="${id}"`, "g"))).toHaveLength(1);
    expect(html).toMatch(/id="route-p1-whats-the-word"[^>]*>What&#x27;s the Word\?</);
  });

  it("signed in: the buy page itself", async () => {
    state.payments = true;
    state.signedIn = true;
    state.live = p1Priced();
    const html = await render("g=talk&l=1&talk=3");
    expect(hrefs(html)).toContain("/courses/whats-the-word/buy");
    expect(hrefs(html)).toContain("/courses/talking-about-nothing/buy");
    expect(hrefs(html).some((h) => h.startsWith("/login"))).toBe(false);
  });

  it("Russian: the course hero's Russian label, the price after the number", async () => {
    state.lang = "ru";
    state.payments = true;
    state.live = p1Priced();
    const html = await render("g=talk&l=1&talk=3");
    expect(html).toContain("Купить курс · 20 €");
    expect(html).toContain("Купить курс · 22 $");
  });

  it("no offer on any row: today's result, no price and no buy link", async () => {
    state.payments = true;
    state.live = { "no-way": course("No way!", "intro") };
    const html = await render("g=talk&l=1&talk=1");
    expect(html).not.toMatch(/[$€]|price|Buy the course/i);
    expect(buyLinks(html)).toHaveLength(0);
    expect(html).not.toContain('id="route-p1-'); // no title ids either: the HTML of before PAY-012
  });

  it("the songs card's rows show a price too", async () => {
    state.payments = true;
    state.live = { "songs-enjoy-the-silence": { ...course("Enjoy the Silence", null, "B1"), offer: EUR20 } };
    const html = await render("g=fun&l=3");
    expect(buyLinks(html)).toHaveLength(1);
    expect(buyLinks(html)[0]).toContain('aria-describedby="route-songs-songs-enjoy-the-silence"');
    // The also-fits line is text, not a row: no price on it.
    expect(html).toMatch(/fits too: Tricky Pairs, Drama Queen, Conspiracy Theory<\/p>/);
  });
});
