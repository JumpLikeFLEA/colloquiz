import type { ReactNode } from "react";
import Link from "next/link";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { landingCopy } from "./landingCopy";
import { LanguageToggle } from "./LanguageToggle";

/**
 * Landing-page header: the Floyd logo, "Courses", the EN/RU toggle and the login link or the
 * account pill (SHELL-027, docs/decisions/0165). It sits on the paper ground, ink on grid. The
 * toggle is the shared `LanguageToggle` the course pages also carry (docs/decisions/0080,
 * extending the 2026-09-28 landing exception in docs/handoff.md, "Audience and language"), here
 * on the page ground.
 *
 * `logo` is `FloydLogo` in its full form, with the tagline under the name (VIS-012,
 * docs/decisions/0352, replacing the text wordmark and the separate tagline of 0351). page.tsx
 * renders it, since this header is client code and the logo needs none.
 *
 * The login link carries `next=/`: that is what marks /login as the English
 * entry point, so a signup there threads the funnel source (ANON-014,
 * docs/decisions/0085).
 *
 * Someone signed in sees this page only at `/?view=landing`
 * (docs/decisions/0308), and gets `account` (the server-rendered
 * `AccountPill`, SHELL-040, docs/decisions/0252) in the login link's place.
 *
 * Layout (SHELL-040, docs/decisions/0252; 0352): a two-column grid on a phone, the same signed in
 * and signed out. Row 1: the logo and the account slot (the pill, or "Log in"). Row 2, across
 * both columns and to the right: the toggle and "Courses". From `sm` one flex row: logo, Courses
 * (pushed right), toggle, account. The DOM order is the phone's; the `sm:order-*` classes and
 * `sm:contents` on row 2's group rebuild the row.
 */
export function LandingHeader({
  logo,
  lang,
  onSetLang,
  account,
}: {
  logo: ReactNode;
  lang: SurfaceLang;
  onSetLang: (lang: SurfaceLang) => void;
  account: ReactNode;
}) {
  const t = landingCopy[lang];

  return (
    <header className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 sm:flex sm:gap-x-1.5">
      <span className="flex sm:order-1">{logo}</span>
      <span className="flex justify-self-end sm:order-5">
        {account ?? (
          <Link
            href="/login?next=/"
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand"
          >
            {t.login}
          </Link>
        )}
      </span>
      <div className="col-span-2 flex items-center gap-1.5 justify-self-end sm:contents">
        <span className="sm:order-4 sm:ml-2.5">
          <LanguageToggle lang={lang} label={t.languageGroupLabel} onChange={onSetLang} />
        </span>
        {/* The catalogue's own page since 0277 (it was `#catalogue` on this page). */}
        <Link
          href="/courses"
          className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand sm:order-3 sm:ml-auto"
        >
          {t.navCourses}
        </Link>
      </div>
    </header>
  );
}
