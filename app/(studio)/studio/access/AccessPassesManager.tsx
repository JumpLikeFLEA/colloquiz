"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, Check, Copy, Link2, Plus } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/app/components/ui/alert-dialog";
import {
  canRevoke,
  PASS_NOTE_MAX_LENGTH,
  PASS_STATE_LABELS,
  passPath,
  type AccessPass,
  type PassState,
} from "@/lib/accessPasses";
import { LocalTime } from "@/app/(studio)/studio/courses/[id]/LocalTime";
import { postJson } from "@/app/(studio)/studio/courses/[id]/postJson";
import { CARD, INPUT, LABEL, PILL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../studioClasses";

// The admin's free-access page (docs/decisions/0307): give it by email, make a
// link that works once, and the list with Revoke. Composed from the author
// seats page's card, form and dialog; no new colours. Every refusal is
// decided in SQL (125); this relays the message.

const ENDPOINT = "/api/studio/access-passes";
const NOTE_HINT = "Only admins see it here. It is included in the person's own data export.";

const STATE_PILL: Record<PassState, string> = {
  active: "bg-brand-subtle text-brand-text",
  pending: "bg-warning-subtle text-warning",
  expired: "bg-muted text-muted-foreground",
  revoked: "bg-muted text-muted-foreground",
};

const message = (e: unknown) => (e instanceof Error ? e.message : "Could not save the change.");

export function AccessPassesManager({ passes }: { passes: AccessPass[] }) {
  const router = useRouter();
  const [revoking, setRevoking] = useState<AccessPass | null>(null);

  async function revoke(pass: AccessPass) {
    try {
      await postJson(ENDPOINT, { action: "revoke", id: pass.id });
      toast.success(pass.state === "pending" ? "Link cancelled." : "Free access ended.");
      router.refresh();
    } catch (e) {
      toast.error(message(e));
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <GrantForm onDone={() => router.refresh()} />
        <LinkForm onDone={() => router.refresh()} />
      </div>

      {passes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nobody has free access yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {passes.map((pass) => (
            <PassCard key={pass.id} pass={pass} onRevoke={() => setRevoking(pass)} />
          ))}
        </ul>
      )}

      <AlertDialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {revoking?.state === "pending" ? "Cancel this link?" : `End free access for ${revoking?.contact ?? "this person"}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {revoking?.state === "pending"
                ? "Nobody has used it yet. It stops working now."
                : "Paid lessons close for them now. Their progress stays, and so does anything they bought."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = revoking;
                setRevoking(null);
                if (target) void revoke(target);
              }}
            >
              {revoking?.state === "pending" ? "Cancel link" : "End access"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PassCard({ pass, onRevoke }: { pass: AccessPass; onRevoke: () => void }) {
  return (
    <li
      className={`${CARD} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}
      data-studio="access-pass"
      data-pass-state={pass.state}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 break-all text-sm font-semibold text-foreground">
            {pass.contact ?? (pass.claimedAt ? "No email on record" : "Link")}
          </h2>
          <span className={`${PILL} ${STATE_PILL[pass.state]}`}>{PASS_STATE_LABELS[pass.state]}</span>
        </div>
        {pass.note && <p className="break-words text-sm text-foreground">{pass.note}</p>}
        <p className="text-xs text-muted-foreground">
          <PassDates pass={pass} />
        </p>
      </div>
      {canRevoke(pass) && (
        <button type="button" onClick={onRevoke} className={`${SECONDARY_BUTTON} shrink-0 self-start sm:self-center`}>
          <Ban className="size-4" aria-hidden />
          {pass.state === "pending" ? "Cancel link" : "Revoke"}
        </button>
      )}
    </li>
  );
}

function PassDates({ pass }: { pass: AccessPass }) {
  if (pass.state === "revoked" && pass.revokedAt) {
    return (
      <>
        Ended <LocalTime iso={pass.revokedAt} dateOnly />
      </>
    );
  }
  if (pass.claimedAt) {
    return (
      <>
        {pass.via === "link" ? "By link" : "By email"}, since <LocalTime iso={pass.claimedAt} dateOnly />
      </>
    );
  }
  return (
    <>
      Created <LocalTime iso={pass.createdAt} dateOnly />
      {pass.linkExpiresAt && (
        <>
          , {pass.state === "expired" ? "expired" : "works until"} <LocalTime iso={pass.linkExpiresAt} dateOnly />
        </>
      )}
    </>
  );
}

function GrantForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await postJson(ENDPOINT, { action: "grant", email, note });
      toast.success("They can open every course now.");
      setEmail("");
      setNote("");
      onDone();
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-3`}>
      <div>
        <h2 className="text-sm font-semibold text-foreground">By email</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          For someone who already has an account. Access opens at once; the app sends them no email.
        </p>
      </div>
      <div className="space-y-1">
        <label htmlFor="pass-email" className={LABEL}>
          Their account&apos;s email
        </label>
        <input
          id="pass-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={INPUT}
        />
      </div>
      <NoteField id="pass-email-note" value={note} onChange={setNote} />
      <button type="submit" disabled={busy || !email.trim()} className={PRIMARY_BUTTON}>
        <Plus className="size-4" aria-hidden />
        Give access
      </button>
    </form>
  );
}

function LinkForm({ onDone }: { onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await postJson(ENDPOINT, { action: "link", note });
      setLink(`${window.location.origin}${passPath(data.token)}`);
      setCopied(false);
      setNote("");
      onDone();
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy. Select the link and copy it yourself.");
    }
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-3`}>
      <div>
        <h2 className="text-sm font-semibold text-foreground">By link</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          For anyone, with or without an account. A link works for one person and expires in 30 days.
        </p>
      </div>
      <NoteField id="pass-link-note" value={note} onChange={setNote} />
      <button type="submit" disabled={busy} className={PRIMARY_BUTTON}>
        <Link2 className="size-4" aria-hidden />
        Create link
      </button>
      {link && (
        <div className="space-y-1">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              readOnly
              value={link}
              aria-label="Free access link"
              onFocus={(e) => e.currentTarget.select()}
              className={INPUT}
            />
            <button type="button" onClick={copy} className={SECONDARY_BUTTON}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Copy it now: it can&apos;t be shown again.</p>
        </div>
      )}
    </form>
  );
}

function NoteField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className={LABEL}>
        Note (optional)
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={PASS_NOTE_MAX_LENGTH}
        placeholder="Who it is for"
        className={INPUT}
      />
      <p className="text-xs text-muted-foreground">{NOTE_HINT}</p>
    </div>
  );
}
