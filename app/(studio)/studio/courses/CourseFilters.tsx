"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import {
  COURSE_SORTS,
  COURSE_STATUSES,
  CREATED_WINDOWS,
  coursesFiltersQuery,
  type CourseSort,
  type CourseStatusFilter,
  type CoursesFilters,
  type CreatedWindow,
} from "@/lib/studioCourseFilter";

// The course list's filters (lib/studioCourseFilter.ts): status, a creation
// window and a sort, in the URL like the review queue's (ReviewFilters.tsx).
// The page filters on the server; this row only changes the URL.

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

  return (
    <div className="space-y-2">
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
