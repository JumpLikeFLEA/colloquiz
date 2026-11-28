import { studioTrail } from "@/lib/studio/crumbs";
import { StudioCrumbs } from "../StudioCrumbs";

// /studio itself: the inbox (docs/decisions/0259 Decision 3).
export default function CrumbsInbox() {
  return <StudioCrumbs trail={studioTrail([])} />;
}
