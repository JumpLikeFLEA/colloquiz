import { StudioCrumbs } from "../StudioCrumbs";

// A hard load the slot cannot match (docs/decisions/0259 Decision 3): the
// top bar says "Studio", as it did before the trail.
export default function CrumbsDefault() {
  return <StudioCrumbs trail={[{ label: "Studio" }]} />;
}
