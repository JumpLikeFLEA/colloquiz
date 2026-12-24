/**
 * The Quiz hub's card foot (docs/ui-decisions.md, "Quiz hub: the Start buttons on one line"): on
 * `/my/quiz`, an enabled card's meta line and Start button are pinned to the card's bottom, so the
 * cards in a row share one Start edge; a dashed card (below its minimum) keeps its reason under the
 * description. Signs in through the real login form as the local-stack quiz fixtures
 * (scripts/seed-local-fixtures.ts): voc010-quiz has every mode open, voc002-learner has Study only.
 *
 * Every figure is a `getBoundingClientRect()` read with the pointer parked off the cards, because
 * the Start button lifts 2px on hover (OFFSET_CTA_CLASS `hover:-translate-y-0.5`).
 */

import { expect, test, type Page } from "@playwright/test";
import { PHONE_WIDTH } from "../playwright.config";
import { signInThroughForm } from "../scripts/fixtureSignIn";
import { SEED_HINT } from "../scripts/localServer";

const LEARNER = "voc010-quiz@example.com";
const UNDER_MIN = "voc002-learner@example.com";
const MODES = ["study", "test", "match", "doors"] as const;

test.use({ storageState: { cookies: [], origins: [] } });

type Box = { top: number; bottom: number };
type Card = {
  mode: string;
  enabled: boolean;
  card: Box;
  title: Box;
  body: Box;
  meta: Box;
  start: Box | null;
  startText: string | null;
};

/** Sizes the page, parks the pointer at the top-left corner, and reads every card's boxes. */
async function cardsAt(page: Page, width: number): Promise<Card[]> {
  await page.setViewportSize({ width, height: 900 });
  await page.mouse.move(1, 1);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const cards = await page.evaluate(() => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    };
    return [...document.querySelectorAll<HTMLElement>('[data-quiz="modes"] > li[data-mode]')].map((li) => {
      const ps = li.querySelectorAll(":scope > p");
      const a = li.querySelector(":scope > a");
      return {
        mode: li.dataset.mode ?? "",
        enabled: li.dataset.enabled === "true",
        card: box(li)!,
        title: box(li.querySelector("h2"))!,
        body: box(ps[0])!,
        meta: box(ps[1])!,
        start: box(a),
        startText: a?.textContent?.trim() ?? null,
      };
    });
  });
  expect(cards.map((c) => c.mode), "the four mode cards, in order").toEqual([...MODES]);
  const fmt = (n: number) => n.toFixed(1);
  for (const c of cards) {
    console.log(
      `[${test.info().project.name}] ${width}px ${c.mode}${c.enabled ? "" : " (dashed)"}: card ${fmt(c.card.top)}-${fmt(c.card.bottom)}, ` +
        `title top ${fmt(c.title.top)}, body ${fmt(c.body.top)}-${fmt(c.body.bottom)}, meta ${fmt(c.meta.top)}-${fmt(c.meta.bottom)}` +
        (c.start ? `, start ${fmt(c.start.top)}-${fmt(c.start.bottom)} (foot ${fmt(c.card.bottom - c.start.bottom)})` : ""),
    );
  }
  return cards;
}

/** Every value within 1px of the first. */
function sameWithin1px(values: number[], label: string) {
  expect(values.length, `${label}: something to compare`).toBeGreaterThan(1);
  for (const v of values) expect(Math.abs(v - values[0]), `${label}: ${values.map((x) => x.toFixed(1)).join(" / ")}`).toBeLessThanOrEqual(1);
}

/** Line 4: Start sits 12px below the meta line (the list's gap-2 plus the button's mt-1). */
function metaToStartIs12(cards: Card[], label: string) {
  const enabled = cards.filter((c) => c.enabled);
  expect(enabled.length, `${label}: enabled cards`).toBeGreaterThan(0);
  for (const c of enabled) expect(Math.abs(c.start!.top - c.meta.bottom - 12), `${label} ${c.mode}: meta to Start ${(c.start!.top - c.meta.bottom).toFixed(1)}px`).toBeLessThanOrEqual(1);
}

const starts = (cards: Card[]) => cards.map((c) => {
  expect(c.start, `${c.mode} has a Start link`).not.toBeNull();
  return c.start!;
});

