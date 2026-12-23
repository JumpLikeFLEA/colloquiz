import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { getCourseAccess } from "@/lib/courseAccess";
import { formatMonth } from "@/lib/costs/format";
import { monthOf, shiftMonth } from "@/lib/costs/period";
import { formatPrice } from "@/lib/payments/checkout";
import { salesTotals } from "@/lib/payments/sales";
import {
  SALES_MONTH_LIMIT,
  SALES_SEARCH_LIMIT,
  isSearching,
  parseSalesParams,
  salesHref,
  type SalesParams,
} from "@/lib/payments/salesQuery";
import { getPricedCourses, getSalesOrders, getSalesSummary, type AttentionCounts } from "@/lib/payments/salesServer";
import { getAdminBundles } from "@/lib/payments/salesBundlesServer";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { BundleEditor } from "./BundleEditor";
import { OrderRow } from "./OrderRow";
import { OrdersFilters } from "./OrdersFilters";
import { PricesBrowser } from "./PricesBrowser";
import { SalesTabs } from "./SalesTabs";

// /studio/sales — in-app sales through lava (PAY-007, docs/decisions/0319). Admin only: anyone
// else gets Studio's own 404, as on /studio/access. The page gate is getCourseAccess(); the data
// is read under the caller's session through 134's admin functions, which check the role again
// in SQL (PAY-010, docs/decisions/0329).
// Orders | Prices tabs, orders by month, search across months and the attention line:
// docs/decisions/0325. No new colours.

export const metadata = { title: "Sales" };

// Costs' month arrows (costs/page.tsx).
const NAV_LINK =
  "inline-flex items-center justify-center min-h-11 min-w-11 px-3 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:bg-accent transition-colors";

const EMPTY_BOX = "rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground";

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await getCourseAccess();
  if (!access.isAdmin) notFound();
  const supabase = await createClient();

  const now = new Date();
  const params = parseSalesParams(await searchParams, now);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Sales</h1>
        <p className="text-sm text-muted-foreground">
          Courses bought in the app through lava. A course opens only after lava confirms the payment; a full refund or a
          chargeback closes it again. Manual sales through lava&apos;s product page are not listed here.
        </p>
      </div>
      <SalesTabs tab={params.tab} />
      {params.tab === "prices" ? (
        <PricesTab supabase={supabase} />
      ) : params.tab === "packages" ? (
        <PackagesTab supabase={supabase} />
      ) : (
        <OrdersTab supabase={supabase} params={params} now={now} />
      )}
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function PricesTab({ supabase }: { supabase: Supabase }) {
  const courses = await getPricedCourses(supabase);
  return (
    <section className="space-y-3" data-studio="sales-prices">
      <p className="text-sm text-muted-foreground">
        Paste the offer id from lava&apos;s cabinet and the price lava charges in each currency. A changed price applies
        to new checkouts; orders already made keep theirs.
      </p>
      {courses.length === 0 ? <p className={EMPTY_BOX}>No self-paced course yet.</p> : <PricesBrowser courses={courses} />}
    </section>
  );
}

// PAY-011 (docs/decisions/0355): packages of self-paced courses, priced by how many of their
// courses the buyer already owns. Nothing on the English surface sells one until it is active,
// priced and every course in it is published.
async function PackagesTab({ supabase }: { supabase: Supabase }) {
  const [bundles, courses] = await Promise.all([getAdminBundles(supabase), getPricedCourses(supabase)]);
  return (
    <section className="space-y-3" data-studio="sales-packages">
      <p className="text-sm text-muted-foreground">
        A package sells several courses in one payment. Its price depends on how many of them the buyer already owns, so
        each count has its own lava product. Buying it opens only the courses the buyer doesn&apos;t have yet.
      </p>
      <ul className="space-y-3">
        {bundles.map((b) => (
          <BundleEditor key={b.id} bundle={b} courses={courses} />
        ))}
        <BundleEditor key="new" bundle={null} courses={courses} />
      </ul>
    </section>
  );
}

