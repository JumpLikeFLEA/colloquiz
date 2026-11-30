"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { WriteArea } from "@/app/(studio)/studio/StudioWriteLock";
import { topicOptionLabel, type TopicOption } from "@/lib/topics/courseTopics";
import { postJson } from "./postJson";

// AUTH-028 (docs/decisions/0274) — the course's topics. One checkbox per active topic;
// whoever can edit the course may change them. Saving replaces the links to active topics
// and never touches links to retired ones (_apply_course_topics, 116), which are listed
// read-only below. The SQL decides who may save; a refusal is toasted.
export function CourseTopicsSection({
  courseId,
  active,
  retiredLinked,
  canManage,
}: {
  courseId: string;
  active: { topic: TopicOption; checked: boolean }[];
  retiredLinked: TopicOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const saved = active.filter((a) => a.checked).map((a) => a.topic.code);
  const [picked, setPicked] = useState<string[]>(saved);
  const [busy, setBusy] = useState(false);

  const dirty = picked.length !== saved.length || picked.some((c) => !saved.includes(c));

  function toggle(code: string, on: boolean) {
    setPicked((p) => (on ? [...p, code] : p.filter((c) => c !== code)));
  }

  async function save() {
    setBusy(true);
    try {
      await postJson("/api/studio/course-topics", { courseId, codes: picked });
      toast.success("Topics saved.");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the topics.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 space-y-3 rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold text-foreground">Topics</h2>
      {active.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {canManage
            ? "There are no topics yet. Add some on the Topics page."
            : "There are no topics yet. An admin, or an author with the Topics switch on their seat, can add them."}
        </p>
      ) : (
        <WriteArea>
          <p className="mb-2 text-xs text-muted-foreground">
            Learners can filter the catalogue by topic. Tick as many as fit.
          </p>
          <ul className="space-y-1">
            {active.map(({ topic }) => (
              <li key={topic.code}>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm hover:bg-accent">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-brand"
                    checked={picked.includes(topic.code)}
                    onChange={(e) => toggle(topic.code, e.target.checked)}
                  />
                  <span className="min-w-0 break-words">{topicOptionLabel(topic)}</span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={save}
            disabled={busy || !dirty}
            className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-brand px-4 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save topics"}
          </button>
        </WriteArea>
      )}
      {retiredLinked.length > 0 && (
        <p className="break-words text-xs text-muted-foreground">
          Also tagged with retired topics: {retiredLinked.map(topicOptionLabel).join(", ")}
        </p>
      )}
    </section>
  );
}
