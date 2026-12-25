import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { getPublicCourse } from "@/lib/coursePage";
import { firstOpenLesson } from "@/lib/coursePageProgress";
import { buyPath, formatPrice, ORDER_ID_PATTERN, purchasePath, purchaseState } from "@/lib/payments/checkout";
import { getMyOrder } from "@/lib/payments/checkoutServer";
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
import { checkoutCopy } from "../checkoutCopy";

/** How often a pending order's page reloads itself (no client JS: a meta refresh). */
const PENDING_REFRESH_SECONDS = 5;

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: checkoutCopy[lang].purchase.metaTitle, robots: { index: false } };
}

/**
 * Where lava sends the buyer back (PAY-006, docs/decisions/0317):
 * /courses/[courseSlug]/purchase?order=<id>. The state is read from the buyer's OWN order row
 * (131's "buyer read" policy), never from anything lava put in the URL, so a hand-edited return
 * link shows nothing it shouldn't. A Server Component; its only client JS is the EN/RU toggle (0363).
 *
 *   paid (or partially refunded) -> "The course is open" and its first open lesson
 *   created / pending            -> "Waiting for confirmation"; the page reloads itself every
 *                                   few seconds (a meta refresh) until the webhook lands
 *   failed / cancelled           -> what happened and "Try again" (the buy page)
 *   refunded / charged back      -> access is closed
 *
 * Not gated on PAYMENTS_MODE: switching payments off must not strand a buyer who has paid.
 * Signed out: to /login with `next` = here. Someone else's order, a malformed id, or an order
 * for another course: 404.
 */
export default async function PurchasePage({
  params,
  searchParams,
}: {
  params: Promise<{ courseSlug: string }>;
  searchParams: Promise<{ order?: string | string[] }>;
}) {
  const [{ courseSlug }, sp] = await Promise.all([params, searchParams]);
  const orderId = typeof sp.order === "string" && ORDER_ID_PATTERN.test(sp.order) ? sp.order : null;
  if (!orderId) notFound();
  const [course, signedIn, cookieStore] = await Promise.all([getPublicCourse(courseSlug), getSignedInAccount(), cookies()]);
  if (course.state === "not_found") notFound();
  if (!signedIn) redirect(`/login?${new URLSearchParams({ next: purchasePath(courseSlug, orderId) }).toString()}`);
  const order = await getMyOrder(orderId);
  if (!order || order.courseId !== course.id) notFound();

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = checkoutCopy[lang];
  const state = purchaseState(order.status);
  const s = m.purchase.states[state];
  const coursePath = `/courses/${courseSlug}`;
  const firstOpen = firstOpenLesson(course.lessons);
  const href =
    state === "paid"
      ? firstOpen
        ? `${coursePath}/${firstOpen.slug}`
        : coursePath
      : state === "pending"
        ? purchasePath(courseSlug, orderId)
        : state === "failed"
          ? buyPath(courseSlug)
          : coursePath;

  return (
    <main className="grid-paper flex flex-1 flex-col" data-purchase-state={state}>
      {state === "pending" && <meta httpEquiv="refresh" content={String(PENDING_REFRESH_SECONDS)} />}
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />} account={<AccountPill account={signedIn} lang={lang} />} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.purchase.eyebrow}</span>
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
          <p className="max-w-full break-words font-display text-lg font-extrabold text-foreground">{course.title}</p>
          <p className="text-sm text-muted-foreground">
            {m.purchase.amount} {formatPrice(order.amountMinor, order.currency, lang, "short")}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{s.body}</p>
          <Link href={href} className={OFFSET_CTA_CLASS}>
            {s.cta}
          </Link>
          {state !== "reversed" && (
            <Link href={coursePath} className={PAPER_LINK_CLASS}>
              {m.backToCourse}
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
