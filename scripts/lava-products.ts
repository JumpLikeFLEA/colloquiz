/**
 * READ-ONLY diagnosis: which of our lava offers can actually be bought.
 *
 * 1. Lists lava products, GET https://gate.lava.top/api/v2/products, once with
 *    feedVisibility=ALL and once with ONLY_VISIBLE, following `nextPage`. lava's product item
 *    carries no visibility field (OpenAPI v1.23.8, ProductItemResponse: id, title, description,
 *    type, offers), so "visible" means "also returned by the ONLY_VISIBLE listing".
 * 2. Reads active course_offers and bundle_offers from the database (selects only) and marks
 *    each offer: same price / different price / hidden / missing.
 *
 * It creates no invoice and writes nothing, here or in lava. The key is read from the
 * environment and never printed.
 *
 * Usage (PowerShell):
 *   npx tsx --env-file=.env.local scripts/lava-products.ts
 * Needs LAVA_API_KEY, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the env.
 */

import { createClient } from "@supabase/supabase-js";

const LAVA_ORIGIN = "https://gate.lava.top";

type Price = { amount: number | null; currency: string; periodicity?: string };
type Offer = { id: string; name: string | null; prices: Price[] };
type Product = { id: string; title: string | null; type?: string; offers: Offer[] };

function die(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const lavaKey = process.env.LAVA_API_KEY;
const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!lavaKey) die("LAVA_API_KEY is not set");
if (!sbUrl || !sbKey) die("NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set");

type Visibility = "DEFAULT" | "ALL" | "ONLY_VISIBLE" | "ONLY_HIDDEN";

