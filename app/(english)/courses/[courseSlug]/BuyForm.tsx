import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { formatPrice, type Offer, type OfferCurrency } from "@/lib/payments/checkout";
import { OFFSET_CTA_CLASS, PAPER_PANEL_CLASS } from "../../surfaceClasses";
import { checkoutCopy } from "./checkoutCopy";

/** One segment of the currency switch: a native radio drawn as a 44px tab (VIS-008, 0327). */
const SEGMENT_CLASS =
  "relative flex h-11 min-w-14 cursor-pointer items-center justify-center bg-card px-3 font-display text-base font-extrabold text-foreground transition-colors hover:bg-muted has-[:checked]:bg-brand has-[:checked]:text-white has-[:focus-visible]:z-10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card";

const CHIP_CLASS = "rounded-md border border-border px-2 py-0.5 text-xs font-semibold text-muted-foreground";

/**
 * The payment panel of the checkout page (PAY-006, 0317; VIS-008, 0327), shared by the course
 * buy page and the bundle buy page (PAY-011): a plain POST to /api/payments/lava/checkout with
 * no client JS. `product` is the hidden field naming what is sold (`course` or `bundle`, the
 * route reads exactly one). Moved here from the course buy page unchanged.
 */
export function BuyForm({
  lang,
  product,
  offers,
  checked,
  email,
  errorMessage,
  inAppBrowser,
}: {
  lang: SurfaceLang;
  product: { field: "course" | "bundle"; slug: string };
  offers: Offer[];
  checked: OfferCurrency | null;
  email: string | null;
  errorMessage: string | null;
  inAppBrowser: boolean;
}) {
  const m = checkoutCopy[lang].buy;
  const price = (o: Offer) => formatPrice(o.amountMinor, o.currency, lang, "short");
  // The server's pick, shown where :has() is missing (data-initial); app/globals.css's
  // .checkout-form rules show the checked offer's span everywhere else.
  const perOffer = (render: (o: Offer) => string) =>
    offers.map((o) => (
      <span key={o.currency} data-offer={o.currency} data-initial={o.currency === checked ? "" : undefined}>
        {render(o)}
      </span>
    ));
  return (
    <form
      action="/api/payments/lava/checkout"
      method="post"
      className={`checkout-form ${PAPER_PANEL_CLASS} flex w-full flex-col gap-5 px-5 py-6 sm:px-7 sm:py-7 lg:w-[28rem] lg:flex-none`}
    >
      <input type="hidden" name={product.field} value={product.slug} />
      {errorMessage && (
        <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-sm font-medium text-destructive-text">
          {errorMessage}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="marker self-start font-display text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
            {perOffer(price)}
          </span>
          <span className="text-sm text-muted-foreground">{m.priceNote}</span>
        </div>
        {offers.length > 1 ? (
          <fieldset className="flex flex-none">
            <legend className="sr-only">{m.currencyLegend}</legend>
            <div className="flex overflow-hidden rounded-xl border-2 border-ink">
              {offers.map((offer, i) => (
                <label key={offer.currency} className={`${SEGMENT_CLASS} ${i > 0 ? "border-l-2 border-ink" : ""}`}>
                  <input
                    type="radio"
                    name="currency"
                    value={offer.currency}
                    defaultChecked={offer.currency === checked}
                    required
                    aria-label={price(offer)}
                    className="absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
                  />
                  <span aria-hidden="true" className="pointer-events-none">
                    {offer.currency === "EUR" ? "€" : "$"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <input type="hidden" name="currency" value={offers[0].currency} />
        )}
      </div>

      <div className="border-t-2 border-dashed border-border" />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="checkout-email" className="text-sm font-semibold text-foreground">
          {m.emailLabel}
        </label>
        <input
          id="checkout-email"
          type="email"
          name="email"
          required
          maxLength={320}
          autoComplete="email"
          defaultValue={email ?? ""}
          className="paper-input w-full rounded-xl px-4 py-3 text-base placeholder:text-muted-foreground"
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-foreground">
        <input
          type="checkbox"
          name="consent"
          value="yes"
          required
          className="mt-0.5 size-5 flex-none cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        />
        <span>{m.consent}</span>
      </label>

      <div className="flex flex-col gap-2">
        {/* Never `disabled` (0327): it only looks inactive until the box is ticked; the browser's
            required check and the route's no_consent stay the guard. */}
        <button type="submit" className={`checkout-submit ${OFFSET_CTA_CLASS} w-full justify-center`}>
          {perOffer((o) => `${m.payPrefix}${price(o)}`)}
        </button>
        <p className="checkout-tick-hint text-center text-sm text-muted-foreground">{m.tickHint}</p>
      </div>

      <div className="flex flex-col items-center gap-2.5 text-center">
        <div className="flex flex-wrap justify-center gap-1.5">
          {m.methodChips.map((chip) => (
            <span key={chip} className={CHIP_CLASS}>
              {chip}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="mr-1 inline-block size-3.5 -translate-y-px align-middle">
            <rect x="3" y="7" width="10" height="7" rx="2" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
          {m.trust}
        </p>
        {inAppBrowser && <p className="text-xs text-brand-text">{m.inAppNotice}</p>}
      </div>
    </form>
  );
}
