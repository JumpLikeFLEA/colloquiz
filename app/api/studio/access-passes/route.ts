import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PASS_ERRORS } from "@/lib/accessPasses";
import { isUuid } from "@/lib/ids";

/**
 * Studio's free-access actions as JSON (docs/decisions/0307):
 *   { action: "grant", email, note? }  -> { ok }
 *   { action: "link", note? }          -> { token }   (shown once, stored as a hash)
 *   { action: "revoke", id }           -> { ok }
 *
 * Each is a SECURITY DEFINER RPC (125) that checks `is_admin` itself and
 * answers `forbidden` otherwise. This route validates the shape and relays
 * the RPC's code as a message; it is not the gate.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  const bad = () => NextResponse.json({ error: "Invalid request." }, { status: 400 });
  let body: { action?: unknown; email?: unknown; note?: unknown; id?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return bad();
  }
  const note = typeof body?.note === "string" ? body.note : null;

  let call: PromiseLike<{ data: unknown; error: { message: string } | null }>;
  switch (body?.action) {
    case "grant":
      if (typeof body.email !== "string") return bad();
      call = supabase.rpc("grant_access_pass", { p_email: body.email, p_note: note });
      break;
    case "link":
      call = supabase.rpc("create_access_pass_link", { p_note: note });
      break;
    case "revoke":
      if (!isUuid(body.id)) return bad();
      call = supabase.rpc("revoke_access_pass", { p_id: body.id });
      break;
    default:
      return bad();
  }

  const { data, error } = await call;
  if (error) {
    console.error("access pass action failed", error.message);
    return NextResponse.json({ error: "Could not save the change." }, { status: 500 });
  }
  const r = (data ?? {}) as { ok?: boolean; error?: string; token?: string };
  if (!r.ok) {
    const known = r.error ? PASS_ERRORS[r.error] : undefined;
    return NextResponse.json({ error: known?.message ?? "Could not save the change." }, { status: known?.status ?? 400 });
  }
  return NextResponse.json(r.token ? { token: r.token } : { ok: true });
}
