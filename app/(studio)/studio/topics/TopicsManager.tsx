"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ChevronDown, RotateCcw, Archive } from "lucide-react";
import { pluralize } from "@/lib/format";
import {
  TOPIC_LABEL_MAX,
  cleanTopicLabel,
  movedCodes,
  proposeTopicCode,
  topicDraftProblem,
  type TopicRow,
} from "@/lib/topics/admin";
import { postJson } from "@/app/(studio)/studio/courses/[id]/postJson";
import { WriteArea } from "@/app/(studio)/studio/StudioWriteLock";
import { CARD, ERROR_BOX, ICON_BUTTON, INPUT, LABEL, PILL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../studioClasses";

// AUTH-027 (docs/decisions/0273). Every write is one call to /api/studio/topics, which relays a
// SECURITY DEFINER RPC (116) that checks the grant and the seat again. Nothing here decides who
// may write; the page itself is only rendered for can_manage_topics().

async function send(body: Record<string, unknown>) {
  return postJson("/api/studio/topics", body);
}

export function TopicsManager({ topics }: { topics: TopicRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const active = topics.filter((t) => t.archivedAt === null).sort((a, b) => a.position - b.position);
  const retired = topics.filter((t) => t.archivedAt !== null).sort((a, b) => a.position - b.position);

  /** Runs one action: one request at a time, a toast for the outcome, a refresh on success. */
  async function act(body: Record<string, unknown>, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      await send(body);
      toast.success(done);
      router.refresh();
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the topic.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <WriteArea>
        <AddTopicForm busy={busy} onCreate={(d) => act({ action: "create", ...d }, "Topic added.")} />
      </WriteArea>

      {active.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No active topics. Add one above.
        </p>
      ) : (
        <WriteArea>
          <ul className="space-y-3">
            {active.map((t, i) => (
              <TopicCard
                key={t.code}
                topic={t}
                busy={busy}
                canMoveUp={i > 0}
                canMoveDown={i < active.length - 1}
                onMove={(dir) => {
                  const codes = movedCodes(topics, t.code, dir);
                  if (codes) void act({ action: "reorder", codes }, "Order saved.");
                }}
                onLabels={(labelEn, labelRu) =>
                  act({ action: "labels", code: t.code, labelEn, labelRu }, "Labels saved.")
                }
                onArchive={(on) =>
                  act({ action: "archive", code: t.code, on }, on ? "Topic retired." : "Topic restored.")
                }
              />
            ))}
          </ul>
        </WriteArea>
      )}

      {retired.length > 0 && (
        <details className="group rounded-2xl border border-border bg-card" data-studio="retired-topics">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            Retired ({retired.length})
          </summary>
          <WriteArea>
            <ul className="space-y-3 border-t border-border p-3">
              {retired.map((t) => (
                <TopicCard
                  key={t.code}
                  topic={t}
                  busy={busy}
                  onLabels={(labelEn, labelRu) =>
                    act({ action: "labels", code: t.code, labelEn, labelRu }, "Labels saved.")
                  }
                  onArchive={(on) =>
                    act({ action: "archive", code: t.code, on }, on ? "Topic retired." : "Topic restored.")
                  }
                />
              ))}
            </ul>
          </WriteArea>
        </details>
      )}
    </div>
  );
}

function TopicCard({
  topic,
  busy,
  canMoveUp,
  canMoveDown,
  onMove,
  onLabels,
  onArchive,
}: {
  topic: TopicRow;
  busy: boolean;
  /** Absent on a retired topic: it has no place in the order to move. */
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMove?: (dir: "up" | "down") => void;
  onLabels: (labelEn: string, labelRu: string) => Promise<boolean>;
  onArchive: (on: boolean) => Promise<boolean>;
}) {
  const [en, setEn] = useState(topic.labelEn);
  const [ru, setRu] = useState(topic.labelRu);
  const isRetired = topic.archivedAt !== null;
  const cleanEn = cleanTopicLabel(en);
  const cleanRu = cleanTopicLabel(ru);
  const dirty = en !== topic.labelEn || ru !== topic.labelRu;
  const valid = cleanEn !== null && cleanRu !== null;

  return (
    <li className={`${CARD} space-y-3`} data-studio="topic-row" data-code={topic.code}>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
          {topic.code}
        </code>
        <span className={`${PILL} bg-muted text-muted-foreground`}>
          {pluralize(topic.courseCount, "course")}
        </span>
        {isRetired && <span className={`${PILL} bg-muted text-muted-foreground`}>Retired</span>}
        <div className="ml-auto flex items-center gap-1">
          {onMove && (
            <>
              <button
                type="button"
                className={ICON_BUTTON}
                disabled={busy || !canMoveUp}
                onClick={() => onMove("up")}
                aria-label={`Move ${topic.labelEn} up`}
              >
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                className={ICON_BUTTON}
                disabled={busy || !canMoveDown}
                onClick={() => onMove("down")}
                aria-label={`Move ${topic.labelEn} down`}
              >
                <ArrowDown className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className={LABEL}>English</span>
          <input
            className={INPUT}
            value={en}
            maxLength={TOPIC_LABEL_MAX + 20}
            onChange={(e) => setEn(e.target.value)}
            aria-label={`English label for ${topic.code}`}
            aria-invalid={cleanEn === null}
          />
        </label>
        <label className="space-y-1">
          <span className={LABEL}>Russian</span>
          <input
            className={INPUT}
            value={ru}
            maxLength={TOPIC_LABEL_MAX + 20}
            onChange={(e) => setRu(e.target.value)}
            aria-label={`Russian label for ${topic.code}`}
            aria-invalid={cleanRu === null}
          />
        </label>
      </div>
      {!valid && (
        <p className="text-xs text-destructive-text">Both labels are needed, up to {TOPIC_LABEL_MAX} characters each.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={PRIMARY_BUTTON}
          disabled={busy || !dirty || !valid}
          onClick={() => void onLabels(en, ru)}
        >
          Save labels
        </button>
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void onArchive(!isRetired)}>
          {isRetired ? <RotateCcw className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
          {isRetired ? "Restore" : "Retire"}
        </button>
      </div>
    </li>
  );
}

function AddTopicForm({
  busy,
  onCreate,
}: {
  busy: boolean;
  onCreate: (d: { code: string; labelEn: string; labelRu: string }) => Promise<boolean>;
}) {
  const [labelEn, setLabelEn] = useState("");
  const [labelRu, setLabelRu] = useState("");
  const [code, setCode] = useState("");
  const [codeEdited, setCodeEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The code follows the English label until the author types in the code field; emptying it
  // hands it back (the New course dialog's slug rule, 0126).
  function changeEn(v: string) {
    setLabelEn(v);
    if (!codeEdited) setCode(proposeTopicCode(v));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const draft = { code: code.trim(), labelEn: labelEn.trim(), labelRu: labelRu.trim() };
    const problem = topicDraftProblem(draft);
    setError(problem);
    if (problem) return;
    const ok = await onCreate(draft);
    if (ok) {
      setLabelEn("");
      setLabelRu("");
      setCode("");
      setCodeEdited(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-3`} data-studio="add-topic">
      <h2 className="text-base font-semibold text-foreground">Add a topic</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className={LABEL}>English label</span>
          <input className={INPUT} value={labelEn} onChange={(e) => changeEn(e.target.value)} placeholder="Movies and TV series" />
        </label>
        <label className="space-y-1">
          <span className={LABEL}>Russian label</span>
          <input className={INPUT} value={labelRu} onChange={(e) => setLabelRu(e.target.value)} placeholder="Фильмы и сериалы" />
        </label>
      </div>
      <label className="block space-y-1">
        <span className={LABEL}>Code</span>
        <input
          className={`${INPUT} font-mono`}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setCodeEdited(e.target.value !== "");
          }}
          placeholder="movies-and-tv-series"
          aria-label="Code"
        />
        <span className="block text-xs text-muted-foreground">
          The code is permanent: it appears in shared links and can&apos;t be changed after you add the topic. Labels can
          be changed any time.
        </span>
      </label>
      {error && (
        <p role="alert" className={ERROR_BOX}>
          {error}
        </p>
      )}
      <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>
        Add topic
      </button>
    </form>
  );
}
