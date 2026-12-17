import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getPublicCourse } from "@/lib/coursePage";
import { courseTotals, firstOpenLesson } from "@/lib/coursePageProgress";
import { isInAppBrowser } from "@/lib/inAppBrowser";
import { pluralize } from "@/lib/pluralCategory";
import { buyPath, formatPrice, parseCheckoutError, purchasePath, type OfferCurrency } from "@/lib/payments/checkout";
import { getActiveOffers, getMyPendingOrderId, paymentsOn } from "@/lib/payments/checkoutServer";
import { initialCurrency, preferredCurrency } from "@/lib/payments/preferredCurrency";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { serverImageProps } from "@/app/components/serverImageProps";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  PAPER_LINK_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../../surfaceClasses";
import { checkoutCopy } from "../checkoutCopy";

/** The form state's frame: the reading column on a phone, two columns from lg (VIS-008, 0327). */
const FORM_FRAME_CLASS = "mx-auto w-full max-w-xl px-4 lg:max-w-5xl";

/** One segment of the currency switch: a native radio drawn as a 44px tab (VIS-008, 0327). */
const SEGMENT_CLASS =
  "relative flex h-11 min-w-14 cursor-pointer items-center justify-center bg-card px-3 font-display text-base font-extrabold text-foreground transition-colors hover:bg-muted has-[:checked]:bg-brand has-[:checked]:text-white has-[:focus-visible]:z-10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card";

const CHIP_CLASS = "rounded-md border border-border px-2 py-0.5 text-xs font-semibold text-muted-foreground";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: checkoutCopy[lang].buy.metaTitle, robots: { index: false } };
}

/**
 * The checkout page (PAY-006, docs/decisions/0317; redesigned by VIS-008, 0327):
 * /courses/[courseSlug]/buy. A Server Component with no client JS of its own; the form is a
 * plain POST to /api/payments/lava/checkout, which makes the order and the lava invoice and
 * sends the buyer to lava. EN/RU from the saved choice with no toggle.
 *
 *   PAYMENTS_MODE off, no such course, a cohort course, no active offer -> 404
 *   signed out                       -> /login with `next` = here (no anonymous checkout)
 *   every lesson already open        -> "already open" and the course's first lesson
 *   a pending order for this course  -> that order's return page (0315 Decision 4)
 *   otherwise                        -> a short course summary and the payment panel
 *
 * The panel's price, the switch and the button's label follow the checked radio through CSS
 * `:has()` (the `.checkout-form` rules in app/globals.css), with the server's preselected offer
 * shown where `:has()` is missing. The currency starts checked from `x-vercel-ip-country`
 * (lib/payments/preferredCurrency.ts); it only picks the radio, never the rules.
 *
 * `?error=` carries the route's refusal back (lib/payments/checkout.ts's codes only).
 */
