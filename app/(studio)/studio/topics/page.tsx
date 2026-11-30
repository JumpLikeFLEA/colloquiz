import { notFound } from "next/navigation";
import { canManageTopics, getTopicsAdmin } from "@/lib/topics/adminServer";
import { TopicsManager } from "./TopicsManager";

// /studio/topics — the catalogue's topic list (AUTH-027, docs/decisions/0271 Decision 4, 0273).
// Admins and seats an admin granted the Topics switch; anyone else gets Studio's own 404, as on
// /studio/catalogue. The page gate is can_manage_topics() (116); the data boundary is
// topics_admin_list() and the five write RPCs, which check the grant again.

export const metadata = { title: "Topics" };

export default async function TopicsPage() {
  if (!(await canManageTopics())) notFound();

  const topics = await getTopicsAdmin();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-foreground">Topics</h1>
        <p className="text-sm text-muted-foreground">
          The topics learners filter the catalogue by, and the ones a course is tagged with. Order here is the order of the
          filter chips. A retired topic leaves the filters and the tagging list; courses keep their links, so restoring it
          brings everything back.
        </p>
      </div>
      <TopicsManager topics={topics} />
    </div>
  );
}
