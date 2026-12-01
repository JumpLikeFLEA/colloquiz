import type { Metadata } from "next";
import { cookies } from "next/headers";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getCatalogueTopics, getPublishedCourses } from "@/lib/publicCatalogue";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../AccountPill";
import { BandTopBar } from "../BandTopBar";
import { CatalogueBrowser } from "../CatalogueBrowser";
import { LanguageToggle } from "../LanguageToggle";
import { SectionHeading } from "../SectionHeading";
import { PAPER_EMPTY_BOX_CLASS } from "../surfaceClasses";
import { catalogueCopy } from "./catalogueCopy";

/**
 * The course catalogue at `/courses` (docs/decisions/0277): the filter chips and the course
 * cards that were the landing's "Courses" section (SHELL-041, 0275), moved here unchanged
 * when the landing's courses block became the talking dino. The selection is still the URL
 * (`?level=…&topic=…&price=…`), read by `CatalogueBrowser`. The page carries the shared
 * EN/RU toggle, like the course page (0080; extending it here was approved with the plan,
 * owner 2026-12-01), and reads the saved choice server-side so the first response is in it.
 * The landing redirects its own old filter links here (app/(english)/page.tsx).
 */
export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const t = catalogueCopy[lang];
  return { title: t.pageTitle, description: t.catalogueSubtitle };
}

export default async function CataloguePage() {
  const [courses, topics, signedIn, cookieStore] = await Promise.all([
    getPublishedCourses(),
    getCatalogueTopics(),
    getSignedInAccount(),
    cookies(),
  ]);
  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const t = catalogueCopy[lang];

  return (
    <main className="grid-paper flex-1">
      <div className={`${LESSON_HEADER_COLUMN_CLASS} flex w-full flex-col gap-8 pb-16 pt-5 sm:gap-10 lg:pb-24 lg:pt-6`}>
        <BandTopBar
          toggle={<LanguageToggle lang={lang} label={t.languageGroupLabel} />}
          account={signedIn && <AccountPill account={signedIn} lang={lang} />}
        />
        <section className="flex flex-col gap-6">
          <SectionHeading display as="h1" eyebrow={t.catalogueEyebrow} title={t.coursesHeading} subtitle={t.catalogueSubtitle} />
          {courses.length === 0 ? (
            <p className={`${PAPER_EMPTY_BOX_CLASS} p-6 text-center text-sm text-muted-foreground`}>{t.empty}</p>
          ) : (
            <CatalogueBrowser courses={courses} topics={topics} lang={lang} />
          )}
        </section>
      </div>
    </main>
  );
}
