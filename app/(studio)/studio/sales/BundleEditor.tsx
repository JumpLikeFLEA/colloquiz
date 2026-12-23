"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/app/components/ui/select";
import type { PricedCourse } from "@/lib/payments/sales";
import { ownedCountRows, type AdminBundle } from "@/lib/payments/salesBundles";
import { postJson } from "@/app/(studio)/studio/courses/[id]/postJson";
import { ICON_BUTTON, INPUT, LABEL, PILL, PRIMARY_BUTTON } from "../studioClasses";
import { BundleOfferRow } from "./BundleOfferRow";

// One package on the Sales page's Packages tab (PAY-011, docs/decisions/0355), or the form for
// a new one (`bundle` null). PriceEditor's card: a native <details>, closed by default, the
// summary with the title and pills. Inside: the package key (fixed once saved: it is the key the
// app's packages use, lib/onboarding/routes.ts), both titles, the self-paced courses in order,
// Active, and under them one price row per owned count. Saved through /api/studio/bundles; SQL
// (admin_save_bundle) validates and decides. No new colours.

const ENDPOINT = "/api/studio/bundles";

export function BundleEditor({ bundle, courses }: { bundle: AdminBundle | null; courses: PricedCourse[] }) {
  const router = useRouter();
  const initial = {
    slug: bundle?.slug ?? "",
    titleEn: bundle?.titleEn ?? "",
    titleRu: bundle?.titleRu ?? "",
    active: bundle?.active ?? false,
    courseIds: bundle?.courses.map((c) => c.id) ?? [],
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const titleOf = new Map<string, { title: string; published: boolean }>([
    ...courses.map((c) => [c.id, { title: c.title, published: c.published }] as const),
    ...(bundle?.courses ?? []).map((c) => [c.id, { title: c.title, published: c.published }] as const),
  ]);
  const addable = courses.filter((c) => !form.courseIds.includes(c.id));
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const idBase = `bundle-${bundle?.id ?? "new"}`;
  const onSale = (bundle?.offers.length ?? 0) > 0;

  const move = (i: number, by: -1 | 1) => {
    const ids = [...form.courseIds];
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    setForm({ ...form, courseIds: ids });
  };

  async function save() {
    setBusy(true);
    try {
      await postJson(ENDPOINT, form);
      toast.success(bundle ? "Package saved." : "Package created.");
      if (!bundle) setForm(initial);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the package.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-2xl border border-border bg-card" data-studio="sales-bundle" data-bundle={bundle?.slug ?? "new"}>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          <h3 className="min-w-0 break-words text-sm font-semibold text-foreground">
            {bundle ? `${bundle.titleEn} (${bundle.slug})` : "New package"}
          </h3>
          {bundle && (
            <>
              <span className={`${PILL} ${bundle.active ? "bg-brand-subtle text-brand-text" : "bg-muted text-muted-foreground"}`}>
                {bundle.active ? "Active" : "Inactive"}
              </span>
              <span className={`${PILL} bg-muted text-muted-foreground`}>
                {bundle.courses.length} {bundle.courses.length === 1 ? "course" : "courses"}
              </span>
              {!onSale && <span className={`${PILL} bg-muted text-muted-foreground`}>No price</span>}
            </>
          )}
        </summary>

        <div className="space-y-4 px-4 pb-4">
          <form
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="space-y-1" htmlFor={`${idBase}-slug`}>
              <span className={LABEL}>Package key</span>
              <input
                id={`${idBase}-slug`}
                className={INPUT}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                readOnly={bundle !== null}
                placeholder="p1"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
              />
            </label>
            <label className="space-y-1" htmlFor={`${idBase}-en`}>
              <span className={LABEL}>Title (English)</span>
              <input
                id={`${idBase}-en`}
                className={INPUT}
                value={form.titleEn}
                onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                maxLength={200}
              />
            </label>
            <label className="space-y-1" htmlFor={`${idBase}-ru`}>
              <span className={LABEL}>Title (Russian)</span>
              <input
                id={`${idBase}-ru`}
                className={INPUT}
                value={form.titleRu}
                onChange={(e) => setForm({ ...form, titleRu: e.target.value })}
                maxLength={200}
              />
            </label>

            <div className="space-y-2 sm:col-span-3">
              <span className={LABEL}>Courses, in order</span>
              {form.courseIds.length === 0 ? (
                <p className="text-sm text-muted-foreground">No course yet.</p>
              ) : (
                <ol className="space-y-1">
                  {form.courseIds.map((id, i) => {
                    const c = titleOf.get(id);
                    return (
                      <li key={id} className="flex min-w-0 items-center gap-1 rounded-lg border border-border px-2 py-1">
                        <span className="min-w-0 flex-1 break-words text-sm text-foreground">{c?.title ?? id}</span>
                        {c && !c.published && <span className={`${PILL} bg-muted text-muted-foreground`}>Draft</span>}
                        <button type="button" className={ICON_BUTTON} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c?.title ?? "course"} up`}>
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          className={ICON_BUTTON}
                          disabled={i === form.courseIds.length - 1}
                          onClick={() => move(i, 1)}
                          aria-label={`Move ${c?.title ?? "course"} down`}
                        >
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          className={ICON_BUTTON}
                          onClick={() => setForm({ ...form, courseIds: form.courseIds.filter((x) => x !== id) })}
                          aria-label={`Remove ${c?.title ?? "course"}`}
                        >
                          <X className="size-4" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
              {addable.length > 0 && (
                <Select value="" onValueChange={(v) => setForm({ ...form, courseIds: [...form.courseIds, v] })}>
                  <SelectTrigger className="w-full sm:w-72" aria-label="Add a course">
                    <SelectValue placeholder="Add a course" />
                  </SelectTrigger>
                  <SelectContent>
                    {addable.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.published ? c.title : `${c.title} (draft)`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-foreground sm:col-span-3">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="size-4 cursor-pointer accent-brand"
              />
              Active: buyers can see and buy it once it has a price
            </label>
            <div className="sm:col-span-3">
              <button type="submit" className={PRIMARY_BUTTON} disabled={busy || !dirty}>
                {bundle ? "Save package" : "Create package"}
              </button>
            </div>
          </form>

          {bundle && bundle.courses.length > 0 && (
            <section className="space-y-2" aria-label={`Prices of ${bundle.titleEn}`}>
              <p className="text-sm text-muted-foreground">
                One price per number of the package&apos;s courses the buyer already owns, each its own lava product. A package
                with a draft course is not sold.
              </p>
              <ul className="space-y-2">
                {ownedCountRows(bundle).map((r) => (
                  <BundleOfferRow
                    key={`${r.ownedCount}-${bundle.courses.length}`}
                    bundleId={bundle.id}
                    bundleTitle={bundle.titleEn}
                    ownedCount={r.ownedCount}
                    courseCount={bundle.courses.length}
                    offers={r.offers}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      </details>
    </li>
  );
}