export default async function BuyPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseSlug: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (!paymentsOn()) notFound();
  const [{ courseSlug }, sp] = await Promise.all([params, searchParams]);
  const [course, signedIn, cookieStore, headerStore] = await Promise.all([
    getPublicCourse(courseSlug),
    getSignedInAccount(),
    cookies(),
    headers(),
  ]);
  if (course.state === "not_found" || course.format === "cohort") notFound();
  const offers = await getActiveOffers(course.id);
  if (offers.length === 0) notFound();
  if (!signedIn) redirect(`/login?${new URLSearchParams({ next: buyPath(courseSlug) }).toString()}`);

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = checkoutCopy[lang];
  const coursePath = `/courses/${courseSlug}`;
  const totals = courseTotals(course.lessons);
  const pendingId = totals.allOpen ? null : await getMyPendingOrderId(course.id);
  const firstOpen = firstOpenLesson(course.lessons);
  const closed = totals.allOpen
    ? { ...m.buy.alreadyOpen, href: firstOpen ? `${coursePath}/${firstOpen.slug}` : coursePath }
    : pendingId
      ? { ...m.buy.pending, href: purchasePath(courseSlug, pendingId) }
      : null;

  if (closed) {
    // Unchanged by VIS-008: the pass page's layout (0307), one panel with one action.
    return (
      <main className="grid-paper flex flex-1 flex-col" data-checkout-state={pendingId ? "pending" : "open"}>
        <section>
          <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
            <BandTopBar account={<AccountPill account={signedIn} lang={lang} />} />
            <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
              <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.buy.eyebrow}</span>
              <h1 className="text-balance break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
                {closed.title}
              </h1>
            </div>
          </div>
        </section>
        <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col gap-4 pb-10 pt-4 sm:pb-12`}>
          <section className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}>
            <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{closed.body}</p>
            <Link href={closed.href} className={OFFSET_CTA_CLASS}>
              {closed.cta}
            </Link>
            <Link href={coursePath} className={PAPER_LINK_CLASS}>
              {m.backToCourse}
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const error = parseCheckoutError(typeof sp.error === "string" ? sp.error : undefined);
  const checked = initialCurrency(
    offers.map((o) => o.currency),
    preferredCurrency(headerStore.get("x-vercel-ip-country")),
  );
  const hasAudio = course.lessons.some((l) => l.audioCount > 0);
  const meta = [
    `${totals.lessonCount} ${pluralize(totals.lessonCount, lang, m.buy.lessonForms)}`,
    ...(hasAudio ? [m.buy.audio] : []),
    m.buy.yoursToKeep,
  ].join(" · ");
  const lead = course.subtitle?.trim() || course.description?.trim() || null;

  // serverImageProps, not <Image>: next/image's optimised srcset, built here on the server, on a
  // plain <img>, so next/image's client component (6 KB gzip, measured in 0327) never reaches
  // this page's bundle. Eager and high priority: it is above the fold on a phone.
  const cover = (className: string, sizes: string) =>
    course.coverImageUrl ? (
      <div className={`relative aspect-video overflow-hidden rounded-xl border-2 border-ink bg-muted shadow-offset ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- serverImageProps' output: next/image's srcset, no client JS */}
        <img
          {...serverImageProps({ src: course.coverImageUrl, alt: "", fill: true, sizes, loading: "eager", fetchPriority: "high" })}
          alt=""
          className="object-cover"
        />
      </div>
    ) : (
      <div
        aria-hidden="true"
        className={`grid-paper relative flex aspect-video items-center justify-center overflow-hidden rounded-xl border-2 border-ink bg-brand-subtle shadow-offset ${className}`}
      >
        <span className="relative font-display font-extrabold tracking-tight text-brand-text">{course.level}</span>
      </div>
    );

  return (
    <main className="grid-paper flex flex-1 flex-col" data-checkout-state="form">
      <div className={`${FORM_FRAME_CLASS} relative flex flex-col gap-4 pb-10 pt-5 sm:pb-12 lg:pt-6`}>
        <BandTopBar account={<AccountPill account={signedIn} lang={lang} />} />
        <div>
          <Link href={coursePath} className={`${PAPER_LINK_CLASS} -ml-1`}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 flex-none">
              <path d="M10 3 5 8l5 5" />
            </svg>
            {m.backToCourse}
          </Link>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-12">
          <section className={`${HERO_ENTER_CLASS} flex min-w-0 items-center gap-4 lg:flex-1 lg:flex-col lg:items-start lg:gap-4`}>
            {/* One cover: a thumbnail beside the title on a phone, the column's width under the
                lead from lg (order-*), so only one image is ever fetched. */}
            {cover("w-32 flex-none text-2xl lg:order-2 lg:mt-2 lg:w-full lg:text-8xl", "(min-width: 1024px) 520px, 128px")}
            <div className="flex min-w-0 flex-col items-start gap-2 lg:order-1 lg:gap-3">
              <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.buy.eyebrow}</span>
              <h1 className="text-balance break-words font-display text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl lg:text-5xl">
                {course.title}
              </h1>
              {lead && <p className="hidden max-w-xl text-lg text-muted-foreground lg:line-clamp-2">{lead}</p>}
              <p className="text-sm text-muted-foreground lg:hidden">{meta}</p>
            </div>
            <p className="hidden text-base font-semibold text-foreground lg:order-3 lg:block">{meta}</p>
          </section>

          <BuyForm
            lang={lang}
            courseSlug={courseSlug}
            offers={offers}
            checked={checked}
            email={signedIn.email}
            error={error}
            inAppBrowser={isInAppBrowser(headerStore.get("user-agent"))}
          />
        </div>
      </div>
    </main>
  );
}

