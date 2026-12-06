"use client";

import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import type { CatalogueCourse } from "@/lib/courseCatalogue";
import {
  buildChips,
  filterCourses,
  isEmptySelection,
  parseSelection,
  serializeSelection,
  toggleValue,
  EMPTY_SELECTION,
  type CatalogueTopic,
  type FilterChip,
  type FilterGroup,
} from "@/lib/catalogueFilter";
import { pluralize } from "@/lib/pluralCategory";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { CourseCard } from "./CourseCard";
import { catalogueCopy } from "./courses/catalogueCopy";
import { PAPER_EMPTY_BOX_CLASS, PAPER_LINK_INLINE_CLASS } from "./surfaceClasses";

/**
 * SHELL-041 (docs/decisions/0271, 0275): the catalogue with its three filter groups (level,
 * topic, price), on its own page, `/courses`, since 0277 (it was on the landing). The
 * selection is the URL, read with `useSearchParams` (so the first server render is already
 * filtered, 0275 Decision 3); a tap updates the address with `history.replaceState` (no
 * navigation, no scroll jump), so a copied
 * link carries the picks and Back from a course lands on the same selection. The matching
 * and counting rules are lib/catalogueFilter.ts's; this file only draws them.
 *
 * A chip is a toggle button (`aria-pressed`). A selected chip shows ×; an unselected one
 * shows how many courses it would give on its own; a 0 is dimmed and does nothing
 * (`aria-disabled`, not `disabled`, so it stays reachable by keyboard and a screen reader
 * can say why). Below `sm` each group is one line that scrolls sideways inside itself;
 * from `sm` the groups are one wrapped bar with a thin separator between them.
 */
export function CatalogueBrowser({
  courses,
  topics,
  lang,
}: {
  courses: CatalogueCourse[];
  topics: CatalogueTopic[];
  lang: SurfaceLang;
}) {
  const t = catalogueCopy[lang];
  // The URL is the state. useSearchParams reads the request's params on the server, so the
  // first render is already filtered, and Next syncs it with `history.replaceState` below, so
  // Back (which restores a client tree rendered for the entry's ORIGINAL props) lands on the
  // same selection. A copy in useState would show every course under a filtered address.
  const searchParams = useSearchParams();
  const selection = parseSelection(
    { level: searchParams.get("level") ?? undefined, topic: searchParams.get("topic") ?? undefined, price: searchParams.get("price") ?? undefined },
    topics,
  );

  const apply = (next: typeof selection) => {
    const query = serializeSelection(next, topics);
    // null, not history.state: Next patches replaceState and skips its router sync when handed its own state object (0275).
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  };

  const chips = buildChips(courses, topics, selection);
  const shown = filterCourses(courses, selection);
  const picked = !isEmptySelection(selection);
  const topicLabel = new Map(topics.map((x) => [x.code, lang === "ru" ? x.labelRu : x.labelEn]));
  const groups: { group: FilterGroup; label: string; chips: FilterChip[]; text: (value: string) => string }[] = [
    { group: "level", label: t.filters.levelGroup, chips: chips.levels, text: (v) => v },
    { group: "topic", label: t.filters.topicGroup, chips: chips.topics, text: (v) => topicLabel.get(v) ?? v },
    {
      group: "price",
      label: t.filters.priceGroup,
      chips: chips.prices,
      text: (v) => (v === "free" ? t.filters.free : t.filters.paid),
    },
  ];
  const visible = groups.filter((g) => g.chips.length > 0);

  return (
    <>
      {visible.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-y-3">
          {visible.map((g, i) => (
            <div
              key={g.group}
              role="group"
              aria-label={g.label}
              className={`flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0 ${
                i > 0 ? "sm:ml-4 sm:border-l-2 sm:border-ink/30 sm:pl-4" : ""
              }`}
            >
              {g.chips.map((chip) => {
                const dead = !chip.selected && chip.count === 0;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    aria-pressed={chip.selected}
                    aria-disabled={dead || undefined}
                    onClick={() => {
                      if (!dead) apply(toggleValue(selection, g.group, chip.value));
                    }}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-ink px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${
                      chip.selected
                        ? "bg-highlight text-highlight-foreground"
                        : dead
                          ? "cursor-not-allowed bg-card text-foreground opacity-40"
                          : "bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    {g.text(chip.value)}
                    {/* A space for the accessible name ("A2 4"); a flex container draws none. */}
                    {" "}
                    {chip.selected ? (
                      <X className="size-4" aria-hidden="true" />
                    ) : (
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">{chip.count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}

      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p aria-live="polite" className="text-sm font-medium text-muted-foreground">
          {shown.length} {pluralize(shown.length, lang, t.courses)}
        </p>
        {picked && (
          <button type="button" onClick={() => apply(EMPTY_SELECTION)} className={`${PAPER_LINK_INLINE_CLASS} min-h-11 text-sm`}>
            {t.filters.reset}
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className={`${PAPER_EMPTY_BOX_CLASS} p-6 text-center text-sm text-muted-foreground`}>{t.filters.noMatch}</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3 lg:gap-5">
          {shown.map((course) => (
            <CourseCard key={course.slug} course={course} lang={lang} topics={topics} selectedTopics={selection.topics} compact />
          ))}
        </div>
      )}
    </>
  );
}
