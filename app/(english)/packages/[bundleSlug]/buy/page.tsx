import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { isInAppBrowser } from "@/lib/inAppBrowser";
import { pluralize } from "@/lib/pluralCategory";
import { bundleBuyPath, bundlePurchasePath, parseCheckoutError } from "@/lib/payments/checkout";
import { getActiveBundle, getBundleQuote, getMyPendingBundleOrderId, isMyAccountDeleted, paymentsOn } from "@/lib/payments/checkoutServer";
import { initialCurrency, preferredCurrency } from "@/lib/payments/preferredCurrency";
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
import { BuyForm } from "../../../courses/[courseSlug]/BuyForm";
import { checkoutCopy } from "../../../courses/[courseSlug]/checkoutCopy";
import { bundleCopy } from "../bundleCopy";

/** The form state's frame: the course buy page's (VIS-008, 0327). */
const FORM_FRAME_CLASS = "mx-auto w-full max-w-xl px-4 lg:max-w-5xl";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: bundleCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * A bundle's checkout page (PAY-011, docs/decisions/0355): /packages/[bundleSlug]/buy, where
 * the slug is the package key (p1..p6). The course buy page's shape and payment panel
 * (BuyForm), with the package's courses in place of the course summary. Nothing on the English
 * surface links here yet; the What's next page (PROG-028) will. A Server Component whose only
 * client JS of its own is the top bar's EN/RU toggle (0363).
 *
 * The price is `bundle_quote` (145), the same SQL rule create_bundle_payment_order charges by
 * (0355 Decision 6): the offer for the number of the package's courses the buyer owns.
 *
 *   PAYMENTS_MODE off, no active bundle, bundle unavailable  -> 404
 *   signed out                                               -> /login with `next` = here
 *   every course already owned                               -> "already open" and /my
 *   a pending order for this bundle                          -> that order's return page
 *   no offer for the buyer's owned count                     -> 404 (nothing to sell)
 *   otherwise                                                -> the courses and the panel
 */
export default async function BundleBuyPage({
  params,
  searchParams,
}: {
  params: Promise<{ bundleSlug: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (!paymentsOn()) notFound();
  const [{ bundleSlug }, sp] = await Promise.all([params, searchParams]);
  const [bundle, signedIn, cookieStore, headerStore] = await Promise.all([
    getActiveBundle(bundleSlug),
    getSignedInAccount(),
    cookies(),
    headers(),
  ]);
  if (!bundle) notFound();
  if (!signedIn) redirect(`/login?${new URLSearchParams({ next: bundleBuyPath(bundleSlug) }).toString()}`);
  const quote = await getBundleQuote(bundleSlug);
  if (!quote.ok) notFound();

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const b = bundleCopy[lang];
  const title = lang === "ru" ? bundle.titleRu : bundle.titleEn;
  const pendingId = quote.left.length === 0 ? null : await getMyPendingBundleOrderId(quote.bundleId);
  const error = parseCheckoutError(typeof sp.error === "string" ? sp.error : undefined);
  // The course buy page's rule (PAY-013): the database's word, not the URL's.
  const deleted =
    quote.left.length > 0 && !pendingId && error === "account_deleted" && (await isMyAccountDeleted()) !== false;
  const closed =
    quote.left.length === 0
      ? { ...b.alreadyOpen, href: "/my", state: "open" }
      : pendingId
        ? { ...b.pending, href: bundlePurchasePath(bundleSlug, pendingId), state: "pending" }
        : deleted
          ? { ...checkoutCopy[lang].buy.accountDeleted, href: null, state: "account_deleted" }
          : null;

  if (closed) {
    // The course buy page's closed layout: one panel with one action.
    return (
      <main className="grid-paper flex flex-1 flex-col" data-checkout-state={closed.state}>
        <section>
          <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
            <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
            <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
              <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{b.eyebrow}</span>
              <h1 className="text-balance break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
                {closed.title}
              </h1>
            </div>
          </div>
        </section>
        <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col gap-4 pb-10 pt-4 sm:pb-12`}>
          <section className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}>
            <p className="max-w-full break-words font-display text-lg font-extrabold text-foreground">{title}</p>
            <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{closed.body}</p>
            {closed.href ? (
              <Link href={closed.href} className={OFFSET_CTA_CLASS}>
                {closed.cta}
              </Link>
            ) : (
              <form action="/auth/sign-out" method="post">
                <input type="hidden" name="next" value={bundleBuyPath(bundleSlug)} />
                <button type="submit" className={OFFSET_CTA_CLASS}>
                  {closed.cta}
                </button>
              </form>
            )}
            <Link href="/courses" className={PAPER_LINK_CLASS}>
              {b.back}
            </Link>
          </section>
        </div>
      </main>
    );
  }

  if (quote.offers.length === 0) notFound();
  const checked = initialCurrency(
    quote.offers.map((o) => o.currency),
    preferredCurrency(headerStore.get("x-vercel-ip-country")),
  );
  const left = new Set(quote.left);
  const meta = [
    `${quote.left.length} ${pluralize(quote.left.length, lang, b.courseForms)}`,
    checkoutCopy[lang].buy.yoursToKeep,
  ].join(" · ");

  return (
    <main className="grid-paper flex flex-1 flex-col" data-checkout-state="form">
      <div className={`${FORM_FRAME_CLASS} relative flex flex-col gap-4 pb-10 pt-5 sm:pb-12 lg:pt-6`}>
        <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
        <div>
          <Link href="/courses" className={`${PAPER_LINK_CLASS} -ml-1`}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 flex-none">
              <path d="M10 3 5 8l5 5" />
            </svg>
            {b.back}
          </Link>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-12">
          <section className={`${HERO_ENTER_CLASS} flex min-w-0 flex-col items-start gap-3 lg:flex-1`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{b.eyebrow}</span>
            <h1 className="text-balance break-words font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl lg:text-5xl">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground lg:text-base lg:font-semibold lg:text-foreground">{meta}</p>
            <h2 className="mt-2 text-sm font-semibold text-foreground">{b.opens}</h2>
            <ul className="flex w-full flex-col gap-2" data-bundle-courses>
              {bundle.courses.map((c) => {
                const owned = !left.has(c.id);
                return (
                  <li
                    key={c.id}
                    className={`flex min-w-0 items-center gap-3 rounded-xl border-2 border-ink bg-card px-4 py-3 ${owned ? "opacity-70" : ""}`}
                  >
                    <span className="min-w-0 flex-1 break-words font-display text-base font-extrabold text-foreground">{c.title}</span>
                    {owned ? (
                      <span className="flex-none text-xs font-semibold text-muted-foreground">{b.owned}</span>
                    ) : (
                      c.level && <span className="flex-none text-xs font-semibold text-muted-foreground">{c.level}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <BuyForm
            lang={lang}
            product={{ field: "bundle", slug: bundleSlug }}
            offers={quote.offers}
            checked={checked}
            email={signedIn.email}
            errorMessage={error && error !== "account_deleted" ? (b.errors[error] ?? checkoutCopy[lang].buy.errors[error]) : null}
            inAppBrowser={isInAppBrowser(headerStore.get("user-agent"))}
          />
        </div>
      </div>
    </main>
  );
}