function BuyForm({
  lang,
  courseSlug,
  offers,
  checked,
  email,
  error,
  inAppBrowser,
}: {
  lang: SurfaceLang;
  courseSlug: string;
  offers: { currency: OfferCurrency; amountMinor: number }[];
  checked: OfferCurrency | null;
  email: string | null;
  error: ReturnType<typeof parseCheckoutError>;
  inAppBrowser: boolean;
}) {
  const m = checkoutCopy[lang].buy;
  const price = (o: { currency: OfferCurrency; amountMinor: number }) => formatPrice(o.amountMinor, o.currency, lang, "short");
  // The server's pick, shown where :has() is missing (data-initial); app/globals.css's
  // .checkout-form rules show the checked offer's span everywhere else.
  const perOffer = (render: (o: (typeof offers)[number]) => string) =>
    offers.map((o) => (
      <span key={o.currency} data-offer={o.currency} data-initial={o.currency === checked ? "" : undefined}>
        {render(o)}
      </span>
    ));
  return (
    <form
      action="/api/payments/lava/checkout"
      method="post"
      className={`checkout-form ${PAPER_PANEL_CLASS} flex w-full flex-col gap-5 px-5 py-6 sm:px-7 sm:py-7 lg:w-[28rem] lg:flex-none`}
    >
      <input type="hidden" name="course" value={courseSlug} />
      {error && (
        <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-sm font-medium text-destructive-text">
          {m.errors[error]}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="marker self-start font-display text-4xl font-extrabold leading-none tracking-tight sm:text-5xl">
            {perOffer(price)}
          </span>
          <span className="text-sm text-muted-foreground">{m.priceNote}</span>
        </div>
        {offers.length > 1 ? (
          <fieldset className="flex flex-none">
            <legend className="sr-only">{m.currencyLegend}</legend>
            <div className="flex overflow-hidden rounded-xl border-2 border-ink">
              {offers.map((offer, i) => (
                <label key={offer.currency} className={`${SEGMENT_CLASS} ${i > 0 ? "border-l-2 border-ink" : ""}`}>
                  <input
                    type="radio"
                    name="currency"
                    value={offer.currency}
                    defaultChecked={offer.currency === checked}
                    required
                    aria-label={price(offer)}
                    className="absolute inset-0 m-0 size-full cursor-pointer appearance-none opacity-0"
                  />
                  <span aria-hidden="true" className="pointer-events-none">
                    {offer.currency === "EUR" ? "€" : "$"}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <input type="hidden" name="currency" value={offers[0].currency} />
        )}
      </div>

      <div className="border-t-2 border-dashed border-border" />

      <div className="flex flex-col gap-1.5">
        <label htmlFor="checkout-email" className="text-sm font-semibold text-foreground">
          {m.emailLabel}
        </label>
        <input
          id="checkout-email"
          type="email"
          name="email"
          required
          maxLength={320}
          autoComplete="email"
          defaultValue={email ?? ""}
          className="paper-input w-full rounded-xl px-4 py-3 text-base placeholder:text-muted-foreground"
        />
      </div>

      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-foreground">
        <input
          type="checkbox"
          name="consent"
          value="yes"
          required
          className="mt-0.5 size-5 flex-none cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        />
        <span>{m.consent}</span>
      </label>

      <div className="flex flex-col gap-2">
        {/* Never `disabled` (0327): it only looks inactive until the box is ticked; the browser's
            required check and the route's no_consent stay the guard. */}
        <button type="submit" className={`checkout-submit ${OFFSET_CTA_CLASS} w-full justify-center`}>
          {perOffer((o) => `${m.payPrefix}${price(o)}`)}
        </button>
        <p className="checkout-tick-hint text-center text-sm text-muted-foreground">{m.tickHint}</p>
      </div>

      <div className="flex flex-col items-center gap-2.5 text-center">
        <div className="flex flex-wrap justify-center gap-1.5">
          {m.methodChips.map((chip) => (
            <span key={chip} className={CHIP_CLASS}>
              {chip}
            </span>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" className="mr-1 inline-block size-3.5 -translate-y-px align-middle">
            <rect x="3" y="7" width="10" height="7" rx="2" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
          </svg>
          {m.trust}
        </p>
        {inAppBrowser && <p className="text-xs text-brand-text">{m.inAppNotice}</p>}
      </div>
    </form>
  );
}
