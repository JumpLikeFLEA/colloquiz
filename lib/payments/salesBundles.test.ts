import { describe, expect, it } from "vitest";
import { BUNDLE_ERROR_MESSAGES, ownedCountRows, parseBundleOffersRequest, parseBundleRequest, toAdminBundles } from "./salesBundles";
import { parseOfferRequest } from "./sales";

const row = {
  id: "b1",
  slug: "p1",
  title_en: "Start Talking",
  title_ru: "Начать говорить",
  active: true,
  courses: [
    { course_id: "c1", title: "No Way!", slug: "no-way", status: "published", position: 0 },
    { course_id: "c2", title: "Fine", slug: "fine", status: "draft", position: 1 },
  ],
  offers: [
    { owned_count: 0, currency: "EUR", amount_minor: 6000, lava_offer_id: "lo0" },
    { owned_count: 1, currency: "EUR", amount_minor: 4000, lava_offer_id: "lo1" },
    { owned_count: 1, currency: "RUB", amount_minor: 1, lava_offer_id: "x" },
  ],
};

describe("toAdminBundles", () => {
  it("reads admin_bundles_list's array, keeping the courses' order and dropping a bad offer", () => {
    expect(toAdminBundles([row])).toEqual([
      {
        id: "b1",
        slug: "p1",
        titleEn: "Start Talking",
        titleRu: "Начать говорить",
        active: true,
        courses: [
          { id: "c1", title: "No Way!", slug: "no-way", published: true },
          { id: "c2", title: "Fine", slug: "fine", published: false },
        ],
        offers: [
          { ownedCount: 0, currency: "EUR", amountMinor: 6000, lavaOfferId: "lo0" },
          { ownedCount: 1, currency: "EUR", amountMinor: 4000, lavaOfferId: "lo1" },
        ],
      },
    ]);
  });

  it("answers an empty list for anything but an array (the launch state is [])", () => {
    expect(toAdminBundles([])).toEqual([]);
    expect(toAdminBundles(null)).toEqual([]);
    expect(toAdminBundles([{ slug: "p1" }])).toEqual([]);
  });
});

describe("ownedCountRows", () => {
  it("has one row per owned count from 0 to courses − 1, with that count's offers", () => {
    const [b] = toAdminBundles([row]);
    expect(ownedCountRows(b).map((r) => [r.ownedCount, r.offers.map((o) => o.lavaOfferId)])).toEqual([
      [0, ["lo0"]],
      [1, ["lo1"]],
    ]);
    expect(ownedCountRows({ courses: [], offers: [] })).toEqual([]);
  });
});

describe("parseBundleRequest", () => {
  const good = { slug: " p1 ", titleEn: " Start Talking ", titleRu: "Начать говорить", courseIds: ["c1", "c2"], active: true };

  it("accepts a package key, both titles and ordered courses", () => {
    expect(parseBundleRequest(good)).toEqual({
      ok: true,
      request: { slug: "p1", titleEn: "Start Talking", titleRu: "Начать говорить", courseIds: ["c1", "c2"], active: true },
    });
    expect(parseBundleRequest({ ...good, active: "yes" })).toMatchObject({ ok: true, request: { active: false } });
  });

  it("refuses what admin_save_bundle would", () => {
    expect(parseBundleRequest({ ...good, slug: "P 1" })).toEqual({ ok: false, error: "invalid_slug" });
    expect(parseBundleRequest({ ...good, slug: "x".repeat(65) })).toEqual({ ok: false, error: "invalid_slug" });
    expect(parseBundleRequest({ ...good, titleRu: " " })).toEqual({ ok: false, error: "invalid_title" });
    expect(parseBundleRequest({ ...good, courseIds: [] })).toEqual({ ok: false, error: "no_courses" });
    expect(parseBundleRequest({ ...good, courseIds: ["c1", 2] })).toEqual({ ok: false, error: "no_courses" });
    expect(parseBundleRequest({ ...good, courseIds: ["c1", "c1"] })).toEqual({ ok: false, error: "duplicate_course" });
    expect(parseBundleRequest(null)).toEqual({ ok: false, error: "invalid_request" });
  });
});

describe("parseBundleOffersRequest", () => {
  it("reads one owned count's offer, or its stop", () => {
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: 1, lavaOfferId: "lo1", EUR: "40", USD: "" })).toEqual({
      ok: true,
      bundleId: "b1",
      ownedCount: 1,
      request: { lavaOfferId: "lo1", prices: { EUR: 4000, USD: null } },
    });
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: 0, stop: true })).toEqual({
      ok: true,
      bundleId: "b1",
      ownedCount: 0,
      request: null,
    });
  });

  it("refuses a bad owned count, offer id or price", () => {
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: -1, stop: true })).toEqual({ ok: false, error: "invalid_owned_count" });
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: 1.5, stop: true })).toEqual({ ok: false, error: "invalid_owned_count" });
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: 0, lavaOfferId: "a b", EUR: "1" })).toEqual({ ok: false, error: "invalid_offer_id" });
    expect(parseBundleOffersRequest({ bundleId: "b1", ownedCount: 0, lavaOfferId: "a", EUR: "", USD: "" })).toEqual({ ok: false, error: "no_price" });
    expect(parseBundleOffersRequest({ ownedCount: 0, stop: true })).toEqual({ ok: false, error: "invalid_request" });
  });

  it("has a message for every error, and the course editor's parse still behaves as before", () => {
    expect(BUNDLE_ERROR_MESSAGES.no_price).toMatch(/stop selling at this count/);
    expect(parseOfferRequest({ courseId: "c1", lavaOfferId: "lo", EUR: "19.50" })).toEqual({
      ok: true,
      courseId: "c1",
      request: { lavaOfferId: "lo", prices: { EUR: 1950, USD: null } },
    });
    expect(parseOfferRequest({ courseId: "c1", lavaOfferId: "lo" })).toEqual({ ok: false, error: "no_price" });
  });
});
