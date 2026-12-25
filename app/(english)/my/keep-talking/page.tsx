import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { voiceCopy } from "@/lib/alliengll/voiceCopy";
import { voiceCopyRu } from "@/lib/alliengll/voiceCopyRu";
import { failSoft } from "@/lib/failSoft";
import { keepTalkingCopy } from "@/lib/keepTalking/copy";
import { KT_QUESTIONS } from "@/lib/keepTalking/questions";
import { getBonusWords, getKeepTalkingAccess } from "@/lib/keepTalking/server";
import { KEEP_TALKING_PATH } from "../KeepTalking";
import { MyBackLink, MyHeader } from "../MyHeader";
import { myCopy } from "../myCopy";
import { quizCopy } from "../quiz/quizCopy";
import { DoorsSky } from "../quiz/doors/DoorsSky";
import { HERO_ENTER_CLASS, OUTLINE_CTA_CLASS, PAPER_PILL_HIGHLIGHT_CLASS } from "../../surfaceClasses";
import { KeepTalkingPlayer } from "./KeepTalkingPlayer";

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  // Absolute: the copy's title already names Floyd, so the layout's "· Floyd" template is skipped.
  return { title: { absolute: keepTalkingCopy[lang].metaTitle }, robots: { index: false } };
}

/** One column at every width, as Dino Doors (0357): the scene is 2:1 from 641px. */
const KT_COLUMN_CLASS = "mx-auto max-w-5xl px-4";

/**
 * Keep Talking (docs/decisions/0366): the speaking game. A learner picks a level, spins a random
 * question, thinks for up to 15 seconds and talks for up to 90 while a jetpack dino flies and its
 * rainbow follows their voice. Nothing leaves the device in this run: the takes live in the
 * browser's memory, and the used questions and the level in localStorage.
 *
 * Open for a learner with a live grant or run enrolment on a published course (getKeepTalkingAccess, the
 * same read /my's block makes); everyone else signed in gets the locked line and the catalogue.
 * Signed out: proxy.ts sends `/my/…` to /login?next=…; the redirect below is the same rule for a
 * session that lapses in between.
 *
 * The 250 questions and the bonus words reach the player as props, and the sky is a Server
 * Component passed in, so no client chunk carries the list or the sky's markup.
 */
export default async function KeepTalkingPage() {
  const [access, cookieStore] = await Promise.all([getKeepTalkingAccess(), cookies()]);
  if (!access) redirect(`/login?${new URLSearchParams({ next: KEEP_TALKING_PATH }).toString()}`);

  const lang = parseSurfaceLang(cookieStore.get(SURFACE_LANG_COOKIE)?.value);
  const k = keepTalkingCopy[lang];
  // A courtesy: with no words the block is hidden. Read only for a learner who can play.
  const words = access.open ? await failSoft("keep-talking: my_vocabulary failed", () => getBonusWords(), [] as string[]) : [];

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${KT_COLUMN_CLASS} relative flex flex-col gap-8 pb-4 pt-5 lg:pt-6`}>
          <MyHeader lang={lang} />
          <MyBackLink href="/my" label={quizCopy[lang].backToMy} />
          <div className={`${HERO_ENTER_CLASS} flex flex-col items-start gap-3`}>
            <span className={PAPER_PILL_HIGHLIGHT_CLASS}>{k.pill}</span>
            <h1 lang="en" className="text-balance font-display text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">
              Keep Talking
            </h1>
            <p className="max-w-3xl text-base text-muted-foreground sm:text-lg">{access.open ? k.intro : k.introLocked}</p>
          </div>
        </div>
      </section>

      <div className={`${KT_COLUMN_CLASS} flex w-full flex-col gap-6 pb-12 pt-2 sm:pb-16`}>
        {access.open ? (
          <KeepTalkingPlayer
            userId={access.userId}
            questions={KT_QUESTIONS}
            words={words}
            courseLevel={access.courseLevel}
            lang={lang}
            text={k}
            unsupported={(lang === "ru" ? voiceCopyRu : voiceCopy).unsupported}
            sky={<DoorsSky />}
          />
        ) : (
          <div data-kt="locked" className="flex flex-col items-start gap-4">
            <p className="text-base font-semibold text-foreground sm:text-lg">{k.locked}</p>
            <Link href="/courses" className={OUTLINE_CTA_CLASS}>
              {myCopy[lang].chooseCourse}
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
