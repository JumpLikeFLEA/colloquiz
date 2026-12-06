"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import { CATALOGUE_STATUSES, catalogueStatusQuery, type CatalogueStatusFilter } from "@/lib/studioCourseFilter";

// The catalogue list's one filter (lib/studioCourseFilter.ts), in the URL.
// No creation date here (owner, 2026-12-07).

const LABEL: Record<CatalogueStatusFilter, string> = {
  all: "All courses",
  published: "Published",
  draft: "Draft",
  listed: "Listed",
  unlisted: "Published, not listed",
};

export function CatalogueFilters({
  status,
  shown,
  total,
}: {
  status: CatalogueStatusFilter;
  shown: number;
  total: number;
}) {
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Select
        value={status}
        onValueChange={(v) => router.push(`/studio/catalogue${catalogueStatusQuery(v as CatalogueStatusFilter)}`)}
      >
        <SelectTrigger className="w-full sm:w-56" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CATALOGUE_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {LABEL[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {status !== "all" && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground" aria-live="polite">
          <span>
            Showing {shown} of {total}
          </span>
          <Link href="/studio/catalogue" className="min-h-11 inline-flex items-center text-brand-text hover:underline">
            Reset filter
          </Link>
        </p>
      )}
    </div>
  );
}
