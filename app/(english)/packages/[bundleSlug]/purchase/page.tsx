import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { bundleBuyPath, bundlePurchasePath, formatPrice, ORDER_ID_PATTERN, purchaseState } from "@/lib/payments/checkout";
import { getBundleTitles, getMyOrder } from "@/lib/payments/checkoutServer";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import { LanguageToggle } from "../../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../../languageLabel";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  PAPER_LINK_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../../surfaceClasses";
import { checkoutCopy } from "../../../courses/[courseSlug]/checkoutCopy";
import { bundleCopy } from "../bundleCopy";

/** How often a pending order's page reloads itself (no client JS: a meta refresh), as for a course. */
const PENDING_REFRESH_SECONDS = 5;

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: bundleCopy[lang].purchase.metaTitle, robots: { index: false } };
}

/**
 * Where lava sends a bundle's buyer back (PAY-011, docs/decisions/0355):
 * /packages/[bundleSlug]/purchase?order=<id>. The course return page's rules (0317): the state
 * is read from the buyer's OWN order row, never from lava's redirect; not gated on
 * PAYMENTS_MODE, so switching payments off never strands a buyer who has paid; signed out ->
 * /login with `next` = here; someone else's order, a malformed id, or an order for another
 * product -> 404. The bundle is matched by slug whether or not it is still active: an admin
 * turning it off must not strand a buyer either.
 *
 * A paid bundle's courses are several, so "paid" leads to /my, where they are listed.
 */
export default async function BundlePurchasePage({
  params,
  searchParams,
}: {
  params: Promise<{ bundleSlug: string }>;
  searchParams: Promise<{ order?: string | string[] }>;
}) {
  const [{ bundleSlug }, sp] = await Promise.all([params, searchParams]);
  const orderId = typeof sp.order === "string" && ORDER_ID_PATTERN.test(sp.order) ? sp.order : null;
  if (!orderId) notFound();
  const [signedIn, cookieStore] = await Promise.all([getSignedInAccount(), cookies()]);
  if (!signedIn) redirect(`/login?${new URLSearchParams({ next: bundlePurchasePath(bundleSlug, orderId) }).toString()}`);
  const order = await getMyOrder(orderId);
  if (!order || !order.bundleId) notFound();
  // course_bundles is readable only while active (145): for an inactive bundle there is no
  // title and the slug is not checked. The order is the buyer's own either way.
  const bundle = await getBundleTitles(order.bundleId);
  if (bundle && bundle.slug !== bundleSlug) notFound();

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const b = bundleCopy[lang];
  const state = purchaseState(order.status);
  const s = b.purchase.states[state];
  const href =
    state === "paid"
      ? "/my"
      : state === "pending"
        ? bundlePurchasePath(bundleSlug, orderId)
        : state === "failed"
          ? bundleBuyPath(bundleSlug)
          : "/courses";
  const title = bundle ? (lang === "ru" ? bundle.titleRu : bundle.titleEn) : null;

  return (
    <main className="grid-paper flex flex-1 flex-col" data-purchase-state={state}>
      {state === "pending" && <meta httpEquiv="refresh" content={String(PENDING_REFRESH_SECONDS)} />}
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{checkoutCopy[lang].purchase.eyebrow}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              {s.title}
            </h1>
          </div>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} pb-10 pt-4 sm:pb-12`}>
        <section
          className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}
          aria-live={state === "pending" ? "polite" : undefined}
        >
          {title && <p className="max-w-full break-words font-display text-lg font-extrabold text-foreground">{title}</p>}
          <p className="text-sm text-muted-foreground">
            {checkoutCopy[lang].purchase.amount} {formatPrice(order.amountMinor, order.currency, lang, "short")}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{s.body}</p>
          <Link href={href} className={OFFSET_CTA_CLASS}>
            {s.cta}
          </Link>
          {state !== "reversed" && (
            <Link href="/courses" className={PAPER_LINK_CLASS}>
              {b.back}
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}

