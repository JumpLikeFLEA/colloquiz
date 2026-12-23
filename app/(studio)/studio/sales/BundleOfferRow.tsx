"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/app/components/ui/alert-dialog";
import { OFFER_CURRENCIES, type OfferCurrency } from "@/lib/payments/checkout";
import { priceInputValue } from "@/lib/payments/sales";
import type { BundleOffer } from "@/lib/payments/salesBundles";
import { postJson } from "@/app/(studio)/studio/courses/[id]/postJson";
import { INPUT, LABEL, PILL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../studioClasses";

// One price row of a package (PAY-011, docs/decisions/0355 Decision 1): the price a buyer pays
// who already owns `ownedCount` of its courses, one lava product per row. PriceEditor's form and
// stop dialog, posting to /api/studio/bundle-offers, which validates and decides; this relays
// its message. No new colours.

const ENDPOINT = "/api/studio/bundle-offers";
const SYMBOL: Record<OfferCurrency, string> = { EUR: "€", USD: "$" };

export function BundleOfferRow({
  bundleId,
  bundleTitle,
  ownedCount,
  courseCount,
  offers,
}: {
  bundleId: string;
  bundleTitle: string;
  ownedCount: number;
  courseCount: number;
  offers: BundleOffer[];
}) {
  const router = useRouter();
  const offerOf = (c: OfferCurrency) => offers.find((o) => o.currency === c) ?? null;
  const initial = {
    lavaOfferId: offers[0]?.lavaOfferId ?? "",
    EUR: offerOf("EUR") ? priceInputValue(offerOf("EUR")!.amountMinor) : "",
    USD: offerOf("USD") ? priceInputValue(offerOf("USD")!.amountMinor) : "",
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const onSale = offers.length > 0;
  const dirty = form.lavaOfferId !== initial.lavaOfferId || form.EUR !== initial.EUR || form.USD !== initial.USD;
  const idBase = `bundle-offer-${bundleId}-${ownedCount}`;
  const heading =
    ownedCount === 0 ? `Owns none: full price for ${courseCount}` : `Owns ${ownedCount} of ${courseCount}: price for ${courseCount - ownedCount}`;

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      const r = (await postJson(ENDPOINT, { bundleId, ownedCount, ...body })) as { changed?: number };
      toast.success(r.changed === 0 ? "Nothing changed." : done);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the price.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="space-y-2 rounded-xl border border-border px-3 py-3" data-studio="sales-bundle-offer" data-on-sale={onSale ? "yes" : "no"}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="min-w-0 text-sm font-medium text-foreground">{heading}</h4>
        <span className={`${PILL} ${onSale ? "bg-brand-subtle text-brand-text" : "bg-muted text-muted-foreground"}`}>
          {onSale ? "On sale" : "Not on sale"}
        </span>
      </div>
      <form
        className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
        onSubmit={(e) => {
          e.preventDefault();
          void send({ lavaOfferId: form.lavaOfferId, EUR: form.EUR, USD: form.USD }, "Prices saved.");
        }}
      >
        <label className="col-span-2 space-y-1 sm:col-span-1" htmlFor={`${idBase}-id`}>
          <span className={LABEL}>lava offer id</span>
          <input
            id={`${idBase}-id`}
            className={INPUT}
            value={form.lavaOfferId}
            onChange={(e) => setForm({ ...form, lavaOfferId: e.target.value })}
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
          />
        </label>
        {OFFER_CURRENCIES.map((c) => (
          <label key={c} className="space-y-1" htmlFor={`${idBase}-${c}`}>
            <span className={LABEL}>
              {c} ({SYMBOL[c]})
            </span>
            <input
              id={`${idBase}-${c}`}
              className={INPUT}
              value={form[c]}
              onChange={(e) => setForm({ ...form, [c]: e.target.value })}
              inputMode="decimal"
              placeholder="Not sold"
              autoComplete="off"
            />
          </label>
        ))}
        <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-3">
          <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !dirty}>
            Save prices
          </button>
          {onSale && (
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setConfirmStop(true)}>
              Stop selling
            </button>
          )}
        </div>
      </form>

      <AlertDialog open={confirmStop} onOpenChange={setConfirmStop}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Stop selling {bundleTitle} at this price?</AlertDialogTitle>
            <AlertDialogDescription>
              A buyer who owns {ownedCount} of its courses can no longer buy the rest as a package. Everyone who bought it
              keeps access, and a payment already in progress still opens the courses.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep selling</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmStop(false);
                void send({ stop: true }, "This price is off sale.");
              }}
            >
              Stop selling
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
