import Link from "next/link";
import { ArrowLeft, Eye } from "lucide-react";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";

/**
 * AUTH-029 (docs/decisions/0324) — the one strip of Studio on the Visitor
 * view: what this page is, the lesson's access level, and the way back to the
 * course in Studio. PreviewBar's frame (0276) without its publish button, so
 * a Server Component with nothing to hydrate. No Studio imports.
 */
export function VisitorBar({ courseId, accessLabel }: { courseId: string; accessLabel: string }) {
  return (
    <div className="border-b-2 border-ink bg-card">
      <div className={`${LESSON_READING_FRAME_CLASS} flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3`}>
        <div className="flex min-w-0 flex-col">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <Eye className="size-4 flex-none text-brand-text" aria-hidden="true" />
            Visitor view: what a visitor who isn&rsquo;t signed in sees
          </p>
          <p className="text-xs text-muted-foreground">{accessLabel}. Read the way the lesson page reads it for them.</p>
        </div>
        <Link
          href={`/studio/courses/${courseId}`}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to course in Studio
        </Link>
      </div>
    </div>
  );
}