/** A listing, or the HTTP failure that stopped it (lava answered 500 for ALL on 2026-12-24). */
async function tryList(visibility: Visibility): Promise<Product[] | null> {
  try {
    return await listProducts(visibility);
  } catch (e) {
    console.log(`GET products (${visibility}) FAILED: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

async function listProducts(visibility: Visibility): Promise<Product[]> {
  const out: Product[] = [];
  const filter = visibility === "DEFAULT" ? "" : `?feedVisibility=${visibility}`;
  let next: string | null = `${LAVA_ORIGIN}/api/v2/products${filter}`;
  const seen = new Set<string>();
  while (next) {
    // The key goes only to lava's own origin, whatever nextPage says.
    if (!next.startsWith(`${LAVA_ORIGIN}/`)) die(`nextPage points outside ${LAVA_ORIGIN}: ${next}`);
    if (seen.has(next)) break;
    seen.add(next);
    let url = next;
    // lava's nextPage example carries only beforeCreatedAt; keep the visibility filter on it.
    if (filter && !/[?&]feedVisibility=/.test(url)) url += `${url.includes("?") ? "&" : "?"}feedVisibility=${visibility}`;
    const res = await fetch(url, { headers: { "X-Api-Key": lavaKey!, Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status} on page ${seen.size}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { items?: { type?: string; data?: Product }[]; nextPage?: string | null };
    for (const it of body.items ?? []) {
      if (it.type === "PRODUCT" && it.data?.id) out.push({ ...it.data, offers: it.data.offers ?? [] });
    }
    next = body.nextPage ?? null;
  }
  return out;
}

function fmtPrices(prices: Price[]): string {
  return prices.map((p) => `${p.amount ?? "?"} ${p.currency}${p.periodicity && p.periodicity !== "ONE_TIME" ? ` ${p.periodicity}` : ""}`).join(", ") || "(no prices)";
}

async function main(): Promise<void> {
  const lists: Record<Visibility, Product[] | null> = {
    DEFAULT: await tryList("DEFAULT"),
    ONLY_VISIBLE: await tryList("ONLY_VISIBLE"),
    ONLY_HIDDEN: await tryList("ONLY_HIDDEN"),
    ALL: await tryList("ALL"),
  };
  for (const [k, v] of Object.entries(lists)) console.log(`listing ${k.padEnd(12)} ${v ? `${v.length} product(s)` : "FAILED"}`);
  // Every product any working listing returned; visible = returned by ONLY_VISIBLE (or the
  // default listing, which is ONLY_VISIBLE per the spec), hidden = returned by ONLY_HIDDEN.
  const byId = new Map<string, Product>();
  for (const v of Object.values(lists)) for (const p of v ?? []) byId.set(p.id, p);
  const all = [...byId.values()];
  const visible = lists.ONLY_VISIBLE ?? lists.DEFAULT ?? [];
  const visibleIds = new Set(visible.map((p) => p.id));
  const visibilityKnown = lists.ONLY_VISIBLE !== null || lists.DEFAULT !== null;
  if (!visibilityKnown) console.log("NOTE: no visible-only listing worked, so VISIBLE/HIDDEN below is unknown");
  if (lists.ALL === null) console.log("NOTE: ALL failed; a product in neither working listing shows as MISSING");

  console.log(`\n== lava products seen: ${all.length} ==`);
  const offerIndex = new Map<string, { product: Product; offer: Offer; visible: boolean }>();
  for (const p of all) {
    const vis = visibleIds.has(p.id);
    console.log(`\n${vis ? "VISIBLE" : "HIDDEN "}  product ${p.id}  ${p.title ?? "(untitled)"}  [${p.type ?? "?"}]`);
    if (p.offers.length === 0) console.log("         (no offers)");
    for (const o of p.offers) {
      console.log(`         offer ${o.id}  ${o.name ?? ""}  ${fmtPrices(o.prices ?? [])}`);
      offerIndex.set(o.id, { product: p, offer: o, visible: vis });
    }
  }

  const sb = createClient(sbUrl!, sbKey!, { auth: { persistSession: false } });
  const [co, bo] = await Promise.all([
    sb.from("course_offers").select("id, lava_offer_id, currency, amount_minor, courses(slug)").eq("active", true),
    sb.from("bundle_offers").select("id, lava_offer_id, currency, amount_minor, owned_count, course_bundles(slug, active)").eq("active", true),
  ]);
  if (co.error) die(`course_offers: ${co.error.message}`);
  if (bo.error) die(`bundle_offers: ${bo.error.message}`);

  type Row = { label: string; lava_offer_id: string; currency: string; amount_minor: number };
  const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);
  const rows: Row[] = [
    ...(co.data ?? []).map((r) => ({
      label: `course ${one(r.courses as { slug: string } | { slug: string }[] | null)?.slug ?? "?"}`,
      lava_offer_id: r.lava_offer_id, currency: r.currency, amount_minor: r.amount_minor,
    })),
    ...(bo.data ?? []).map((r) => {
      const b = one(r.course_bundles as { slug: string; active: boolean } | { slug: string; active: boolean }[] | null);
      return {
        label: `bundle ${b?.slug ?? "?"}${b && !b.active ? " (bundle inactive)" : ""} owned=${r.owned_count}`,
        lava_offer_id: r.lava_offer_id, currency: r.currency, amount_minor: r.amount_minor,
      };
    }),
  ];

  console.log(`\n== database: ${co.data?.length ?? 0} active course_offers, ${bo.data?.length ?? 0} active bundle_offers ==`);
  for (const r of rows) {
    const ours = `${(r.amount_minor / 100).toFixed(2)} ${r.currency}`;
    const hit = offerIndex.get(r.lava_offer_id.trim());
    let mark: string;
    // With no listing loaded, "not found" proves nothing: say so instead of MISSING.
    if (!hit && Object.values(lists).every((v) => v === null)) mark = "UNKNOWN   (every lava listing failed)";
    else if (!hit) mark = "MISSING   (offer id not in any lava product)";
    else {
      const p = (hit.offer.prices ?? []).find((x) => x.currency === r.currency);
      const priceMark = !p
        ? `NO ${r.currency} PRICE (lava: ${fmtPrices(hit.offer.prices ?? [])})`
        : p.amount != null && Math.round(p.amount * 100) === r.amount_minor
          ? "same price"
          : `DIFFERENT PRICE (lava: ${p.amount} ${p.currency})`;
      mark = `${hit.visible ? "" : "HIDDEN, "}${priceMark}  [${hit.product.title ?? hit.product.id}]`;
    }
    console.log(`${r.label.padEnd(40)} ${ours.padStart(10)}  offer ${r.lava_offer_id}  -> ${mark}`);
  }
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)));
