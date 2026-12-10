import { notFound } from "next/navigation";
import { getCourseAccess } from "@/lib/courseAccess";
import { getAccessPasses } from "@/lib/accessPassesServer";
import { AccessPassesManager } from "./AccessPassesManager";

// /studio/access — free access to the whole catalogue for chosen people
// (docs/decisions/0307). Admin only: anyone else gets Studio's own 404, as on
// /studio/authors. The page gate is getCourseAccess(); the data boundary is
// access_passes_list() (125), which raises for a non-admin caller.

export const metadata = { title: "Free access" };

export default async function AccessPage() {
  const access = await getCourseAccess();
  if (!access.isAdmin) notFound();

  const passes = await getAccessPasses();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Free access</h1>
        <p className="text-sm text-muted-foreground">
          Let someone take every course in the catalogue without paying, including courses you add later. Unlisted
          teacher courses stay closed. A cohort course opens in full, without calls or a teacher&apos;s feedback.
        </p>
      </div>
      <AccessPassesManager passes={passes} />
    </div>
  );
}
