import type { Metadata } from "next";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getPublicCourse } from "@/lib/coursePage";
import { courseTotals, firstOpenLesson } from "@/lib/coursePageProgress";
import { isInAppBrowser } from "@/lib/inAppBrowser";
import { pluralize } from "@/lib/pluralCategory";
import { buyPath, parseCheckoutError, purchasePath } from "@/lib/payments/checkout";
import { getActiveOffers, getMyPendingOrderId, isMyAccountDeleted, paymentsOn } from "@/lib/payments/checkoutServer";
import { initialCurrency, preferredCurrency } from "@/lib/payments/preferredCurrency";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { PlainImage } from "@/app/components/PlainImage";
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
import { BuyForm } from "../BuyForm";
import { checkoutCopy } from "../checkoutCopy";

/** The form state's frame: the reading column on a phone, two columns from lg (VIS-008, 0327). */
const FORM_FRAME_CLASS = "mx-auto w-full max-w-xl px-4 lg:max-w-5xl";


export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: checkoutCopy[lang].buy.metaTitle, robots: { index: false } };
}

/**
 * The checkout page (PAY-006, docs/decisions/0317; redesigned by VIS-008, 0327):
 * /courses/[courseSlug]/buy. A Server Component with no client JS of its own; the form is a
 * plain POST to /api/payments/lava/checkout, which makes the order and the lava invoice and
 * sends the buyer to lava. EN/RU from the saved choice, with the top bar's toggle (0363); the
 * radios and the consent box are uncontrolled, so the switch's re-render keeps what was picked.
 *
 *   PAYMENTS_MODE off, no such course, a cohort course, no active offer -> 404
 *   signed out                       -> /login with `next` = here (no anonymous checkout)
 *   every lesson already open        -> "already open" and the course's first lesson
 *   a pending order for this course  -> that order's return page (0315 Decision 4)
 *   ?error=account_deleted, and the account's profile is deleted (or unreadable)
 *                                    -> "this account was deleted", a sign-out button and no
 *                                       form: checkout would only refuse again (PAY-013)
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
  const error = parseCheckoutError(typeof sp.error === "string" ? sp.error : undefined);
  // Only a live account read as live ignores the code: a crafted link can't tell a buyer their
  // account is gone (PAY-013).
  const deleted = !totals.allOpen && !pendingId && error === "account_deleted" && (await isMyAccountDeleted()) !== false;
  const closed = totals.allOpen
    ? { ...m.buy.alreadyOpen, href: firstOpen ? `${coursePath}/${firstOpen.slug}` : coursePath, state: "open" }
    : pendingId
      ? { ...m.buy.pending, href: purchasePath(courseSlug, pendingId), state: "pending" }
      : deleted
        ? { ...m.buy.accountDeleted, href: null, state: "account_deleted" }
        : null;

  if (closed) {
    // Unchanged by VIS-008: the pass page's layout (0307), one panel with one action. A deleted
    // account's action is signing out (a plain POST, AccountSection's form), back to this page.
    return (
      <main className="grid-paper flex flex-1 flex-col" data-checkout-state={closed.state}>
        <section>
          <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
            <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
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
            {closed.href ? (
              <Link href={closed.href} className={OFFSET_CTA_CLASS}>
                {closed.cta}
              </Link>
            ) : (
              <form action="/auth/sign-out" method="post">
                <input type="hidden" name="next" value={buyPath(courseSlug)} />
                <button type="submit" className={OFFSET_CTA_CLASS}>
                  {closed.cta}
                </button>
              </form>
            )}
            <Link href={coursePath} className={PAPER_LINK_CLASS}>
              {m.backToCourse}
            </Link>
          </section>
        </div>
      </main>
    );
  }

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

  // PlainImage, not <Image>: next/image's srcset without its client JS (0327, 0328). Eager and
  // high priority: it is above the fold on a phone.
  const cover = (className: string, sizes: string) =>
    course.coverImageUrl ? (
      <div className={`relative aspect-video overflow-hidden rounded-xl border-2 border-ink bg-muted shadow-offset ${className}`}>
        <PlainImage src={course.coverImageUrl} alt="" fill sizes={sizes} loading="eager" fetchPriority="high" className="object-cover" />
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
        <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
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
            product={{ field: "course", slug: courseSlug }}
            offers={offers}
            checked={checked}
            email={signedIn.email}
            errorMessage={error && error !== "account_deleted" ? m.buy.errors[error] : null}
            inAppBrowser={isInAppBrowser(headerStore.get("user-agent"))}
          />
        </div>
      </div>
    </main>
  );
}
