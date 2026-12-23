/**
 * In-app payments on the local stack (PAY-006, docs/decisions/0317): the env that turns them on
 * for `npm run e2e` and `npm run budget:local`, and the fixture offer
 * scripts/seed-local-fixtures.ts writes. The keys are fixed local strings, never the real ones:
 * the app talks to scripts/lavaStub.ts, not to lava.
 */

export const LOCAL_LAVA = {
  apiKey: "local-stub-api-key",
  webhookSecret: "local-stub-webhook-secret",
  /** Beside the budget guard's 4173 and the e2e server's 4174. */
  stubPort: 4175,
  /** The seeded course on sale, and its lava offer id in both currencies. */
  courseSlug: "play-006-smoke",
  offerId: "local-offer-play006",
  offers: { EUR: 1900, USD: 2100 },
  /** A failed order of the buyer's at a fixed id, so the return page has a budget row. */
  budgetOrderId: "a0060000-0000-4000-8000-0000000000f6",
  /** The cron routes' Bearer secret on the local server (PAY-007's reconcile spec, 0319). */
  cronSecret: "local-cron-secret",
  /**
   * The seeded bundle (PAY-011, 0355): the paid course and future-imperfect, one lava offer id
   * per owned count (`<prefix><count>`), as an admin would enter for each lava product.
   */
  bundle: {
    slug: "local-package",
    titleEn: "Local test package",
    titleRu: "Тестовый пакет",
    offerIdPrefix: "local-offer-bundle-",
    offers: { 0: { EUR: 3000, USD: 3300 }, 1: { EUR: 1500, USD: 1700 } },
    /** A failed bundle order of the buyer's at a fixed id, for the bundle return page's budget row. */
    budgetOrderId: "a0110000-0000-4000-8000-0000000000f6",
  },
} as const;

export const LOCAL_LAVA_STUB_ORIGIN = `http://127.0.0.1:${LOCAL_LAVA.stubPort}`;

/** The stub's offer table, keyed as scripts/lavaStub.ts reads it. */
export const LOCAL_STUB_OFFERS = {
  [`${LOCAL_LAVA.offerId}:EUR`]: { amountMinor: LOCAL_LAVA.offers.EUR, currency: "EUR" as const },
  [`${LOCAL_LAVA.offerId}:USD`]: { amountMinor: LOCAL_LAVA.offers.USD, currency: "USD" as const },
  ...Object.fromEntries(
    Object.entries(LOCAL_LAVA.bundle.offers).flatMap(([owned, prices]) =>
      (["EUR", "USD"] as const).map((currency) => [
        `${LOCAL_LAVA.bundle.offerIdPrefix}${owned}:${currency}`,
        { amountMinor: prices[currency], currency },
      ]),
    ),
  ),
};

/**
 * PAYMENTS_MODE on, the stub's keys and origin, in process.env, which `next start` inherits and
 * which wins over `.env.local` (scripts/localServer.ts, OPS-042). These are runtime env, read
 * per request by the route handlers and pages, so the build stamp does not change.
 */
export function applyLocalPaymentsEnv(): void {
  process.env.PAYMENTS_MODE = "on";
  process.env.LAVA_API_KEY = LOCAL_LAVA.apiKey;
  process.env.LAVA_WEBHOOK_SECRET = LOCAL_LAVA.webhookSecret;
  process.env.LAVA_API_ORIGIN = LOCAL_LAVA_STUB_ORIGIN;
  // A fixed local string over whatever .env.local holds, so the reconcile spec can call the cron.
  process.env.CRON_SECRET = LOCAL_LAVA.cronSecret;
}
