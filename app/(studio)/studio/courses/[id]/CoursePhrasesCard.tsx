import type { CoursePhrase } from "@/lib/coursePhrases/phrases";

// docs/decisions/0279 — the course's signature phrases, read-only. They are written by the
// course import (a session's course file, or the in-app import's plan), never typed here, so
// the card only shows what the home page's dinosaur will say for this course. Server
// Component, no controls.
export function CoursePhrasesCard({ phrases }: { phrases: CoursePhrase[] }) {
  return (
    <section className="mt-8 space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold text-foreground">Signature phrases</h2>
      <p className="text-xs text-muted-foreground">
        What the little dinosaur on the home page says for this course, each line linking here. They are written when
        the course is imported, not edited here.
      </p>
      {phrases.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          None yet, so the course doesn&apos;t appear in the dinosaur block. Ask the site admin to add them.
        </p>
      ) : (
        <ol className="space-y-2">
          {phrases.map((p) => (
            <li key={p.position} className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-border p-3 sm:flex-row sm:items-baseline sm:gap-3">
              <span className="min-w-0 break-words text-sm text-foreground">
                <span className="mr-1.5 tabular-nums text-muted-foreground">{p.position}.</span>
                {p.text}
              </span>
              {p.chipLabel && p.chipLabel !== p.text && (
                <span className="min-w-0 break-words text-xs text-muted-foreground sm:ml-auto sm:shrink-0">
                  Chip: {p.chipLabel}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
