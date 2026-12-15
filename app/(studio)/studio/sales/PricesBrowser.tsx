"use client";

import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import type { PricedCourse } from "@/lib/payments/sales";
import {
  DEFAULT_PRICES_FILTERS,
  PRICE_SALES,
  PRICE_STATUSES,
  filterPricedCourses,
  isDefaultPricesFilters,
  type PriceSaleFilter,
  type PriceStatusFilter,
  type PricesFilters,
} from "@/lib/payments/salesFilter";
import { TITLE_QUERY_MAX } from "@/lib/studioCourseFilter";
import { PriceEditor } from "./PriceEditor";

// The Sales page's Prices list with its filters (lib/payments/salesFilter.ts). The row is the
// course list's (CourseFilters.tsx) look, but it filters in the browser and keeps nothing in
// the URL: every priced course is already on the page, so the search follows each keystroke
// at no cost. A filtered-out card unmounts; its unsaved edits go with it.

const STATUS_LABEL: Record<PriceStatusFilter, string> = {
  all: "All statuses",
  published: "Published",
  draft: "Draft",
};

const SALE_LABEL: Record<PriceSaleFilter, string> = {
  all: "On sale or not",
  on: "On sale",
  off: "Not on sale",
};

export function PricesBrowser({ courses }: { courses: PricedCourse[] }) {
  const [filters, setFilters] = useState<PricesFilters>(DEFAULT_PRICES_FILTERS);
  const shown = filterPricedCourses(courses, filters);
  const picked = !isDefaultPricesFilters(filters);

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <input
          type="search"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          placeholder="Search by title"
          aria-label="Search by title"
          enterKeyHint="search"
          maxLength={TITLE_QUERY_MAX}
          className="min-h-11 w-full min-w-0 px-3 py-2 rounded-lg border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-brand"
        />
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v as PriceStatusFilter })}>
            <SelectTrigger className="w-full sm:w-40" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRICE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filters.sale} onValueChange={(v) => setFilters({ ...filters, sale: v as PriceSaleFilter })}>
            <SelectTrigger className="w-full sm:w-44" aria-label="On sale">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRICE_SALES.map((s) => (
                <SelectItem key={s} value={s}>
                  {SALE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {picked && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground" aria-live="polite">
            <span>
              Showing {shown.length} of {courses.length}
            </span>
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_PRICES_FILTERS)}
              className="min-h-11 inline-flex cursor-pointer items-center text-brand-text hover:underline"
            >
              Reset filters
            </button>
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No course matches these filters.
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((c) => (
            <PriceEditor key={c.id} course={c} />
          ))}
        </ul>
      )}
    </div>
  );
}
