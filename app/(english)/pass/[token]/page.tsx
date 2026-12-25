import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { passPath, type PassPreview } from "@/lib/accessPasses";
import { getPassPreview } from "@/lib/accessPassesServer";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { SignOutLine } from "../../SignOutLine";
import { BandTopBar } from "../../BandTopBar";
import { LanguageToggle } from "../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../languageLabel";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../surfaceClasses";
import { passCopy } from "./passCopy";

// A pass link is for one person: no indexing, and a title that does not depend
// on the link's state (a link preview is cached per URL, docs/decisions/0137).
export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  return { title: passCopy[lang].metaTitle, robots: { index: false } };
}

/**
 * Where a free-access link lands (docs/decisions/0307). Every state comes from
 * `access_pass_preview` (125); this page only picks the copy and the one
 * action that state allows, the invite and join pages' shape (0107, 0148):
 *
 *   pending, signed out        -> sign in with `next` = here
 *   pending, signed in         -> "Open all courses": a form POST to
 *                                 /api/access-passes/claim. A button, never a
 *                                 claim on GET, so a link preview can't spend
 *                                 the link and the person sees which account
 *   pending, already has one   -> the catalogue; the link stays unspent
 *   claimed_by_you             -> the catalogue
 *   used / expired / revoked / not_found -> what to do next
 *
 * The admin's note is never shown: the preview never returns it. A Server
 * Component with no client JS of its own but the top bar's EN/RU toggle (0363).
 */
export default async function PassPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [preview, signedIn, cookieStore] = await Promise.all([getPassPreview(token), getSignedInAccount(), cookies()]);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = passCopy[lang];
  const closed = preview.state === "pending" && !preview.alreadyHasPass ? null : closedState(preview.state, lang);

  return (
    <main className="grid-paper flex flex-1 flex-col" data-pass-state={preview.state}>
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar
            toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
            account={signedIn && <AccountPill account={signedIn} lang={lang} />}
          />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.eyebrow}</span>
            <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              {closed ? closed.title : m.heading}
            </h1>
          </div>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} pb-10 pt-4 sm:pb-12`}>
        <section className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}>
          {closed ? (
            <>
              <Body>{closed.body}</Body>
              <Link href={closed.href} className={OUTLINE_CTA_CLASS}>
                {closed.label}
              </Link>
            </>
          ) : (
            <Offer lang={lang} signedIn={signedIn} token={token} />
          )}
        </section>
      </div>
    </main>
  );
}

/** Every state but the offer: what it says and the one way on. */
function closedState(state: PassPreview["state"], lang: SurfaceLang) {
  const m = passCopy[lang];
  const toCourses = { href: "/courses", label: m.courses };
  const toHome = { href: "/", label: m.home };
  switch (state) {
    case "pending":
      return { ...m.alreadyHasPass, ...toCourses };
    case "claimed_by_you":
      return { ...m.claimedByYou, ...toCourses };
    case "used":
      return { ...m.used, ...toHome };
    case "expired":
      return { ...m.expired, ...toHome };
    case "revoked":
      return { ...m.revoked, ...toHome };
    case "not_found":
      return { ...m.notFound, ...toHome };
  }
}

function Offer({ lang, signedIn, token }: { lang: SurfaceLang; signedIn: { email: string | null } | null; token: string }) {
  const m = passCopy[lang];
  const here = passPath(token);
  if (!signedIn) {
    return (
      <>
        <Body>{m.body}</Body>
        <Body>{m.signedOutBody}</Body>
        <Link href={`/login?${new URLSearchParams({ next: here }).toString()}`} className={OFFSET_CTA_CLASS}>
          {m.signedOutCta}
        </Link>
      </>
    );
  }
  return (
    <>
      <Body>{m.body}</Body>
      <Body>
        {signedIn.email ? (
          <>
            {m.claimingAs} <span className="break-all font-medium text-foreground">{signedIn.email}</span>.
          </>
        ) : (
          m.claimingSignedIn
        )}
      </Body>
      <form action="/api/access-passes/claim" method="post">
        <input type="hidden" name="token" value={token} />
        <button type="submit" className={OFFSET_CTA_CLASS}>
          {m.claim}
        </button>
      </form>
      <SignOutLine copy={m.otherAccount} next={here} />
    </>
  );
}

function Body({ children }: { children: React.ReactNode }) {
  return <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{children}</p>;
}
