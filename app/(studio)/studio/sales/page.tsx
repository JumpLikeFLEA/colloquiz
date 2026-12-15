import { notFound } from "next/navigation";
import { getCourseAccess } from "@/lib/courseAccess";
import { formatPrice } from "@/lib/payments/checkout";
import { salesTotals, statusLabel, statusTone, SALES_PAGE_SIZE, type SalesOrder, type StatusTone } from "@/lib/payments/sales";
import { getPricedCourses, getSalesOrders, serviceClientForAdmin } from "@/lib/payments/salesServer";
import { LocalTime } from "@/app/(studio)/studio/courses/[id]/LocalTime";
import { CARD, PILL } from "../studioClasses";
import { PriceEditor } from "./PriceEditor";

// /studio/sales — in-app sales through lava (PAY-007, docs/decisions/0319). Admin only: anyone
// else gets Studio's own 404, as on /studio/access. The page gate is getCourseAccess(); the data
// is read with the service role only through serviceClientForAdmin(), which checks the same
// role again (salesServer.ts says why there is no SQL admin function behind it yet). Composed
// from the free-access page's cards and pills; no new colours.

export const metadata = { title: "Sales" };

const TONE_PILL: Record<StatusTone, string> = {
  paid: "bg-brand-subtle text-brand-text",
  open: "bg-warning-subtle text-warning",
  reversed: "bg-destructive-subtle text-destructive-text",
  closed: "bg-muted text-muted-foreground",
};

export default async function SalesPage() {
  const access = await getCourseAccess();
  if (!access.isAdmin) notFound();
  const admin = await serviceClientForAdmin();
  if (!admin) notFound();

  const [orders, courses] = await Promise.all([getSalesOrders(admin), getPricedCourses(admin)]);
  const totals = salesTotals(orders);

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Sales</h1>
        <p className="text-sm text-muted-foreground">
          Courses bought in the app through lava. A course opens only after lava confirms the payment; a full refund or a
          chargeback closes it again. Manual sales through lava&apos;s product page are not listed here.
        </p>
      </div>

      <section className="space-y-3" data-studio="sales-prices">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">Prices</h2>
          <p className="text-sm text-muted-foreground">
            Paste the offer id from lava&apos;s cabinet and the price lava charges in each currency. A changed price
            applies to new checkouts; orders already made keep theirs.
          </p>
        </div>
        {courses.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            No self-paced course yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {courses.map((c) => (
              <PriceEditor key={c.id} course={c} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3" data-studio="sales-orders">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">Orders</h2>
          {totals.length > 0 && (
            <p className="text-sm text-muted-foreground" data-studio="sales-totals">
              Kept so far:{" "}
              {totals.map((t, i) => (
                <span key={t.currency}>
                  {i > 0 && " · "}
                  <span className="font-medium text-foreground">{formatPrice(t.amountMinor, t.currency, "en")}</span> from{" "}
                  {t.count} {t.count === 1 ? "order" : "orders"}
                </span>
              ))}
              , before lava&apos;s fee.
            </p>
          )}
        </div>
        {orders.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            No orders yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {orders.map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
          </ul>
        )}
        {orders.length >= SALES_PAGE_SIZE && (
          <p className="text-xs text-muted-foreground">Showing the latest {SALES_PAGE_SIZE} orders.</p>
        )}
      </section>
    </div>
  );
}

function OrderCard({ order }: { order: SalesOrder }) {
  return (
    <li className={`${CARD} space-y-1`} data-studio="sales-order" data-order-status={order.status}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 break-words text-sm font-semibold text-foreground">{order.courseTitle}</span>
        <span className={`${PILL} ${TONE_PILL[statusTone(order.status)]}`}>{statusLabel(order.status)}</span>
      </div>
      <p className="text-sm text-foreground">
        {formatPrice(order.amountMinor, order.currency, "en")}
        {order.reversedMinor > 0 && order.status === "partially_refunded" && (
          <span className="text-muted-foreground"> · {formatPrice(order.reversedMinor, order.currency, "en")} refunded</span>
        )}
        <span className="text-muted-foreground"> · </span>
        <span className="break-all">{order.buyer}</span>
        {order.buyerEmail && <span className="break-all text-muted-foreground"> · {order.buyerEmail}</span>}
      </p>
      <p className="text-xs text-muted-foreground">
        Started <LocalTime iso={order.createdAt} />
        {order.paidAt && (
          <>
            {" "}
            · paid <LocalTime iso={order.paidAt} />
          </>
        )}
      </p>
    </li>
  );
}
