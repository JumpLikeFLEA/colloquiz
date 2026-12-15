"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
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
import { priceInputValue, type PricedCourse } from "@/lib/payments/sales";
import { postJson } from "@/app/(studio)/studio/courses/[id]/postJson";
import { INPUT, LABEL, PILL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../studioClasses";

// One course's prices on the Sales page (PAY-007, docs/decisions/0319): lava's offer id and a
// price per currency, saved through /api/studio/course-offers, which validates and decides
// everything; this relays its message. Composed from the free-access page's card frame, inputs and
// dialog; no new colours. The card is a native <details>, closed by default (TopicsManager's
// "Retired" look): the summary carries the title and pills, the form opens under it. React
// leaves `open` alone, so a card stays open through the router.refresh() after a save.

const ENDPOINT = "/api/studio/course-offers";
const SYMBOL: Record<OfferCurrency, string> = { EUR: "€", USD: "$" };

export function PriceEditor({ course }: { course: PricedCourse }) {
  const router = useRouter();
  const offerOf = (c: OfferCurrency) => course.offers.find((o) => o.currency === c) ?? null;
  const initial = {
    lavaOfferId: course.offers[0]?.lavaOfferId ?? "",
    EUR: offerOf("EUR") ? priceInputValue(offerOf("EUR")!.amountMinor) : "",
    USD: offerOf("USD") ? priceInputValue(offerOf("USD")!.amountMinor) : "",
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const onSale = course.offers.length > 0;
  const dirty = form.lavaOfferId !== initial.lavaOfferId || form.EUR !== initial.EUR || form.USD !== initial.USD;
  const idBase = `offer-${course.id}`;

  async function send(body: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      const r = (await postJson(ENDPOINT, { courseId: course.id, ...body })) as { changed?: number };
      toast.success(r.changed === 0 ? "Nothing changed." : done);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the price.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl border border-border bg-card" data-studio="sales-course" data-on-sale={onSale ? "yes" : "no"}>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">{course.title}</h3>
          <span className={`${PILL} ${onSale ? "bg-brand-subtle text-brand-text" : "bg-muted text-muted-foreground"}`}>
            {onSale ? "On sale" : "Not on sale"}
          </span>
          {!course.published && <span className={`${PILL} bg-muted text-muted-foreground`}>Draft</span>}
        </summary>
        <form
          className="grid grid-cols-2 gap-3 px-4 pb-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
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
      </details>

      <AlertDialog open={confirmStop} onOpenChange={setConfirmStop}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Stop selling {course.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              The buy button goes from the course page. Everyone who bought it keeps access, and a payment already
              in progress still opens it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep selling</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmStop(false);
                void send({ stop: true }, "The course is off sale.");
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