async function OrdersTab({ supabase, params, now }: { supabase: Supabase; params: SalesParams; now: Date }) {
  const searching = isSearching(params);
  const [orders, summary] = await Promise.all([
    getSalesOrders(supabase, searching ? { q: params.q, status: params.status } : { month: params.month }),
    getSalesSummary(supabase, now),
  ]);
  const { attention, earliestMonth: earliest, allTime } = summary;
  const thisMonth = monthOf(now);

  return (
    <section className="space-y-4" data-studio="sales-orders">
      <AttentionLine counts={attention} />
      <OrdersFilters q={params.q} status={params.status} shown={orders.length} capped={orders.length >= SALES_SEARCH_LIMIT} />

      {!searching && (
        <div className="space-y-2">
          <MonthNav month={params.month} thisMonth={thisMonth} earliest={earliest} />
          <div className="space-y-0.5 text-sm text-muted-foreground" data-studio="sales-totals">
            <TotalsLine label={formatMonth(params.month)} totals={salesTotals(orders)} />
            <TotalsLine label="All time" totals={allTime} />
          </div>
        </div>
      )}

      {orders.length === 0 ? (
        <p className={EMPTY_BOX}>{searching ? "No order matches these filters." : `No orders in ${formatMonth(params.month)}.`}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {orders.map((o) => (
            <OrderRow key={o.id} order={o} />
          ))}
        </ul>
      )}
      {!searching && orders.length >= SALES_MONTH_LIMIT && (
        <p className="text-xs text-muted-foreground">Showing the latest {SALES_MONTH_LIMIT} orders of this month.</p>
      )}
    </section>
  );
}

function AttentionLine({ counts }: { counts: AttentionCounts }) {
  const link = "inline-flex min-h-11 items-center text-brand-text hover:underline";
  const parts: React.ReactNode[] = [];
  if (counts.stuck > 0) {
    parts.push(
      <Link key="stuck" href={salesHref({ status: "open" })} className={link}>
        {counts.stuck} awaiting payment for over 2 days
      </Link>,
    );
  }
  if (counts.chargebacks > 0) {
    parts.push(
      <Link key="cb" href={salesHref({ status: "reversed" })} className={link}>
        {counts.chargebacks} {counts.chargebacks === 1 ? "chargeback" : "chargebacks"} in the last 30 days
      </Link>,
    );
  }
  if (counts.held > 0) {
    parts.push(
      <span key="held" className="inline-flex min-h-11 items-center">
        {counts.held} {counts.held === 1 ? "refund" : "refunds"} held until the payment is confirmed
      </span>,
    );
  }
  if (parts.length === 0) return null;
  return (
    <div className="flex items-start gap-2 rounded-2xl border border-border bg-card px-4 text-sm text-foreground" data-studio="sales-attention">
      <AlertTriangle className="mt-3.5 size-4 shrink-0 text-warning" aria-hidden />
      <p className="flex min-w-0 flex-wrap items-center gap-x-3">
        {parts.map((p, i) => (
          <span key={i} className="inline-flex items-center gap-x-3">
            {i > 0 && <span aria-hidden className="text-muted-foreground">·</span>}
            {p}
          </span>
        ))}
      </p>
    </div>
  );
}

function MonthNav({ month, thisMonth, earliest }: { month: string; thisMonth: string; earliest: string | null }) {
  const canBack = earliest !== null && month > earliest;
  const canForward = month < thisMonth;
  const disabled = "pointer-events-none opacity-40";
  return (
    <div className="flex items-center justify-between gap-2" data-studio="sales-month">
      {canBack ? (
        <Link href={salesHref({ month: shiftMonth(month, -1) })} className={NAV_LINK} aria-label="Previous month">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(NAV_LINK, disabled)} aria-disabled="true" aria-label="Previous month">
          <ChevronLeft className="size-4" aria-hidden />
        </span>
      )}
      <div className="min-w-0 text-center">
        <h2 className="text-base font-semibold text-foreground">{formatMonth(month)}</h2>
        {month !== thisMonth && (
          <Link href="/studio/sales" className="text-xs text-muted-foreground hover:text-foreground underline">
            This month
          </Link>
        )}
      </div>
      {canForward ? (
        <Link href={salesHref({ month: shiftMonth(month, 1) })} className={NAV_LINK} aria-label="Next month">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(NAV_LINK, disabled)} aria-disabled="true" aria-label="Next month">
          <ChevronRight className="size-4" aria-hidden />
        </span>
      )}
    </div>
  );
}

function TotalsLine({ label, totals }: { label: string; totals: ReturnType<typeof salesTotals> }) {
  return (
    <p>
      {label}:{" "}
      {totals.length === 0
        ? "nothing kept yet."
        : totals.map((t, i) => (
            <span key={t.currency}>
              {i > 0 && " · "}
              <span className="font-medium text-foreground">{formatPrice(t.amountMinor, t.currency, "en")}</span> from {t.count}{" "}
              {t.count === 1 ? "order" : "orders"}
            </span>
          ))}
      {totals.length > 0 && ", before lava's fee."}
    </p>
  );
}
