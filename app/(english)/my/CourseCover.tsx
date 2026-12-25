import { PlainImage } from "@/app/components/PlainImage";
import type { HomeCourse } from "@/lib/learnerHome";

/**
 * A course's cover on /my (docs/decisions/0362), filling a 4:3 frame the caller sizes: the course's
 * image, else CourseCard's grid-paper level tile (0165). Decorative: the course title is beside it.
 */
export function CourseCover({ course, sizes }: { course: Pick<HomeCourse, "coverImageUrl" | "level">; sizes: string }) {
  return (
    <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-ink bg-muted">
      {course.coverImageUrl ? (
        <PlainImage src={course.coverImageUrl} alt="" fill className="object-cover" sizes={sizes} />
      ) : (
        <span aria-hidden="true" className="grid-paper flex h-full items-center justify-center bg-brand-subtle">
          <span className="font-display text-2xl font-extrabold tracking-tight text-brand-text">{course.level}</span>
        </span>
      )}
    </span>
  );
}
