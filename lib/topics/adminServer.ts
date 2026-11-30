import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/supabase/queries";
import { toTopicRow, type TopicRow } from "./admin";

/**
 * Whether the caller may manage topics, as the database says it (`can_manage_topics()`, 116): an
 * admin, or an active author seat with the flag. The Studio layout (for the nav entry), the Topics
 * page and the Guide ask this; none recomputes it. A failed read is "no", so a broken read hides
 * the entry instead of offering one the page would refuse. It decides what to show, not what may
 * be written: each topic RPC checks the grant again.
 */
export const canManageTopics = cache(async (): Promise<boolean> => {
  const user = await getUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("can_manage_topics");
  return !error && data === true;
});

/** Every topic, retired ones too, with its course count (`topics_admin_list`, 116). Throws for a caller who may not manage topics. */
export async function getTopicsAdmin(): Promise<TopicRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("topics_admin_list");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Record<string, unknown>[]).map(toTopicRow);
}
