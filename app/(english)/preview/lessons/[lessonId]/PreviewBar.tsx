"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CloudUpload, Eye } from "lucide-react";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_READING_FRAME_CLASS } from "@/app/components/lesson-player/columnLayout";
import { SUBMIT_BUTTON_CLASS } from "@/app/components/lesson-player/practice/practiceClasses";

/**
 * docs/decisions/0276 — the one strip of Studio on the author's preview: what
 * this page is, the way back to the editor, and "Publish this version" for
 * exactly the version on screen (AUTH-005's rule: a newer draft makes the
 * publish call come back 409, migration 045, shown as the stale notice).
 *
 * It sits above the lesson band and is not sticky, so the lesson's own sticky
 * strip behaves as a learner's does. English, like Studio. No Studio imports
 * (no WriteArea, no sonner): the English root layout has no Toaster, so every
 * outcome is a line in this bar. A lapsed seat (TCH-008) gets the button
 * disabled with the reason; the publish RPC refuses it regardless.
 */
export function PreviewBar({
  courseId,
  lessonId,
  versionId,
  alreadyPublished,
  lock,
}: {
  courseId: string;
  lessonId: string;
  versionId: string;
  /** This exact version is the lesson's published one. */
  alreadyPublished: boolean;
  lock: { locked: boolean; reason: string };
}) {
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(alreadyPublished);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    setPublishing(true);
    setStale(false);
    setError(null);
    try {
      const res = await fetch(`/api/admin/courses/${courseId}/lessons/${lessonId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersionId: versionId }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 409) {
        setStale(true);
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "Could not publish.");
        return;
      }
      setPublished(true);
    } catch {
      setError("Could not publish. Check your connection and try again.");
    } finally {
      setPublishing(false);
    }
  }

  const label = published ? "Published" : publishing ? "Publishing…" : "Publish this version";

  return (
    <div className="border-b-2 border-ink bg-card">
      <div className={`${LESSON_READING_FRAME_CLASS} flex flex-col gap-3 py-3`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Eye className="size-4 flex-none text-brand-text" aria-hidden="true" />
              Preview: what a visitor sees
            </p>
            <p className="text-xs text-muted-foreground">Nothing you do here is saved.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/studio/courses/${courseId}/lessons/${lessonId}`}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm font-semibold text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to editor
            </Link>
            <button
              type="button"
              onClick={publish}
              disabled={publishing || published || lock.locked}
              title={lock.locked ? lock.reason : undefined}
              className={`${SUBMIT_BUTTON_CLASS} gap-1.5`}
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              {label}
            </button>
          </div>
        </div>
        <div aria-live="polite" className="empty:hidden">
          {published && !alreadyPublished && (
            <p className="text-sm text-success">Published. Learners now get this version.</p>
          )}
          {lock.locked && !published && <p className="text-sm text-muted-foreground">{lock.reason}</p>}
          {error && (
            <p className="rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2 text-sm text-destructive-text">{error}</p>
          )}
          {stale && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive-border bg-destructive-subtle px-3 py-2 text-sm text-destructive-text">
              <span>A newer draft was saved since this preview opened. Preview it from the editor before publishing.</span>
              <Link
                href={`/studio/courses/${courseId}/lessons/${lessonId}`}
                className="inline-flex min-h-11 flex-none items-center rounded-lg border border-destructive-border px-3 text-xs font-medium hover:bg-destructive-subtle-hover"
              >
                Back to editor
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
