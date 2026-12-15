"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import {
  BUYER_QUERY_MAX,
  ORDER_STATUS_GROUPS,
  isSearching,
  normaliseBuyerQuery,
  salesHref,
  type OrderStatusGroup,
} from "@/lib/payments/salesQuery";

// The Orders tab's search and status filter (docs/decisions/0325), in the course list's row look
// (CourseFilters.tsx). Both cover every month: the page reads them from the URL and lists the
// matches instead of a month. The search submits on Enter or its button, not per keystroke.

const STATUS_LABEL: Record<OrderStatusGroup, string> = {
  all: "All statuses",
  paid: "Paid",
  open: "Open",
  reversed: "Refunded or chargeback",
  closed: "Failed or cancelled",
};

export function OrdersFilters({
  q,
  status,
  shown,
  capped,
}: {
  q: string;
  status: OrderStatusGroup;
  shown: number;
  capped: boolean;
}) {
  const router = useRouter();
  const go = (next: { q?: string; status?: OrderStatusGroup }) => router.push(salesHref({ q, status, ...next }));

  // Follows the URL's q when it changes (a search landing, Clear, Back): React's "adjust state
  // when a prop changes" pattern, as in CourseFilters.
  const [text, setText] = useState(q);
  const [prevQ, setPrevQ] = useState(q);
  if (q !== prevQ) {
    setPrevQ(q);
    setText(q);
  }

  return (
    <div className="space-y-2">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: normaliseBuyerQuery(text) });
        }}
        className="flex gap-2"
      >
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Buyer name or email"
          aria-label="Buyer name or email"
          enterKeyHint="search"
          maxLength={BUYER_QUERY_MAX}
          className="min-h-11 min-w-0 flex-1 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-brand"
        />
        <button
          type="submit"
          aria-label="Search"
          className="cursor-pointer inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Search className="size-4" />
        </button>
      </form>

      <Select value={status} onValueChange={(v) => go({ status: v as OrderStatusGroup })}>
        <SelectTrigger className="w-full sm:w-56" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ORDER_STATUS_GROUPS.map((s) => (
            <SelectItem key={s} value={s}>
              {STATUS_LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {isSearching({ q, status }) && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground" aria-live="polite" data-studio="sales-matches">
          <span>
            {capped ? `Showing the latest ${shown} matching orders` : `Showing ${shown} matching ${shown === 1 ? "order" : "orders"}`}
          </span>
          <Link href="/studio/sales" className="min-h-11 inline-flex items-center text-brand-text hover:underline">
            Clear filters
          </Link>
        </p>
      )}
    </div>
  );
}
