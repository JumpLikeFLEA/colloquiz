import { studioTrail } from "@/lib/studio/crumbs";
import { crumbTitles } from "@/lib/studio/crumbTitles";
import { StudioCrumbs } from "../../StudioCrumbs";

// docs/decisions/0259 Decision 3: every Studio path below /studio matches
// this slot page. Without a match on every path, a soft navigation would keep
// showing the previous page's trail (parallel routes keep an unmatched slot's
// last state).
export default async function CrumbsCatchAll({ params }: { params: Promise<{ catchAll: string[] }> }) {
  const { catchAll } = await params;
  const segments = catchAll.map((s) => decodeURIComponent(s));
  return <StudioCrumbs trail={studioTrail(segments, await crumbTitles(segments))} />;
}
