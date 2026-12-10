// Free-access passes (migration 125, docs/decisions/0307): an admin lets one
// person open every catalogue course without paying, by email or by a link
// that works once. Pure: the shapes 125's functions return, the mapping from
// their raw rows and the wording of a pass's state. Every rule (what a pass
// opens, who may grant one, whether a link is claimable) is decided in SQL.
// The reads live in lib/accessPassesServer.ts, so a Client Component can
// import these types without the server Supabase client.

/** A raw token's shape (059's: 32 lowercase hex chars, 128 bits). */
export const PASS_TOKEN_PATTERN = /^[0-9a-f]{32}$/;

/** The claim page's path for a token. */
export function passPath(token: string): string {
  return `/pass/${token}`;
}

export const PASS_NOTE_MAX_LENGTH = 200;

const PASS_STATES = ["active", "pending", "expired", "revoked"] as const;
export type PassState = (typeof PASS_STATES)[number];

export type AccessPass = {
  id: string;
  /** The holder's email or "@username" (073); null for a link nobody has used. */
  contact: string | null;
  note: string | null;
  via: "email" | "link";
  state: PassState;
  createdAt: string;
  /** Null for a pass given by email. */
  linkExpiresAt: string | null;
  claimedAt: string | null;
  revokedAt: string | null;
};

const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** One row of `access_passes_list()` (125). An unknown state throws: showing a
 * pass as ended when it is not would hide live free access from the admin. */
export function toAccessPass(raw: Record<string, unknown>): AccessPass {
  const state = PASS_STATES.find((s) => s === raw.state);
  if (!state) throw new Error(`access_passes_list returned an unknown state: ${String(raw.state)}`);
  return {
    id: String(raw.pass_id),
    contact: text(raw.contact),
    note: text(raw.note),
    via: raw.via === "link" ? "link" : "email",
    state,
    createdAt: String(raw.created_at),
    linkExpiresAt: text(raw.link_expires_at),
    claimedAt: text(raw.claimed_at),
    revokedAt: text(raw.revoked_at),
  };
}

/** The state pill's wording in Studio. */
export const PASS_STATE_LABELS: Record<PassState, string> = {
  active: "Has access",
  pending: "Link not used yet",
  expired: "Link expired",
  revoked: "Revoked",
};

/** Whether Revoke does anything: a live pass, or a link someone could still use. */
export function canRevoke(pass: Pick<AccessPass, "state">): boolean {
  return pass.state === "active" || pass.state === "pending";
}

/** What the claim page shows for a token (`access_pass_preview`, 125). */
export type PassPreview = {
  state: "not_found" | "pending" | "claimed_by_you" | "used" | "expired" | "revoked";
  /** The signed-in caller already holds a pass, so claiming would not spend the link. */
  alreadyHasPass: boolean;
};

const PREVIEW_STATES: readonly PassPreview["state"][] = ["pending", "claimed_by_you", "used", "expired", "revoked"];

/** Maps the RPC's JSON. Anything it doesn't recognise reads as not_found, so
 * the page never renders a claim button for a state it can't name. */
export function parsePassPreview(raw: unknown): PassPreview {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const state = PREVIEW_STATES.find((s) => s === r.state);
  return state ? { state, alreadyHasPass: r.already_has_pass === true } : { state: "not_found", alreadyHasPass: false };
}

/** Codes 125's admin functions return, with the status and copy /api/studio/access-passes sends. */
export const PASS_ERRORS: Record<string, { status: number; message: string }> = {
  forbidden: { status: 403, message: "Only an admin can give free access." },
  invalid_email: { status: 400, message: "Enter the person's email address." },
  invalid_note: { status: 400, message: `A note can be up to ${PASS_NOTE_MAX_LENGTH} characters.` },
  user_not_found: { status: 404, message: "No account has that email. Create a link and send it to them instead." },
  already_has_pass: { status: 409, message: "That account already has free access." },
  pass_not_found: { status: 404, message: "That pass no longer exists." },
};
