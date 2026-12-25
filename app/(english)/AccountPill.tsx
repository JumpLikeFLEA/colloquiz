import { UserRound } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { accountInitial } from "@/lib/accountInitial";
import { accountWho } from "@/lib/accountWho";
import type { SignedInAccount } from "@/lib/signedInAccount";
import { accountCopy } from "./accountCopy";

/**
 * The signed-in learner's way into the personal area (SHELL-040,
 * docs/decisions/0252; changed by 0362): a pill with the account's initial and
 * the label "My learning" / «Моё обучение», on every English page that has a
 * signed-in learner.
 *
 * - A learner's pill is a plain `<a href="/my">`.
 * - An editor's pill (`isEditor`) is a native `<details>` (the 0086 precedent,
 *   zero client JS) holding two links, "My learning" to /my and "Studio" to
 *   /studio, a plain `<a>` (another root layout, 0109). The Studio row left /my.
 * - Below `sm` only the circle shows; the accessible name keeps the label
 *   (0362, superseding 0252's never-hidden label).
 *
 * Zero client JS: a Server Component. Not next/link: nothing here needs a soft
 * navigation.
 *
 * - The initial is the email's (else the Telegram username's, SHELL-024);
 *   with neither, the person icon.
 * - The unread dot (TCH-004, docs/decisions/0151) stays on the circle while a
 *   teacher reply is unread. The accessible name is the label, plus "Unread
 *   messages: N" then; `title` keeps "Signed in as <who>".
 * - `current` (on /my itself) sets `aria-current="page"` on the link to /my.
 * - The frame is `min-h-11`, 44px like the bar's other items.
 */
const PILL_CLASS =
  "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border-2 border-ink bg-card p-0.5 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand sm:pr-3";
const MENU_LINK_CLASS =
  "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand";

export function AccountPill({
  account,
  lang,
  current = false,
}: {
  account: SignedInAccount;
  lang: SurfaceLang;
  current?: boolean;
}) {
  const { email, username, unreadMessages: unread } = account;
  const a = accountCopy[lang];
  const who = accountWho({ email, username });
  const initial = accountInitial(email ?? username);
  const name = unread > 0 ? `${a.label}. ${a.unreadLabel} ${unread}` : a.label;
  const title = who ? `${a.signedInAs} ${who}` : a.signedIn;

  const face = (
    <>
      <span aria-hidden="true" className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
        {initial ?? <UserRound className="size-4" />}
        {unread > 0 && (
          <span
            data-unread-dot
            className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-destructive ring-2 ring-card"
          />
        )}
      </span>
      <span aria-hidden="true" className="hidden sm:inline">
        {a.label}
      </span>
    </>
  );

  if (!account.isEditor) {
    return (
      <a href="/my" aria-label={name} aria-current={current ? "page" : undefined} title={title} className={PILL_CLASS}>
        {face}
      </a>
    );
  }

  // The open menu's `::before` covers the page, so a tap outside closes it (the 0086 menu's trick).
  return (
    <details className="group relative z-30" data-account-menu>
      <summary
        aria-label={name}
        title={title}
        className={`${PILL_CLASS} cursor-pointer list-none group-open:before:fixed group-open:before:inset-0 group-open:before:cursor-default group-open:before:content-[''] [&::-webkit-details-marker]:hidden`}
      >
        {face}
      </summary>
      <div className="absolute right-0 top-full z-10 mt-2 flex w-52 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-xl border-2 border-ink bg-card p-1.5 shadow-offset">
        <a href="/my" aria-current={current ? "page" : undefined} className={MENU_LINK_CLASS}>
          {a.label}
        </a>
        {/* Studio is another root layout (0109): a full load either way. The rule reads Studio's
            @crumbs slot catch-all (0259) as a page of this app; the plain <a> is deliberate. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/studio" className={MENU_LINK_CLASS}>
          {a.studio}
        </a>
      </div>
    </details>
  );
}