test.describe("every mode open", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await signInThroughForm(page, baseURL ?? "", LEARNER, `is missing on ${baseURL}: ${SEED_HINT}`);
  });

  test("four in a row share one Start edge, one foot, one title line and one description line", async ({ page }) => {
    await page.goto("/my/quiz", { waitUntil: "networkidle" });
    for (const width of [1280, 1150]) {
      const cards = await cardsAt(page, width);
      expect(cards.every((c) => c.enabled), `${width}px: every card is enabled`).toBe(true);
      expect(cards.map((c) => c.startText)).toEqual(["Start", "Start", "Start", "Start"]);
      sameWithin1px(starts(cards).map((s) => s.bottom), `${width}px Start bottoms`);
      if (width !== 1280) continue;
      const feet = cards.map((c) => c.card.bottom - c.start!.bottom);
      sameWithin1px(feet, "1280px Start to card bottom");
      for (const f of feet) expect(f, `1280px foot ${f.toFixed(1)}px`).toBeLessThanOrEqual(20);
      sameWithin1px(cards.map((c) => c.title.top), "1280px title tops");
      sameWithin1px(cards.map((c) => c.body.top), "1280px description tops");
      metaToStartIs12(cards, "1280px");
    }
  });

  test("two per row line up within each row", async ({ page }) => {
    await page.goto("/my/quiz", { waitUntil: "networkidle" });
    const cards = await cardsAt(page, 700);
    const [study, testCard, match, doors] = starts(cards);
    // Two rows: the second row starts below the first.
    expect(match.top).toBeGreaterThan(study.bottom);
    sameWithin1px([study.bottom, testCard.bottom], "700px Study and Test Start bottoms");
    sameWithin1px([match.bottom, doors.bottom], "700px Match and Dino Doors Start bottoms");
  });

  test("on a phone each card is as tall as its content", async ({ page }) => {
    await page.goto("/my/quiz", { waitUntil: "networkidle" });
    const cards = await cardsAt(page, PHONE_WIDTH);
    metaToStartIs12(cards, `${PHONE_WIDTH}px`);
    // One column: each card starts below the one before.
    for (let i = 1; i < cards.length; i++) expect(cards[i].card.top).toBeGreaterThan(cards[i - 1].card.bottom);
    // No spare height anywhere in a card: the foot below Start is the same as on the widest row.
    sameWithin1px(cards.map((c) => c.card.bottom - c.start!.bottom), `${PHONE_WIDTH}px Start to card bottom`);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
    console.log(`[${test.info().project.name}] /my/quiz at ${PHONE_WIDTH}px: scrollWidth/innerWidth ${m.sw}/${m.iw}`);
    expect(m.sw).toBeLessThanOrEqual(PHONE_WIDTH);
  });

  test("the Russian strings keep the row aligned", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "colloquiz_landing_lang", value: "ru", url: baseURL! }]);
    await page.goto("/my/quiz", { waitUntil: "networkidle" });
    const cards = await cardsAt(page, 1280);
    expect(cards.map((c) => c.startText)).toEqual(["Начать", "Начать", "Начать", "Начать"]);
    sameWithin1px(starts(cards).map((s) => s.bottom), "1280px RU Start bottoms");
  });
});

test("a dashed card keeps its reason under the description; Study's Start sits at the foot", async ({ page, baseURL }) => {
  await signInThroughForm(page, baseURL ?? "", UNDER_MIN, `is missing on ${baseURL}: ${SEED_HINT}`);
  await page.goto("/my/quiz", { waitUntil: "networkidle" });
  const cards = await cardsAt(page, 1280);
  const [study, ...rest] = cards;
  expect(study.enabled, "Study is open").toBe(true);
  expect(rest.every((c) => !c.enabled), "Test, Match and Dino Doors are dashed").toBe(true);
  for (const c of rest) {
    expect(c.start, `${c.mode} has no Start`).toBeNull();
    const gap = c.meta.top - c.body.bottom;
    expect(Math.abs(gap - 8), `${c.mode}: reason ${gap.toFixed(1)}px below the description`).toBeLessThanOrEqual(1);
  }
  const foot = study.card.bottom - study.start!.bottom;
  expect(foot, `Study's foot ${foot.toFixed(1)}px`).toBeLessThanOrEqual(20);
  await expect(page.locator('[data-mode="test"]')).toContainText(/Needs \d+ words: save \d+ more/);
});
