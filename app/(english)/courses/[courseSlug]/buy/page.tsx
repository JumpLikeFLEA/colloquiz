import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getPublicCourse } from "@/lib/coursePage";
import { courseTotals, firstOpenLesson } from "@/lib/coursePageProgress";
import { isInAppBrowser } from "@/lib/inAppBrowser";
import { buyPath, formatPrice, parseCheckoutError, purchasePath } from "@/lib/payments/checkout";
import { getActiveOffers, getMyPendingOrderId, paymentsOn } from "@/lib/payments/checkoutServer";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../../AccountPill";
import { BandTopBar } from "../../../BandTopBar";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_LINK_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../../surfaceClasses";
import { checkoutCopy } from "../checkoutCopy";

const ROW_CLASS =
  "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 border-ink bg-card p-4 text-left text-base font-medium text-foreground transition-colors hover:bg-muted has-[:checked]:bg-brand-subtle has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-paper";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: checkoutCopy[lang].buy.metaTitle, robots: { index: false } };
}

/**
 * The checkout page (PAY-006, docs/decisions/0317): /courses/[courseSlug]/buy. A Server
 * Component with no client JS of its own; the form is a plain POST to
 * /api/payments/lava/checkout, which makes the order and the lava invoice and sends the buyer
 * to lava. The pass page's layout (0307): the grid paper, one panel, EN/RU from the saved
 * choice with no toggle.
 *
 *   PAYMENTS_MODE off, no such course, a cohort course, no active offer -> 404
 *   signed out                       -> /login with `next` = here (no anonymous checkout)
 *   every lesson already open        -> "already open" and the course's first lesson
 *   a pending order for this course  -> that order's return page (0315 Decision 4)
 *   otherwise                        -> the form: currency, receipt email, consent, submit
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
  const error = parseCheckoutError(typeof sp.error === "string" ? sp.error : undefined);

  return (
    <main className="grid-paper flex flex-1 flex-col" data-checkout-state={closed ? (pendingId ? "pending" : "open") : "form"}>
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.buy.eyebrow}</span>
            <h1 className="text-balance break-words font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              {closed ? closed.title : course.title}
            </h1>
            {!closed && <p className="max-w-xl text-base text-muted-foreground">{m.buy.lead}</p>}
          </div>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col gap-4 pb-10 pt-4 sm:pb-12`}>
        {closed ? (
          <section className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}>
            <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{closed.body}</p>
            <Link href={closed.href} className={OFFSET_CTA_CLASS}>
              {closed.cta}
            </Link>
            <Link href={coursePath} className={PAPER_LINK_CLASS}>
              {m.backToCourse}
            </Link>
          </section>
        ) : (
          <BuyForm
            lang={lang}
            courseSlug={courseSlug}
            offers={offers}
            email={signedIn.email}
            error={error}
            inAppBrowser={isInAppBrowser(headerStore.get("user-agent"))}
          />
        )}
      </div>
    </main>
  );
}

function BuyForm({
  lang,
  courseSlug,
  offers,
  email,
  error,
  inAppBrowser,
}: {
  lang: SurfaceLang;
  courseSlug: string;
  offers: { currency: "EUR" | "USD"; amountMinor: number }[];
  email: string | null;
  error: ReturnType<typeof parseCheckoutError>;
  inAppBrowser: boolean;
}) {
  const m = checkoutCopy[lang].buy;
  return (
    <form
      action="/api/payments/lava/checkout"
      method="post"
      className={`${PAPER_PANEL_CLASS} flex flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8`}
    >
      <input type="hidden" name="course" value={courseSlug} />
      {error && (
        <p role="alert" className="rounded-xl border border-destructive-border bg-destructive-subtle px-4 py-3 text-sm font-medium text-destructive-text">
          {m.errors[error]}
        </p>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lg font-bold text-foreground">{m.currencyLegend}</legend>
        {offers.map((offer, i) => (
          <label key={offer.currency} className={ROW_CLASS}>
            <input
              type="radio"
              name="currency"
              value={offer.currency}
              defaultChecked={i === 0}
              required
              className="size-6 flex-none cursor-pointer accent-brand outline-none"
            />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="font-display text-xl font-extrabold">{formatPrice(offer.amountMinor, offer.currency, lang)}</span>
              <span className="text-sm text-muted-foreground">{m.methods}</span>
            </span>
          </label>
        ))}
        <p className="text-sm text-muted-foreground">{m.russianCards}</p>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="checkout-email" className="text-sm font-medium text-foreground">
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
          aria-describedby="checkout-email-hint"
          className="paper-input w-full rounded-xl px-4 py-3 text-base placeholder:text-muted-foreground"
        />
        <p id="checkout-email-hint" className="text-xs text-muted-foreground">
          {m.emailHint}
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
        <input type="checkbox" name="consent" value="yes" required className="mt-0.5 size-5 flex-none cursor-pointer accent-brand" />
        <span>{m.consent}</span>
      </label>

      <div className="flex flex-col items-start gap-3">
        <button type="submit" className={OFFSET_CTA_CLASS}>
          {m.submit}
        </button>
        <p className="text-xs text-muted-foreground">{m.provider}</p>
        {inAppBrowser && <p className="text-xs text-brand-text">{m.inAppNotice}</p>}
      </div>

      <Link href={`/courses/${courseSlug}`} className={`${OUTLINE_CTA_CLASS} self-start`}>
        {checkoutCopy[lang].backToCourse}
      </Link>
    </form>
  );
}
