import { NextResponse, type NextRequest } from "next/server";
import { authUserFrom } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { relayRpc } from "@/lib/studio/rpcRelay";
import { topicErrorMessage } from "@/lib/topics/admin";

/**
 * AUTH-027 (docs/decisions/0273) — Studio's topic actions as JSON:
 *   { action: "create", code, labelEn, labelRu }  -> { ok, code }
 *   { action: "labels", code, labelEn, labelRu }  -> { ok }
 *   { action: "reorder", codes }                  -> { ok }
 *   { action: "archive", code, on }               -> { ok }
 *
 * Each is a SECURITY DEFINER RPC (116) that checks the caller's grant and an
 * active seat itself and answers `forbidden` otherwise. This route validates
 * the shape and relays the RPC's code as a message; it is not the gate.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const user = await authUserFrom(supabase);
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });

  let body: { action?: unknown; code?: unknown; labelEn?: unknown; labelRu?: unknown; codes?: unknown; on?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const bad = () => NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const str = (v: unknown) => (typeof v === "string" ? v : null);

  let call: PromiseLike<{ data: unknown; error: { message: string } | null }>;
  switch (body.action) {
    case "create": {
      const code = str(body.code);
      const en = str(body.labelEn);
      const ru = str(body.labelRu);
      if (code === null || en === null || ru === null) return bad();
      call = supabase.rpc("create_topic", { p_code: code, p_label_en: en, p_label_ru: ru });
      break;
    }
    case "labels": {
      const code = str(body.code);
      const en = str(body.labelEn);
      const ru = str(body.labelRu);
      if (code === null || en === null || ru === null) return bad();
      call = supabase.rpc("update_topic_labels", { p_code: code, p_label_en: en, p_label_ru: ru });
      break;
    }
    case "reorder": {
      if (!Array.isArray(body.codes) || !body.codes.every((c) => typeof c === "string")) return bad();
      call = supabase.rpc("reorder_topics", { p_codes: body.codes as string[] });
      break;
    }
    case "archive": {
      const code = str(body.code);
      if (code === null || typeof body.on !== "boolean") return bad();
      call = supabase.rpc("set_topic_archived", { p_code: code, p_on: body.on });
      break;
    }
    default:
      return bad();
  }

  const out = await relayRpc(call, topicErrorMessage);
  if (out.failure) return NextResponse.json({ error: out.failure.error }, { status: out.failure.status });
  return NextResponse.json(typeof out.result.code === "string" ? { ok: true, code: out.result.code } : { ok: true });
}
