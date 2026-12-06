"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import {
  COURSE_SORTS,
  COURSE_STATUSES,
  CREATED_WINDOWS,
  TITLE_QUERY_MAX,
  coursesFiltersQuery,
  normaliseTitleQuery,
  type CourseSort,
  type CourseStatusFilter,
  type CoursesFilters,
  type CreatedWindow,
} from "@/lib/studioCourseFilter";

// The course list's filters (lib/studioCourseFilter.ts): status, a creation
// window and a sort, in the URL like the review queue's (ReviewFilters.tsx).
// The page filters on the server; this row only changes the URL. The title
// search submits on Enter or its button, not per keystroke: one request per
// search, and no URL update racing the text still being typed.

const STATUS_LABEL: Record<CourseStatusFilter, string> = {
  all: "All statuses",
  published: "Published",
  draft: "Draft",
};

const CREATED_LABEL: Record<CreatedWindow, string> = {
  any: "Created any time",
  "7d": "Created in the last 7 days",
  "30d": "Created in the last 30 days",
  "90d": "Created in the last 90 days",
  "365d": "Created in the last 12 months",
};

const SORT_LABEL: Record<CourseSort, string> = {
  title: "Title A–Z",
  newest: "Newest first",
  oldest: "Oldest first",
};

export function CourseFilters({ filters, shown, total }: { filters: CoursesFilters; shown: number; total: number }) {
  const router = useRouter();
  const go = (next: Partial<CoursesFilters>) =>
    router.push(`/studio/courses${coursesFiltersQuery({ ...filters, ...next })}`);
  const picked = coursesFiltersQuery(filters) !== "";

  // The box is controlled, and follows `filters.q` whenever the URL's q
  // changes (a search landing, Reset filters, Back): React's "adjust state
  // when a prop changes" pattern, compared during render, no effect.
  const [text, setText] = useState(filters.q);
  const [prevQ, setPrevQ] = useState(filters.q);
  if (filters.q !== prevQ) {
    setPrevQ(filters.q);
    setText(filters.q);
  }

  return (
    <div className="space-y-2">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go({ q: normaliseTitleQuery(text) });
        }}
        className="flex gap-2"
      >
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search by title"
          aria-label="Search by title"
          enterKeyHint="search"
          maxLength={TITLE_QUERY_MAX}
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

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Select value={filters.status} onValueChange={(v) => go({ status: v as CourseStatusFilter })}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COURSE_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.sort} onValueChange={(v) => go({ sort: v as CourseSort })}>
          <SelectTrigger className="w-full sm:w-40" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COURSE_SORTS.map((s) => (
              <SelectItem key={s} value={s}>
                {SORT_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.created} onValueChange={(v) => go({ created: v as CreatedWindow })}>
          <SelectTrigger className="col-span-2 w-full sm:w-64" aria-label="Created">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CREATED_WINDOWS.map((w) => (
              <SelectItem key={w} value={w}>
                {CREATED_LABEL[w]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {picked && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground" aria-live="polite">
          <span>
            Showing {shown} of {total}
          </span>
          <Link href="/studio/courses" className="min-h-11 inline-flex items-center text-brand-text hover:underline">
            Reset filters
          </Link>
        </p>
      )}
    </div>
  );
}
