import { createClient } from "@/lib/supabase/server";
import { parsePassPreview, PASS_TOKEN_PATTERN, toAccessPass, type AccessPass, type PassPreview } from "./accessPasses";

// The reads behind /studio/access and /pass/[token] (125,
// docs/decisions/0307). access_passes has no grants: both go through SECURITY
// DEFINER functions, which decide who sees what.

/** Every pass and link, live ones first. Admin only: the function raises for anyone else. */
export async function getAccessPasses(): Promise<AccessPass[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("access_passes_list");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(toAccessPass);
}

/** The claim page's view of a token, for the signed-in caller or anon. Never
 * carries the note. A malformed token is not_found without a round trip. */
export async function getPassPreview(token: string): Promise<PassPreview> {
  if (!PASS_TOKEN_PATTERN.test(token)) return { state: "not_found", alreadyHasPass: false };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("access_pass_preview", { p_token: token });
  if (error) throw new Error(error.message);
  return parsePassPreview(data);
}
