import Link from "next/link";
import { LocalTime } from "@/app/(studio)/studio/courses/[id]/LocalTime";
import type { AcquisitionSource, LearnerGroup, RosterRow } from "@/lib/learners/roster";

// One learner of learner_roster() (063): the person once, then one line per
// course (and per run, if enrolled in more than one) (docs/decisions/0314,
// superseding 0116's one card per learner × course × enrolment). Every number
// comes from SQL; lib/learners only groups the rows. The label opens the
// learner page (AUTH-013). The fields are privacy-policy.md section 5's
// "Course authors" list, no more: no scores (docs/decisions/0109 Decision 8).

const SOURCE_LABEL: Record<AcquisitionSource, string> = {
  instagram: "Instagram",
  telegram: "Telegram",
  direct: "Direct link",
};

const PILL = "text-xs px-2 py-0.5 rounded-full shrink-0";

function CourseLine({ row }: { row: RosterRow }) {
  return (
    <li className="space-y-1 border-t border-border pt-2">
      <p className="text-sm font-medium text-foreground break-words">
        {row.courseTitle}
        <span className="font-normal text-muted-foreground">
          {" · "}
          {row.enrolmentId ? row.runTitle || "Untitled run" : "Not in a run"}
        </span>
        {row.tier && (
          <span className={`${PILL} ml-2 inline-block align-middle bg-muted text-muted-foreground`}>
            {row.tier === "extended" ? "Extended" : "Basic"}
          </span>
        )}
        {row.enrolmentRevokedAt !== null && (
          <span className={`${PILL} ml-2 inline-block align-middle bg-muted text-muted-foreground`}>Revoked</span>
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        <span className="whitespace-nowrap">
          Opened{" "}
          <span className="font-medium text-foreground">
            {row.lessonsOpened} of {row.lessonsTotal}
          </span>
        </span>
        {" · "}
        <span className="whitespace-nowrap">
          Completed{" "}
          <span className="font-medium text-foreground">
            {row.lessonsCompleted} of {row.lessonsTotal}
          </span>
        </span>
        {row.enrolmentId && (
          <>
            {" · "}
            <span className="whitespace-nowrap">
              Recordings{" "}
              <span className="font-medium text-foreground">
                {row.voicesSent} sent, {row.voicesAnswered} answered
              </span>
            </span>
          </>
        )}
      </p>
    </li>
  );
}

export function LearnerCard({ learner, linked = false }: { learner: LearnerGroup; linked?: boolean }) {
  const { label, learnerEmail } = learner;
  const contacts = learner.inviteeContacts.join(" · ");

  return (
    <article className="rounded-2xl border border-border bg-card px-4 py-3 space-y-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground break-all">
            <Link href={`/studio/learners/${learner.userId}`} className="hover:underline">
              {label}
            </Link>
          </h3>
          {linked && <span className={`${PILL} bg-brand-subtle text-brand-text`}>Linked</span>}
        </div>
        {(label !== learnerEmail || contacts) && (
          <p className="text-xs text-muted-foreground break-all">
            {label !== learnerEmail && learnerEmail}
            {label !== learnerEmail && contacts && " · "}
            {contacts}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Came from:{" "}
          {learner.acquisitionSource ? (
            <>
              {SOURCE_LABEL[learner.acquisitionSource]}
              {learner.acquisitionCourseTitle && <> · {learner.acquisitionCourseTitle}</>}
            </>
          ) : (
            "not recorded"
          )}
          {" · "}Last active: {learner.lastActivityAt ? <LocalTime iso={learner.lastActivityAt} /> : "—"}
        </p>
      </div>

      <ul className="space-y-2">
        {learner.rows.map((row) => (
          <CourseLine key={`${row.courseId}:${row.enrolmentId ?? "none"}`} row={row} />
        ))}
      </ul>
    </article>
  );
}
