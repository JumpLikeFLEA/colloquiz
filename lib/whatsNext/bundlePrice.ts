/**
 * The package band's figures (docs/decisions/0355): the top-up for the
 * learner's owned count, the struck-through sum of the courses they do not own
 * yet, and the saving. Pure, in minor units of one currency.
 *
 * Null hides the band: nothing left to buy, no offer for this owned count, a
 * course without a price (the sum would be wrong), or no saving.
 */
export interface BundleOfferAmount {
  /** How many of the bundle's courses the buyer already owns (0355 Decision 1). */
  readonly ownedCount: number;
  readonly amountMinor: number;
}

export interface BundlePrice {
  readonly amountMinor: number;
  /** The current single-course prices of the courses not owned, summed. */
  readonly wasMinor: number;
  readonly saveMinor: number;
  /** The courses the purchase would open ("Three more courses"). */
  readonly courses: number;
}

export function bundlePrice(
  offers: readonly BundleOfferAmount[],
  ownedCount: number,
  notOwnedCoursePrices: readonly (number | null)[],
): BundlePrice | null {
  if (notOwnedCoursePrices.length === 0) return null;
  const offer = offers.find((o) => o.ownedCount === ownedCount);
  if (!offer) return null;
  if (notOwnedCoursePrices.some((p) => p === null)) return null;
  const wasMinor = (notOwnedCoursePrices as number[]).reduce((sum, p) => sum + p, 0);
  const saveMinor = wasMinor - offer.amountMinor;
  if (saveMinor <= 0) return null;
  return { amountMinor: offer.amountMinor, wasMinor, saveMinor, courses: notOwnedCoursePrices.length };
}
