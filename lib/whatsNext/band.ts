/**
 * The package band on the "What's next?" page (docs/decisions/0354, 0355
 * Decision 1): which currency it shows, and the figures in it. Pure.
 *
 * The quote is `bundle_quote` (145), already priced for the learner's owned
 * count: `left` is the courses the bundle would open, `offers` the top-up in
 * each currency. The struck-through sum is the current single-course offers of
 * exactly those courses, in the same currency.
 */
import type { Offer, OfferCurrency } from "../payments/checkout";
import { initialCurrency } from "../payments/preferredCurrency";
import { bundlePrice, type BundlePrice } from "./bundlePrice";

export interface BandQuote {
  readonly ownedCount: number;
  /** Course ids the purchase would open, in the bundle's order. */
  readonly left: readonly string[];
  readonly offers: readonly Offer[];
}

export interface Band {
  readonly currency: OfferCurrency;
  readonly price: BundlePrice;
  /** `left`, as given: the courses the band names. */
  readonly courseIds: readonly string[];
}

/**
 * Null hides the band: no offer for the owned count, a course left without an
 * offer in the chosen currency, or no saving (bundlePrice's rules).
 */
export function packageBand(
  quote: BandQuote,
  courseOffers: ReadonlyMap<string, readonly Offer[]>,
  preferred: OfferCurrency | null,
): Band | null {
  const currency = initialCurrency(
    quote.offers.map((o) => o.currency),
    preferred,
  );
  if (!currency) return null;
  const top = quote.offers.find((o) => o.currency === currency);
  if (!top) return null;
  const prices = quote.left.map((id) => courseOffers.get(id)?.find((o) => o.currency === currency)?.amountMinor ?? null);
  const price = bundlePrice([{ ownedCount: quote.ownedCount, amountMinor: top.amountMinor }], quote.ownedCount, prices);
  return price ? { currency, price, courseIds: quote.left } : null;
}
