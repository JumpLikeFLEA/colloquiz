import { ChevronDown } from "lucide-react";
import { formatPrice } from "@/lib/payments/checkout";
import { heldLabel, statusLabel, statusTone, type SalesOrder, type StatusTone } from "@/lib/payments/sales";
import { LocalTime } from "@/app/(studio)/studio/courses/[id]/LocalTime";
import { PILL } from "../studioClasses";

// One order on the Sales page's Orders tab (docs/decisions/0325): a row in one divided card, a
// native <details> closed by default (the price cards' look). The summary is the course, the
// status pill, the amount, the buyer and the day; the detail adds the receipt email, the exact
// times, lava's invoice id and a held reversal. Pill colours are 0319's.

const TONE_PILL: Record<StatusTone, string> = {
  paid: "bg-brand-subtle text-brand-text",
  open: "bg-warning-subtle text-warning",
  reversed: "bg-destructive-subtle text-destructive-text",
  closed: "bg-muted text-muted-foreground",
};

const MUTED_PILL = `${PILL} bg-muted text-muted-foreground`;

export function OrderRow({ order }: { order: SalesOrder }) {
  const money = (minor: number) => formatPrice(minor, order.currency, "en");
  return (
    <li data-studio="sales-order" data-order-status={order.status} data-held={order.held ? "yes" : "no"}>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-start gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <ChevronDown
            className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
          <div className="min-w-0 flex-1 space-y-0.5 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-1">
              <span className="min-w-0 break-words text-sm font-semibold text-foreground">{order.courseTitle}</span>
              <span className={`${PILL} ${TONE_PILL[statusTone(order.status)]}`}>{statusLabel(order.status)}</span>
              {order.held && <span className={MUTED_PILL}>Refund held</span>}
            </div>
            <p className="min-w-0 break-words text-sm text-muted-foreground sm:max-w-[55%] sm:text-right">
              <span className="text-foreground">{money(order.amountMinor)}</span>
              {order.reversedMinor > 0 && order.status === "partially_refunded" && (
                <> · {money(order.reversedMinor)} refunded</>
              )}
              {" · "}
              <span className="break-all">{order.buyer}</span>
              {" · "}
              <LocalTime iso={order.createdAt} dateOnly />
            </p>
          </div>
        </summary>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 px-4 pb-3 pl-10 text-sm">
          <dt className="text-muted-foreground">Receipt email</dt>
          <dd className="break-all text-foreground">{order.receiptEmail ?? "None"}</dd>
          <dt className="text-muted-foreground">Started</dt>
          <dd className="text-foreground">
            <LocalTime iso={order.createdAt} />
          </dd>
          {order.paidAt && (
            <>
              <dt className="text-muted-foreground">Paid</dt>
              <dd className="text-foreground">
                <LocalTime iso={order.paidAt} />
              </dd>
            </>
          )}
          {order.reversedAt && (
            <>
              <dt className="text-muted-foreground">Reversed</dt>
              <dd className="text-foreground">
                <LocalTime iso={order.reversedAt} />
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">lava invoice</dt>
          <dd className="select-all break-all font-mono text-xs leading-5 text-foreground">{order.lavaInvoiceId ?? "None yet"}</dd>
          {order.held && (
            <>
              <dt className="text-muted-foreground">Held</dt>
              <dd className="text-foreground">
                {heldLabel(order.held.kind)}
                {order.held.amountMinor !== null && <> · {money(order.held.amountMinor)}</>}
                {order.held.at && (
                  <>
                    {" "}
                    · <LocalTime iso={order.held.at} />
                  </>
                )}
                <span className="block text-xs text-muted-foreground">Applied once lava confirms the payment.</span>
              </dd>
            </>
          )}
        </dl>
      </details>
    </li>
  );
}
