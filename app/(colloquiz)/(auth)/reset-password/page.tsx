import { createClient } from "@/lib/supabase/server";
import { floydAuthProps } from "../floydAuthProps";
import { ResetPasswordScreen } from "./ResetPasswordScreen";

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const [{ data: { user } }, floyd] = await Promise.all([supabase.auth.getUser(), floydAuthProps()]);
  // Always the Floyd frame (0222 D1), so always the saved EN/RU choice and the switch (0365).
  return <ResetPasswordScreen hasSession={!!user} {...floyd} />;
}
