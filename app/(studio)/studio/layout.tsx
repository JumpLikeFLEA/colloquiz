import { notFound } from "next/navigation";
import { SidebarProvider } from "@/app/components/ui/sidebar";
import { canEnterStudio, getCourseAccess } from "@/lib/courseAccess";
import { waitingCount } from "@/lib/studio/inbox";
import { unansweredThreads } from "@/lib/messages/messages";
import { canManageTopics } from "@/lib/topics/adminServer";
import { getStudioWriteState } from "@/lib/studioWriteState";
import { writeBanner, writeLockFor } from "@/lib/studioWriteLock";
import { writingWaitingCount } from "@/lib/writing/review";
import { getTeacherThreads, getWaitingRows, getWritingWaiting } from "./inboxData";
import { ReadOnlyBanner } from "./ReadOnlyBanner";
import { StudioSidebar, StudioTopbar } from "./StudioSidebar";
import { WriteLockProvider } from "./StudioWriteLock";

// The Studio gate (SHELL-020, docs/decisions/0109 Decision 3). proxy.ts
// sends a signed-out visitor to /login first; this is the second layer: a
// signed-in user who is neither an admin nor holds a course_editors grant
// gets a 404, not a "Forbidden" page, so Studio's existence isn't advertised
// to learners. getCourseAccess() mirrors can_edit_course (029); the per-course
// pages below still check can_edit_course(id) itself, and RLS underneath
// both is the actual boundary.
// `crumbs` is the @crumbs slot: the top bar's trail (docs/decisions/0259 Decision 3).
export default async function StudioLayout({ children, crumbs }: { children: React.ReactNode; crumbs: React.ReactNode }) {
  const access = await getCourseAccess();
  if (!canEnterStudio(access)) notFound();

  // The three reads are independent, so they start together (SHELL-036). Each keeps its own
  // failure mode: a failed badge read hides the badge rather than taking every Studio page
  // down with it (the inbox page itself still throws on the same error); a failed write
  // state throws, as before.
  //
  // The Inbox badge (AUTH-012, docs/decisions/0118): the same cached review_queue call the
  // inbox lists, so the two can't disagree.
  // The Messages badge (TCH-004, docs/decisions/0151 Decision 7): unanswered threads from the
  // same cached read the inbox lists. null hides it.
  // TCH-008 (docs/decisions/0155): a lapsed seat reads but does not write. The database
  // refuses every write itself; this only tells the page so, once, and hands the same answer
  // to the controls that would otherwise fail.
  const [waiting, writing, threads, writeState, topicsGrant] = await Promise.all([
    getWaitingRows().then(
      (rows) => waitingCount(rows),
      (e: unknown) => {
        console.error("Studio badge: review_queue failed", e);
        return null;
      },
    ),
    // WRITE-003: waiting written answers, from the same cached read the inbox lists. Fails soft
    // (migration 109 may not be applied yet): null counts as nothing waiting there.
    getWritingWaiting().then((rows) => (rows ? writingWaitingCount(rows) : null)),
    getTeacherThreads(),
    getStudioWriteState(),
    // AUTH-027: the nav entry shows to exactly who can_manage_topics() says; a failed read hides it.
    canManageTopics(),
  ]);
  const unanswered = threads ? unansweredThreads(threads).length : null;
  const banner = writeBanner(writeState);

  return (
    <SidebarProvider>
      <StudioSidebar isAdmin={access.isAdmin} canManageTopics={topicsGrant} waitingCount={waiting} writingCount={writing} unansweredCount={unanswered} />
      {/* min-w-0: same reason as the Colloquiz (main) layout — a flex item
          otherwise refuses to shrink below its widest unbreakable content. */}
      <div className="flex min-w-0 min-h-svh flex-1 flex-col">
        <StudioTopbar crumbs={crumbs} />
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-5 py-8">
            {banner && <ReadOnlyBanner banner={banner} />}
            <WriteLockProvider lock={writeLockFor(writeState)}>{children}</WriteLockProvider>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
