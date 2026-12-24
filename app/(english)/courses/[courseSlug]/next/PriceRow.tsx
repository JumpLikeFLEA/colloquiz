import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { formatPrice, type OfferCurrency } from "@/lib/payments/checkout";
import type { BundlePrice } from "@/lib/whatsNext/bundlePrice";
import { PAPER_PILL_HIGHLIGHT_CLASS } from "../../../surfaceClasses";

/**
 * The package price as the spec shows it everywhere (docs/decisions/0354): the price, the
 * struck-through sum of the same courses bought one by one, and the saving. Shared by the
 * What's next band and the practice picker's cards (PROG-029). A Server Component.
 */
export function PriceRow({
  price,
  currency,
  lang,
  instead,
  save,
}: {
  price: BundlePrice;
  currency: OfferCurrency;
  lang: SurfaceLang;
  instead: string;
  save: (amount: string) => string;
}) {
  const fmt = (minor: number) => formatPrice(minor, currency, lang, "short");
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="font-display text-3xl font-extrabold tabular-nums text-foreground">{fmt(price.amountMinor)}</span>
      <span className="text-base text-muted-foreground">
        <span className="sr-only">{instead} </span>
        <s className="tabular-nums">{fmt(price.wasMinor)}</s>
      </span>
      <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{save(fmt(price.saveMinor))}</span>
    </p>
  );
}
