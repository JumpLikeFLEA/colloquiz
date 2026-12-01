import type { ReactNode } from "react";
import type { CatalogueCourse } from "@/lib/courseCatalogue";
import type { PoolPhrase } from "@/lib/coursePhrases/pool";
import { MAX_CHIPS } from "@/lib/coursePhrases/pool";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import { CourseCard } from "./CourseCard";
import { DinoStage } from "./DinoStage";
import { DinoTalker } from "./DinoTalker";
import { landingCopy } from "./landingCopy";

/**
 * The landing's courses block below its heading (docs/decisions/0277): phrase chips, then a
 * stage where the small dino says a phrase and the card of the course that teaches it. Laid out
 * after the owner's prototype (`docs/design/alina-cher/Main.dc.html`): the dino stands on a dashed
 * ground line with a crossed-out "uhh… um" beside it, the bubble rises from its mouth, a
 * hand-written line points at the card. From `lg` the three sit in one row; below it they stack
 * (dino, line, card) and the arrow points down.
 *
 * A Server Component, rendered once per language by page.tsx and picked by the client
 * `LandingContent` (the `account` pattern, 0086). It hands the client `DinoStage` the phrases in
 * today's order (computed once in page.tsx, so the first phrase is in the HTML and the browser
 * never re-derives the order), the dinosaur's SVG and one server-rendered `CourseCard` per course
 * in the rotation, so none of that markup is client code. The rotation, the chips and the "Next
 * phrase" button are `DinoStage` (step 6).
 */
export function CoursesStage({
  lang,
  rotation,
  courses,
}: {
  lang: SurfaceLang;
  rotation: PoolPhrase[];
  courses: CatalogueCourse[];
}) {
  const t = landingCopy[lang].stage;
  const bySlug = new Map(courses.map((c) => [c.slug, c]));
  const phrases = rotation.filter((p) => bySlug.has(p.courseSlug));
  if (phrases.length === 0) return null;

  const cards: Record<string, ReactNode> = {};
  for (const p of phrases) {
    const course = bySlug.get(p.courseSlug);
    if (course && !cards[course.slug]) cards[course.slug] = <CourseCard course={course} lang={lang} />;
  }

  return (
    <DinoStage
      phrases={phrases.map(({ id, text, chip, courseSlug }) => ({ id, text, chip, courseSlug }))}
      chipCount={Math.min(MAX_CHIPS, phrases.length)}
      cards={cards}
      dino={<DinoTalker />}
      labels={{
        chips: t.chipsLabel,
        next: t.next,
        hint: t.hint,
        pause: t.pause,
        play: t.play,
        um: landingCopy[lang].comic.um,
        before: t.before,
        teaches: t.teaches,
        secret: t.secret,
      }}
    />
  );
}
