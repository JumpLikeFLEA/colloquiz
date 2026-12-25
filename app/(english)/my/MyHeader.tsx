import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { wordmarkHref } from "@/lib/postSignInDest";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { AccountPill } from "../AccountPill";
import { FloydLogo } from "../FloydLogo";
import { LanguageToggle } from "../LanguageToggle";
import { myCopy } from "./myCopy";

/**
 * The one header of every My learning page (docs/decisions/0361, 0362): /my, the Notebook, the Quiz
 * hub and its four modes, Settings, Messages and a thread. It replaced the area's tab row (0251)
 * and the BandTopBar these pages used.
 *
 * The Floyd logo on the left (compact, as BandTopBar draws it); on the right, in order: "All
 * courses" (from `sm` up), the EN/RU switch, the pill, and a 44px round gear link to /my/settings,
 * named "Settings" / «Настройки», `aria-current="page"` on Settings. A link, never a popup. Every
 * control is 44px high and the bar stays one row at 360px (the pill is avatar-only below `sm`).
 *
 * The switch is the shared LanguageToggle: its Server Action re-renders this page in place, so a
 * Quiz mode keeps its client state (the players are keyed by filter and attempt, not language).
 *
 * Async because it reads the account (getSignedInAccount's cache() makes the page's own call free).
 */
export async function MyHeader({ lang, current }: { lang: SurfaceLang; current?: "my" | "settings" }) {
  const signedIn = await getSignedInAccount();
  const m = myCopy[lang];
  return (
    <header data-bar="my" className="flex items-center justify-between gap-2">
      <FloydLogo variant="compact" href={wordmarkHref(signedIn)} />
      <div className="flex items-center gap-1.5 sm:gap-2">
        <Link
          href="/courses"
          className="hidden min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand sm:inline-flex"
        >
          {m.allCourses}
        </Link>
        <LanguageToggle lang={lang} label={m.languageLabel} tall />
        {signedIn && <AccountPill account={signedIn} lang={lang} current={current === "my"} />}
        <Link
          href="/my/settings"
          prefetch={false}
          aria-label={m.settings}
          title={m.settings}
          aria-current={current === "settings" ? "page" : undefined}
          data-my-gear
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-card text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand aria-[current=page]:bg-highlight aria-[current=page]:text-highlight-foreground"
        >
          <Settings className="size-5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}

/** A page's way back, as a link under the header (0362): a Quiz mode's "← Quiz", a thread's "← Messages". */
export function MyBackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      prefetch={false}
      data-my-back
      className="-ml-3 inline-flex min-h-11 w-fit items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {label}
    </Link>
  );
}
