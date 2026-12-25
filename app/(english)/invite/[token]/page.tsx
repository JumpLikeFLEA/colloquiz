import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { parseSurfaceLang, SURFACE_LANG_COOKIE, type SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { invitePath, type InvitePreview } from "@/lib/runInvites";
import { getInvitePreview } from "@/lib/runInvitesServer";
// Direct paths, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../../AccountPill";
import { SignOutLine } from "../../SignOutLine";
import { BandTopBar } from "../../BandTopBar";
import { LinkStatementCard } from "../../LinkStatementCard";
import { LanguageToggle } from "../../LanguageToggle";
import { LANGUAGE_LABEL } from "../../languageLabel";
import {
  HERO_ENTER_CLASS,
  OFFSET_CTA_CLASS,
  OUTLINE_CTA_CLASS,
  PAPER_PANEL_CLASS,
  PAPER_PILL_CLASS,
  PAPER_PILL_HIGHLIGHT_CLASS,
} from "../../surfaceClasses";
import { inviteCopy, inviteMeta, type InviteCopy } from "./inviteCopy";

// The title and description a link preview shows (docs/decisions/0137).
// The same for every state but not_found, for the reason the share card is
// (./opengraph-image.tsx): the preview is cached per URL. English whatever the saved choice
// (docs/decisions/0363, the /completed precedent).
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const preview = await getInvitePreview(token);
  if (preview.state === "not_found") return { title: inviteMeta.metaTitle };
  return {
    title: inviteMeta.metaTitleFor(preview.courseTitle),
    description: inviteMeta.metaDescriptionFor(preview.courseTitle),
  };
}

/**
 * COH-003 (docs/decisions/0107) — where an invite link lands. In the saved
 * EN/RU choice, with the switch in its top bar (docs/decisions/0363; English
 * only before). Every state comes from `run_invite_preview` (059); this page only
 * picks the copy and the one action that state allows:
 *
 *   pending, signed out          → sign in / create an account, `next` = here
 *                                  (every sign-in path returns, ANON-016)
 *   pending, signed in           → "Join the course": a form POST to
 *                                  /api/invites/claim, which 303s to the
 *                                  course page. A button, not a claim on GET,
 *                                  so a link preview can't spend the invite
 *                                  and the learner sees which account joins
 *   pending, already in the run  → link to the course; the invite stays unspent
 *   claimed_by_you               → link to the course
 *   used / expired / revoked     → a page each, with what to do next
 *   not_found                    → a page, with a way home
 *
 * The contact label is never shown here: the preview never returns it.
 * A Server Component whose only client JS of its own is the top bar's EN/RU
 * toggle (0363); beyond it, the layout's and `next/link`'s.
 */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [preview, signedIn, cookieStore] = await Promise.all([getInvitePreview(token), getSignedInAccount(), cookies()]);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const m = inviteCopy[lang];
  const here = invitePath(token);

  return (
    // The Alina Cher grid paper (SHELL-033, docs/decisions/0192), as the lesson page's own states.
    <main className="grid-paper flex flex-1 flex-col" data-invite-state={preview.state}>
      <section>
        <div className={`${LESSON_READING_FRAME_CLASS} relative flex flex-col gap-8 pb-8 pt-5 sm:pb-10 lg:pt-6`}>
          <BandTopBar
            toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
            account={signedIn && <AccountPill account={signedIn} lang={lang} />}
          />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{m.eyebrow}</span>
            {preview.state === "not_found" ? (
              <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
                {m.notFound.title}
              </h1>
            ) : (
              <>
                <h1 className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
                  {preview.courseTitle}
                </h1>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {preview.runTitle && <span className={PAPER_PILL_CLASS}>{preview.runTitle}</span>}
                  <span className={PAPER_PILL_CLASS}>{m.tier[preview.tier]}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <div className={`${LESSON_READING_FRAME_CLASS} pb-10 pt-4 sm:pb-12`}>
        <section className={`${PAPER_PANEL_CLASS} flex flex-col items-center gap-4 px-6 py-10 text-center`}>
          <InviteState preview={preview} signedIn={signedIn} token={token} here={here} m={m} lang={lang} />
        </section>
      </div>
    </main>
  );
}

function InviteState({
  preview,
  signedIn,
  token,
  here,
  m,
  lang,
}: {
  preview: InvitePreview;
  signedIn: { email: string | null } | null;
  token: string;
  here: string;
  m: InviteCopy;
  lang: SurfaceLang;
}) {
  if (preview.state === "not_found") {
    return (
      <>
        <Body>{m.notFound.body}</Body>
        <Link href="/" className={OUTLINE_CTA_CLASS}>
          {m.home}
        </Link>
      </>
    );
  }

  const courseLink = (
    <Link href={`/courses/${preview.courseSlug}`} className={OUTLINE_CTA_CLASS}>
      {m.goToCourse}
    </Link>
  );

  if (preview.state === "pending") {
    if (!signedIn) {
      return (
        <>
          <Title>{m.pending.title}</Title>
          {preview.teacherName && <LinkStatementCard lang={lang} teacherName={preview.teacherName} />}
          <Body>{m.pending.signedOutBody}</Body>
          <Link href={`/login?${new URLSearchParams({ next: here }).toString()}`} className={OFFSET_CTA_CLASS}>
            {m.pending.signedOutCta}
          </Link>
        </>
      );
    }
    if (preview.alreadyEnrolled) {
      return (
        <>
          <Title>{m.alreadyEnrolled.title}</Title>
          <Body>{m.alreadyEnrolled.body}</Body>
          {courseLink}
        </>
      );
    }
    return (
      <>
        <Title>{m.pending.title}</Title>
        {/* TCH-001: claiming also links the learner to the invite's creator
            (076), so the statement is shown before the button that does it. */}
        {preview.teacherName && <LinkStatementCard lang={lang} teacherName={preview.teacherName} />}
        <Body>
          {signedIn.email ? (
            <>
              {m.pending.joiningAs} <span className="font-medium text-foreground">{signedIn.email}</span>.
            </>
          ) : (
            m.pending.joiningSignedIn
          )}
        </Body>
        <form action="/api/invites/claim" method="post">
          <input type="hidden" name="token" value={token} />
          <button type="submit" className={OFFSET_CTA_CLASS}>
            {m.pending.join}
          </button>
        </form>
        <SignOutLine copy={m.pending.otherAccount} next={here} />
      </>
    );
  }

  const copy = {
    claimed_by_you: m.claimedByYou,
    used: m.used,
    expired: m.expired,
    revoked: m.revoked,
  }[preview.state];

  return (
    <>
      <Title>{copy.title}</Title>
      <Body>{copy.body}</Body>
      {preview.state === "claimed_by_you" ? (
        courseLink
      ) : (
        <Link href="/" className={OUTLINE_CTA_CLASS}>
          {m.home}
        </Link>
      )}
    </>
  );
}

function Title({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display text-lg font-extrabold text-foreground">{children}</h2>;
}

function Body({ children }: { children: React.ReactNode }) {
  return <p className="max-w-sm text-sm text-muted-foreground sm:text-base">{children}</p>;
}
