/**
 * The Sales page's URL and its order queries, the pure part (docs/decisions/0325): which tab,
 * which month, the buyer search and the status group, read from the search params; and the
 * cut-offs the attention line counts against. The reads themselves are in salesServer.ts.
 */

import { monthOf, monthPeriod } from "../costs/period";
import { ORDER_STATUSES, statusTone, type OrderStatus, type StatusTone } from "./sales";

export const SALES_TABS = ["orders", "prices"] as const;
export type SalesTab = (typeof SALES_TABS)[number];

/** "all", or one of the pill tones: the filter groups the statuses the way their pills do. */
export const ORDER_STATUS_GROUPS = ["all", "paid", "open", "reversed", "closed"] as const;
export type OrderStatusGroup = (typeof ORDER_STATUS_GROUPS)[number];

/** Longest buyer search kept from the URL. */
export const BUYER_QUERY_MAX = 120;

/** A search or status filter lists at most this many orders, newest first, from every month. */
export const SALES_SEARCH_LIMIT = 100;

/** One month's orders are read in one request; PostgREST returns at most 1000 rows. */
export const SALES_MONTH_LIMIT = 1000;

/**
 * An order still started or awaiting payment after this long is flagged. The reconcile cancels
 * an unpaid checkout after 24 hours but runs once a day (0319 Decisions 1 and 2), so a normal
 * one can be nearly 48 hours old.
 */
export const STUCK_AFTER_MS = 2 * 24 * 60 * 60 * 1000;

/** Chargebacks reversed within this window are counted in the attention line. */
export const CHARGEBACK_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type SalesParams = { tab: SalesTab; month: string; q: string; status: OrderStatusGroup };

type RawParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Trimmed, inner whitespace collapsed, cut to BUYER_QUERY_MAX. */
export function normaliseBuyerQuery(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ").slice(0, BUYER_QUERY_MAX);
}

/**
 * The page's state from its URL. Anything unreadable falls back to the default: the Orders
 * tab, the current month (UTC, as on Costs), no search, every status. A month after the
 * current one is the current one: there is nothing to show there.
 */
export function parseSalesParams(params: RawParams, now: Date): SalesParams {
  const thisMonth = monthOf(now);
  const tab = first(params.tab);
  const month = first(params.month);
  const status = first(params.status);
  return {
    tab: (SALES_TABS as readonly string[]).includes(tab ?? "") ? (tab as SalesTab) : "orders",
    month: month && monthPeriod(month) && month <= thisMonth ? month : thisMonth,
    q: normaliseBuyerQuery(first(params.q)),
    status: (ORDER_STATUS_GROUPS as readonly string[]).includes(status ?? "") ? (status as OrderStatusGroup) : "all",
  };
}

/** Whether the Orders tab lists a search across every month instead of one month. */
export function isSearching(p: Pick<SalesParams, "q" | "status">): boolean {
  return p.q !== "" || p.status !== "all";
}

/** The statuses one filter group covers. */
export function statusesIn(group: Exclude<OrderStatusGroup, "all">): OrderStatus[] {
  return ORDER_STATUSES.filter((s) => statusTone(s) === (group as StatusTone));
}

/** A link to the Sales page; defaults are left out of the URL. */
export function salesHref(p: Partial<SalesParams>): string {
  const sp = new URLSearchParams();
  if (p.tab && p.tab !== "orders") sp.set("tab", p.tab);
  if (p.month) sp.set("month", p.month);
  if (p.q) sp.set("q", p.q);
  if (p.status && p.status !== "all") sp.set("status", p.status);
  const qs = sp.toString();
  return qs ? `/studio/sales?${qs}` : "/studio/sales";
}

/**
 * The search text made safe to put inside a PostgREST `or=(…)` filter: its separators and
 * quoting characters (`,` `(` `)` `"` `\`) and the `*` wildcard become spaces, then whitespace is
 * collapsed. `%` and `_` stay: inside ilike they only widen an admin's own search.
 */
export function safeSearchTerm(q: string): string {
  return q.replace(/[,()"\\*]/g, " ").trim().replace(/\s+/g, " ");
}

/** The month's created_at bounds as ISO instants, half-open; null for an unreadable month. */
export function monthBounds(month: string): { from: string; to: string } | null {
  const p = monthPeriod(month);
  return p ? { from: `${p.from}T00:00:00.000Z`, to: `${p.to}T00:00:00.000Z` } : null;
}

/** Orders still open and created before this instant count as stuck. */
export function stuckCutoff(now: Date): string {
  return new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
}

/** Chargebacks reversed at or after this instant are counted. */
export function chargebackCutoff(now: Date): string {
  return new Date(now.getTime() - CHARGEBACK_WINDOW_MS).toISOString();
}
