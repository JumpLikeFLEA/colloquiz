// Shared vocabulary for the account data export.
//
// Pure and dependency-free so both the route handler and the client component
// can import it — the lib/historyFilters.ts split, again.
// clipUrl.ts is dependency-free too (VOC-004).

import { vocabClipUrl } from "./vocabulary/speech/clipUrl";

export const EXPORT_ENDPOINT = "/api/account/export";

/**
 * Bumped when the shape of the exported JSON changes in a way a reader would
 * notice. Present in the file so an export can be identified long after it was
 * downloaded.
 */
export const EXPORT_FORMAT_VERSION = 22;

/** The sections a reader should expect, for the "what's in it" list in the UI. */
export const EXPORT_CONTENTS = [
  "Profile — name, city, avatar, XP, streaks, member since",
  "Quiz results — every attempt, score and answer breakdown",
  "Achievements — what you unlocked and when",
  "Group memberships — the groups you belong to and your role",
  "Duel history — opponents, outcomes and scores",
  "Lesson attempts — every English-course practice-block attempt and score",
  "Signup source — the course and arrival channel recorded when you signed up",
  "Lesson opens — which English lessons you opened while signed in, and when",
  "Course access — English courses opened to you by a grant, and when (or if) that ended",
  "Cohort enrolments — the course runs you joined, your tier, and when (or if) your access ended",
  "Invites you claimed — the name and contact the course author wrote on your invite",
  "Voice recordings — each recording you sent, with a copy of the audio, and the author's published written feedback",
  "Voice transcripts and AI feedback — the text of what you said in each recording and the automatic feedback made from it, including any feedback an author withdrew",
  "Notebook — the phrases you said, their fixes, the AI summaries and your own notes",
  "Vocabulary — the words you saved, with their translations, your notes, the sentence each came from and its Study box",
  "Written answers — each answer you sent for feedback, whether it went to a course's authors or to a teacher, and the published written feedback",
  "Texts checked with AI — each text you pressed \"Check with AI\" on, as it was checked, with the automatic feedback made from it",
  "Final comments — the author's published closing comment for each course run you joined",
  "Teacher links — which teachers you linked to, when, how, and when and by whom each link ended",
  "Teacher groups — the names of the private groups a linked teacher has put you in",
  "Messages — your conversations with teachers: what each of you wrote, and when",
  "Homework — the lessons and courses a linked teacher assigned you, with any due date and note",
  "Calendar feed — whether you have a private calendar link and when you made it (never the link itself)",
  "Telegram reminders — the Telegram chat the bot messages, the language and time zone saved when you linked it, and when you linked and stopped it",
] as const;

type AchievementRow = { achievement_id: string; unlocked_at: string };
type MembershipRow = {
  group_id: string;
  role: string;
  created_at: string;
  groups: unknown;
};
export type LessonAttemptRow = {
  id: string;
  lesson_version_id: string;
  block_id: string;
  earned: number;
  possible: number;
  /** PROG-005: the stored answer; null for a row without one. */
  response?: unknown;
  created_at: string;
};

export type SignupAcquisitionRow = {
  course_id: string | null;
  source: string;
  created_at: string;
  /** Embedded `courses(slug, title)`; null once the course is unpublished or gone. */
  courses: unknown;
};

export type LessonOpenRow = {
  lesson_id: string;
  first_opened_at: string;
  last_opened_at: string;
  /** Embedded `lessons(slug, title, courses(slug, title))`; null once the
   * lesson is no longer readable to the reader (unpublished or gone). */
  lessons: unknown;
};

export type LessonListenRow = {
  lesson_version_id: string;
  block_id: string;
  first_listened_at: string;
  /** 'played' (measured by the player) or 'backfill' (written by migration
   * 127 for a lesson already complete, never a measured listen; 0310). */
  source: string;
  /** Embedded `lesson_versions(lesson_id, lessons!lesson_versions_lesson_id_fkey(slug, title, courses(slug, title)))`;
   * null once the version is no longer readable to the reader. */
  lesson_versions: unknown;
};

export type CourseEntitlementRow = {
  course_id: string;
  granted_at: string;
  source: string;
  source_ref: string | null;
  revoked_at: string | null;
  /** Embedded `courses(slug, title)`; null once the course is not readable to the reader. */
  courses: unknown;
};

export type RunEnrolmentRow = {
  id: string;
  run_id: string;
  tier: string;
  enrolled_at: string;
  revoked_at: string | null;
  /** Embedded `course_runs(title, starts_at, ends_at, courses(slug, title))`. */
  course_runs: unknown;
};

export type ClaimedInviteRow = {
  invite_id: string;
  run_id: string;
  enrolment_id: string | null;
  tier: string;
  invitee_name: string;
  invitee_contact: string;
  claimed_at: string;
  revoked_at: string | null;
};

export type VoiceSubmissionRow = {
  id: string;
  lesson_id: string;
  block_id: string;
  lesson_version_id: string;
  content_type: string;
  size_bytes: number | null;
  submitted_at: string;
  purged_at: string | null;
  /** Embedded `lessons(slug, title, courses(slug, title))`. */
  lessons: unknown;
  /** Embedded `voice_feedback(body, published_at, updated_at)`. RLS returns
   * a learner only PUBLISHED feedback, so a draft never reaches the export. */
  voice_feedback: unknown;
};

/** WRITE-005 (docs/decisions/0225 Decision 10): one of the reader's own `writing_submissions` (109). */
export type WritingSubmissionRow = {
  id: string;
  lesson_id: string;
  block_id: string;
  lesson_version_id: string;
  /** Set for a cohort enrolee's answer; null for a linked student's. */
  enrolment_id: string | null;
  body: string;
  submitted_at: string;
  updated_at: string;
  /** Embedded `lessons(slug, title)`. */
  lessons: unknown;
  /** Embedded `courses(slug, title)`. */
  courses: unknown;
  /** Embedded `writing_feedback(body, published_at, updated_at)`. RLS returns a learner only
   * PUBLISHED feedback, so a draft never reaches the export. */
  writing_feedback: unknown;
};

/** WRITE-009 (migration 129, docs/decisions/0313): one AI check, read under the owner's RLS and
 * column grant, so usage, failure detail and the lease never reach the export. */
export type WritingCheckExportRow = {
  id: string;
  lesson_id: string;
  block_id: string;
  lesson_version_id: string;
  body: string;
  status: string;
  result: unknown;
  prompt_version: string | null;
  model: string | null;
  created_at: string;
  finished_at: string | null;
  /** Embedded `lessons(slug, title)`. */
  lessons: unknown;
  /** Embedded `courses(slug, title)`. */
  courses: unknown;
};

export type FinalCommentRow = {
  enrolment_id: string;
  run_id: string;
  body: unknown;
  published_at: string | null;
  updated_at: string;
  /** Embedded `course_runs(title, starts_at, ends_at)`. */
  course_runs: unknown;
  /** Embedded `courses(slug, title)`. */
  courses: unknown;
};

export type TeacherLinkRow = {
  link_id: string;
  teacher_name: string;
  source: string;
  linked_at: string;
  ended_at: string | null;
  /** 'you' | 'teacher' | 'unknown' (076 my_teacher_links); null while active. */
  ended_by: string | null;
};

export type GroupMembershipRow = {
  group_name: string;
  teacher_name: string;
  added_at: string;
};

/** One row of `my_conversations_export` (079): a message with its conversation. */
export type ConversationExportRow = {
  conversation_id: string;
  teacher_name: string;
  is_open: boolean;
  message_id: string;
  /** 'you' | 'teacher'. */
  author: string;
  body: unknown;
  created_at: string;
  read_at: string | null;
  /** TCH-006 (081): the frozen exercise the student attached, or null. */
  attachment?: unknown;
};

/** One row of `my_homework_export` (080): homework that currently applies to the reader. */
export type HomeworkExportRow = {
  assignment_id: string;
  teacher_name: string;
  course_title: string;
  /** null for a whole-course assignment. */
  lesson_title: string | null;
  due_on: string | null;
  note: string | null;
  assigned_at: string;
};

/** The reader's own row of `calendar_feed_status` (086), or none. */
export type CalendarFeedExportRow = { has_token: boolean; created_at: string };

/** One row of `my_voice_analyses_export` (098): the reader's own, withdrawn ones included. */
export type VoiceAnalysisExportRow = {
  submission_id: string;
  status: string;
  instruction: string | null;
  transcript: string | null;
  result: unknown;
  prompt_version: string | null;
  model: string | null;
  /** The take a final analysis was compared with; null when that take is gone. */
  baseline_submission_id: string | null;
  /** Set when an author withdrew the analysis; the learner no longer sees it in the app. */
  hidden_at: string | null;
  created_at: string;
  finished_at: string | null;
};

/**
 * `my_notebook()` (112), the reader's own rows as one JSON value, so PostgREST's row limit cannot
 * cut it (docs/decisions/0236 section 1). Every row, not merged.
 */
export type NotebookExport = {
  entries: {
    id: string;
    /** 'said' | 'fix' (copied from a recording's AI feedback) | 'own' (the reader's note). */
    kind: string;
    /** null exactly for an own note. */
    submission_id: string | null;
    course_id: string | null;
    lesson_id: string | null;
    /** Titles as they were when the row was written. */
    course_title: string | null;
    lesson_title: string | null;
    phrase: string | null;
    quote: string | null;
    exact: boolean | null;
    correction: string | null;
    /** PROG-025 (123): a fix's explanation; null on every other kind. */
    explanation: string | null;
    note: string | null;
    created_at: string;
    updated_at: string;
  }[];
  summaries: {
    submission_id: string;
    kind: string;
    course_id: string | null;
    lesson_id: string | null;
    course_title: string | null;
    lesson_title: string | null;
    summary: string;
    next_step: string | null;
    goal: string | null;
    taken_at: string;
  }[];
};

/** One word of `my_vocabulary()` (136), as the export reads it. */
export type VocabularyExportRow = {
  id: string;
  phrase: string;
  translation: string | null;
  /** 'author' | 'ai' | 'learner'; null exactly when there is no translation. */
  translation_source: string | null;
  note: string | null;
  /** The lesson sentence or the fix's correction it came from. */
  context: string | null;
  /** 'lesson_text' | 'typed' | 'fix' | 'import' (0332 section 4.4). */
  origin: string;
  course_id: string | null;
  course_title: string | null;
  lesson_id: string | null;
  lesson_title: string | null;
  box: number;
  box_changed_at: string | null;
  audio_key: string | null;
  fits_rule: boolean;
  created_at: string;
  /** VOC-013 (143): a short English meaning, or null; optional so an older reply still reads. */
  meaning?: string | null;
  /** Where the meaning came from (143's `meaning_source`); null with no meaning. */
  meaning_source?: string | null;
  /** VOC-013 (143): a second example sentence, or null. */
  example?: string | null;
  example_source?: string | null;
};

/**
 * The words of one `my_vocabulary(p_limit => 1000)` reply, or null for anything else. The cap and
 * the read's clamp are both 1,000, so a reply with a next page means words would be missing: a
 * failed section, not a short one (the 0250 rule that a partial export is worse than none).
 */
export function vocabularyExportRows(data: unknown): VocabularyExportRow[] | null {
  if (typeof data !== "object" || data === null) return null;
  const { words, next } = data as { words?: unknown; next?: unknown };
  if (!Array.isArray(words) || next !== null) return null;
  return words as VocabularyExportRow[];
}

/** The reader's own row of `my_telegram_link` (090), or none. */
export type TelegramLinkExportRow = {
  chat_id: number | string;
  lang: string;
  time_zone: string | null;
  linked_at: string;
  stopped_at: string | null;
};

/** The reader's own row of `my_author_seat_export` (082), or none. */
export type AuthorSeatExportRow = {
  kind: string;
  public_name: string;
  /** null for an open-ended seat. */
  expires_at: string | null;
  /** The admin's private notes about the seat. */
  notes: string | null;
  created_at: string;
};

/** The reader's own `payment_orders` rows (131, PAY-004), under the buyer-read policy. */
export type PaymentOrderExportRow = {
  id: string;
  course_id: string;
  currency: string;
  /** Integer minor units (cents). */
  amount_minor: number;
  receipt_email: string | null;
  lava_invoice_id: string | null;
  status: string;
  reversed_minor: number;
  created_at: string;
  paid_at: string | null;
  reversed_at: string | null;
  /** Embedded `courses(slug, title)`; null once the course is not readable to the reader. */
  courses: unknown;
};

/** The reader's own rows of `my_access_passes_export` (125). */
export type AccessPassExportRow = {
  pass_id: string;
  via: string;
  /** The admin's private note about the pass. */
  note: string | null;
  claimed_at: string;
  revoked_at: string | null;
};

export type ExportSources = {
  accountId: string;
  email: string | null;
  exportedAt: Date;
  profile: unknown;
  results: unknown[];
  achievements: AchievementRow[];
  memberships: MembershipRow[];
  duels: unknown[];
  lessonAttempts: LessonAttemptRow[];
  signupAcquisition: SignupAcquisitionRow | null;
  lessonOpens: LessonOpenRow[];
  lessonListens: LessonListenRow[];
  courseEntitlements: CourseEntitlementRow[];
  /** PAY-004 (131): the reader's checkout orders, every status. */
  paymentOrders: PaymentOrderExportRow[];
  runEnrolments: RunEnrolmentRow[];
  claimedInvites: ClaimedInviteRow[];
  voiceSubmissions: VoiceSubmissionRow[];
  /** Submission id -> the take's audio, base64. Absent for a removed take. */
  voiceAudio: Readonly<Record<string, string>>;
  finalComments: FinalCommentRow[];
  writingSubmissions: WritingSubmissionRow[];
  /** WRITE-009 (129): the reader's AI checks on writing tasks, failed ones too. */
  writingChecks: WritingCheckExportRow[];
  teacherLinks: TeacherLinkRow[];
  teacherGroups: GroupMembershipRow[];
  conversations: ConversationExportRow[];
  homework: HomeworkExportRow[];
  /** TCH-007 (082): the reader's own author seat, or null. */
  authorSeat: AuthorSeatExportRow | null;
  /** 0307 (125): the reader's free-access passes, ended ones too. */
  accessPasses: AccessPassExportRow[];
  /** COH-016 (086): the reader's calendar feed status, or null when there is no token. */
  calendarFeed: CalendarFeedExportRow | null;
  telegramLink: TelegramLinkExportRow | null;
  /** VOICE-016 (098): the reader's transcripts and analyses, hidden ones too. */
  voiceAnalyses: VoiceAnalysisExportRow[];
  /** PROG-012 (112): the reader's notebook. */
  notebook: NotebookExport;
  /** VOC-002 (136): the reader's words, from `my_vocabulary` (vocabularyExportRows). */
  vocabulary: VocabularyExportRow[];
};

/**
 * Assembles the export document.
 *
 * Kept pure and separate from the route so the shape can be tested without a
 * database. The route's only job is to fetch the caller's own rows and hand
 * them here.
 */
export function buildExportPayload(
  src: ExportSources,
  achievementMeta: readonly {
    id: string;
    title: string;
    description: string;
    category: string;
    xpReward: number;
  }[],
) {
  return {
    meta: {
      format: "colloquiz.account-export",
      format_version: EXPORT_FORMAT_VERSION,
      exported_at: src.exportedAt.toISOString(),
      account_id: src.accountId,
      // Not stored in profiles — it lives on the auth user.
      email: src.email,
      notes:
        "This file contains the data held about this account. It covers the account's " +
        "own records only; content shared with groups is included as membership, not " +
        "as the group's full contents.",
    },

    profile: src.profile ?? null,

    quiz_results: src.results,

    // Stored rows carry only the achievement id; the human-readable title and
    // description live in the app's catalogue, so join them in here rather than
    // exporting opaque slugs.
    achievements: src.achievements.map(row => {
      const meta = achievementMeta.find(a => a.id === row.achievement_id);
      return {
        achievement_id: row.achievement_id,
        title: meta?.title ?? null,
        description: meta?.description ?? null,
        category: meta?.category ?? null,
        xp_reward: meta?.xpReward ?? null,
        unlocked_at: row.unlocked_at,
      };
    }),

    group_memberships: src.memberships.map(row => {
      // PostgREST types an embedded resource as an array; this one is a to-one FK.
      const embedded = Array.isArray(row.groups) ? row.groups[0] : row.groups;
      const group = (embedded ?? null) as {
        name?: string;
        description?: string | null;
        created_at?: string;
      } | null;
      return {
        group_id: row.group_id,
        group_name: group?.name ?? null,
        group_description: group?.description ?? null,
        group_created_at: group?.created_at ?? null,
        my_role: row.role,
        joined_at: row.created_at,
      };
    }),

    // get_my_duels() is SECURITY DEFINER and keys off auth.uid() internally, so
    // it self-scopes. It reports the opponent's display name and the outcome,
    // never a rating number — player_ratings is unreadable even by its owner by
    // design (017), so no rating can appear here.
    duel_history: src.duels,

    // English-course practice attempts (ANON-003). Keyed the same way the
    // player stores them locally before an account exists (0018/0063):
    // lesson_version_id + block_id, not a course/lesson name — the reader's
    // own record of what they attempted and scored, not a human-readable
    // course catalogue.
    lesson_attempts: src.lessonAttempts.map(row => ({
      attempt_id: row.id,
      lesson_version_id: row.lesson_version_id,
      block_id: row.block_id,
      earned: row.earned,
      possible: row.possible,
      response: row.response ?? null,
      recorded_at: row.created_at,
    })),

    // ANON-009 (docs/decisions/0081): written once at signup, absent for an
    // account created before it shipped or under a GPC/DNT opt-out.
    signup_acquisition: src.signupAcquisition ? exportSignupAcquisition(src.signupAcquisition) : null,

    // PROG-001 (docs/decisions/0101): one row per lesson opened while signed in.
    lesson_opens: src.lessonOpens.map(exportLessonOpen),

    // PROG-026 (docs/decisions/0310): one row per audio clip heard while
    // signed in (or carried over at sign-up). `source` tells a measured
    // listen ('played') from one written by the 127 backfill ('backfill').
    lesson_listens: src.lessonListens.map(exportLessonListen),

    // COH-002 (docs/decisions/0093, 0105): course-level grants (comps, test
    // accounts, future purchases) and cohort run enrolments. Revoked rows are
    // kept, with their revoked_at: they are part of the reader's record.
    course_entitlements: src.courseEntitlements.map(exportCourseEntitlement),
    // PAY-004 (docs/decisions/0315): the reader's orders through lava, every
    // status, with the receipt email they gave. A purchase's entitlement is in
    // course_entitlements above, its source_ref the order id here.
    payment_orders: src.paymentOrders.map(exportPaymentOrder),
    cohort_enrolments: src.runEnrolments.map(exportRunEnrolment),

    // COH-003 (docs/decisions/0107): the invites this reader claimed, with
    // the contact label the author wrote (privacy-policy.md section 8: "an
    // invite contact label is included once you have claimed it"). Read
    // through my_claimed_run_invites (059); run_invites has no grants.
    claimed_invites: src.claimedInvites.map((row) => ({
      invite_id: row.invite_id,
      run_id: row.run_id,
      enrolment_id: row.enrolment_id,
      tier: row.tier,
      invitee_name: row.invitee_name,
      invitee_contact: row.invitee_contact,
      claimed_at: row.claimed_at,
      revoked_at: row.revoked_at,
    })),

    // VOICE-004 (docs/decisions/0110): every voice take this reader sent,
    // with a copy of the audio (privacy-policy.md section 8: "The export
    // includes a copy of your voice recordings") and the author's written
    // feedback once published. A take removed by the 6-month purge keeps its
    // row with removed_at set and no audio.
    voice_submissions: src.voiceSubmissions.map((row) => exportVoiceSubmission(row, src.voiceAudio)),

    // VOICE-016 (docs/decisions/0195; 0156 Decision 7; privacy-policy.md section 8): the
    // transcript and AI analysis of each take, keyed by submission_id as in
    // voice_submissions. Read through my_voice_analyses_export (098): the owner's RLS
    // hides a withdrawn analysis from the app, but it is still the reader's data, so
    // it is here with hidden_at set. Not exported: our token usage, the internal
    // failure string, and who hid it. A purged take's analysis is gone with its audio.
    voice_analyses: src.voiceAnalyses.map((row) => ({
      submission_id: row.submission_id,
      status: row.status,
      kind: row.instruction,
      transcript: row.transcript,
      analysis: row.result ?? null,
      prompt_version: row.prompt_version,
      model: row.model,
      compared_with_submission_id: row.baseline_submission_id,
      withdrawn_at: row.hidden_at,
      created_at: row.created_at,
      finished_at: row.finished_at,
    })),

    // PROG-012 (docs/decisions/0236 section 8; privacy-policy.md section 8): the notebook. Copied
    // rows outlive the recording's audio and analysis; `phrase_key` is an index, not the reader's
    // text, so it is left out.
    notebook: {
      entries: src.notebook.entries.map((e) => ({
        entry_id: e.id,
        kind: e.kind,
        submission_id: e.submission_id,
        course_id: e.course_id,
        course_title: e.course_title,
        lesson_id: e.lesson_id,
        lesson_title: e.lesson_title,
        phrase: e.phrase,
        quote: e.quote,
        exact: e.exact,
        correction: e.correction,
        explanation: e.explanation,
        note: e.note,
        created_at: e.created_at,
        updated_at: e.updated_at,
      })),
      summaries: src.notebook.summaries.map((s) => ({
        submission_id: s.submission_id,
        kind: s.kind,
        course_id: s.course_id,
        course_title: s.course_title,
        lesson_id: s.lesson_id,
        lesson_title: s.lesson_title,
        summary: s.summary,
        next_step: s.next_step,
        goal: s.goal,
        taken_at: s.taken_at,
      })),
    },

    // VOC-002 (docs/decisions/0332; privacy-policy.md section 8): the reader's Vocabulary, every
    // word with its note. Where a translation came from is the reader's record; the clip's
    // storage key is not, and is left out. VOC-004 (0350 Decision 8, format 21): the clip's
    // public URL, built here by the one helper, so the reader gets something that plays.
    vocabulary: src.vocabulary.map((w) => ({
      word_id: w.id,
      phrase: w.phrase,
      translation: w.translation,
      translation_source: w.translation_source,
      // VOC-014 (docs/decisions/0359, format 22): VOC-013's meaning and second example with
      // where each came from, null when absent, so the file keeps up with the Study card.
      meaning: w.meaning ?? null,
      meaning_source: w.meaning_source ?? null,
      example: w.example ?? null,
      example_source: w.example_source ?? null,
      note: w.note,
      sentence: w.context,
      origin: w.origin,
      course_id: w.course_id,
      course_title: w.course_title,
      lesson_id: w.lesson_id,
      lesson_title: w.lesson_title,
      study_box: w.box,
      study_box_changed_at: w.box_changed_at,
      in_quiz_rule: w.fits_rule,
      pronunciation_url: vocabClipUrl(w.audio_key),
      created_at: w.created_at,
    })),

    // WRITE-005 (docs/decisions/0225 Decisions 10 and 14): every written answer this reader
    // sent, the route it took ("cohort": the course's authors; "teacher": a linked teacher)
    // and the teacher's PUBLISHED feedback. The teacher is not named: the route is all the
    // reader's record needs, and a teacher's own data is not the reader's.
    written_answers: src.writingSubmissions.map(exportWrittenAnswer),

    // WRITE-009 (docs/decisions/0313; privacy-policy.md section 8): every text this reader checked
    // with AI, as it was checked, and the feedback made from it. A failed check carries its status
    // and no feedback; the failure detail and the token usage are not the reader's record and are
    // not readable under their session (129's column grant).
    writing_checks: src.writingChecks.map(exportWritingCheck),

    // COH-008 (docs/decisions/0112): the author's final comment per run
    // enrolment, published only. RLS returns a learner only published rows,
    // but an editor of the course also reads drafts (061), so a learner who
    // edits the course they joined would otherwise export a draft.
    final_comments: src.finalComments.filter((row) => row.published_at).map(exportFinalComment),

    // TCH-001 (docs/decisions/0148; privacy-policy.md section 8): the links
    // this reader is the STUDENT in, ended ones too. Read through
    // my_teacher_links (076); the table has no grants. The teacher's side is
    // not exported: those rows describe other people.
    teacher_links: src.teacherLinks.map((row) => ({
      link_id: row.link_id,
      teacher_name: row.teacher_name,
      source: row.source,
      linked_at: row.linked_at,
      ended_at: row.ended_at,
      ended_by: row.ended_by,
    })),

    // TCH-002 (docs/decisions/0149; 0144 Q2): the names of the groups a
    // teacher has put this reader in, the one place a student sees them.
    // Read through my_group_memberships (077); names and the teacher only,
    // never the other members.
    teacher_groups: src.teacherGroups.map((row) => ({
      group_name: row.group_name,
      teacher_name: row.teacher_name,
      added_at: row.added_at,
    })),

    // TCH-004 (docs/decisions/0151; privacy-policy.md section 8): the
    // conversations the reader is the STUDENT in, ended links included
    // (a closed conversation is still theirs). Read through
    // my_conversations_export (079); the tables have no grants. The teacher's
    // side is not exported: those rows describe other people.
    teacher_conversations: exportConversations(src.conversations),

    // TCH-005 (docs/decisions/0152; privacy-policy.md section 8): the homework
    // that currently applies to the reader, from my_homework_export (080). The
    // teacher's name and the content's titles; no other recipient.
    homework: src.homework.map((row) => ({
      teacher_name: row.teacher_name,
      course_title: row.course_title,
      lesson_title: row.lesson_title,
      due_on: row.due_on,
      note: row.note,
      assigned_at: row.assigned_at,
    })),

    // TCH-007 (docs/decisions/0154 Decision 8): the reader's own author seat,
    // from my_author_seat_export (082): kind, public name, expiry, and the
    // admin's notes about it, which are data about this account. null for
    // anyone without a seat. Nobody else's seat is ever returned.
    author_seat: src.authorSeat
      ? {
          kind: src.authorSeat.kind,
          public_name: src.authorSeat.public_name,
          expires_at: src.authorSeat.expires_at,
          notes: src.authorSeat.notes,
          granted_at: src.authorSeat.created_at,
        }
      : null,

    // docs/decisions/0307: the reader's own free-access passes, from
    // my_access_passes_export (125), with the admin's note, which is data
    // about this account.
    access_passes: src.accessPasses.map((row) => ({
      given_by: row.via,
      note: row.note,
      since: row.claimed_at,
      ended_at: row.revoked_at,
    })),

    // COH-016 (docs/decisions/0160; privacy-policy.md section 8): whether the
    // reader has a calendar feed address and when it was made. NEVER the address:
    // only its hash is stored (086), so there is nothing to export, and the
    // status function does not return the hash either.
    calendar_feed: src.calendarFeed
      ? { enabled: true, created_at: src.calendarFeed.created_at }
      : { enabled: false, created_at: null },

    // COH-010 (docs/decisions/0173; privacy-policy.md section 8): the chat the bot
    // messages, with the language and time zone saved at link time. The link token
    // is not here: only its hash is stored, and it is single-use.
    telegram_reminders: src.telegramLink
      ? {
          chat_id: String(src.telegramLink.chat_id),
          language: src.telegramLink.lang,
          time_zone: src.telegramLink.time_zone,
          linked_at: src.telegramLink.linked_at,
          stopped_at: src.telegramLink.stopped_at,
        }
      : null,
  };
}

/** Flat message rows (ordered by conversation, then time) to one entry per conversation. */
function exportConversations(rows: readonly ConversationExportRow[]) {
  const byId = new Map<
    string,
    {
      conversation_id: string;
      teacher_name: string;
      open: boolean;
      messages: {
        message_id: string;
        from: string;
        content: unknown;
        attachment: unknown;
        sent_at: string;
        read_at: string | null;
      }[];
    }
  >();
  for (const row of rows) {
    let conv = byId.get(row.conversation_id);
    if (!conv) {
      conv = { conversation_id: row.conversation_id, teacher_name: row.teacher_name, open: row.is_open, messages: [] };
      byId.set(row.conversation_id, conv);
    }
    conv.messages.push({
      message_id: row.message_id,
      from: row.author,
      content: row.body ?? null,
      // TCH-006 (privacy-policy.md section 8): a frozen copy of the exercise,
      // and the answer if the student included it. Whole, as stored.
      attachment: row.attachment ?? null,
      sent_at: row.created_at,
      read_at: row.read_at,
    });
  }
  return [...byId.values()];
}

function exportFinalComment(row: FinalCommentRow) {
  const run = firstEmbedded<{ title?: string | null; starts_at?: string; ends_at?: string }>(row.course_runs);
  const course = firstEmbedded<{ slug?: string; title?: string }>(row.courses);
  return {
    enrolment_id: row.enrolment_id,
    run_id: row.run_id,
    run_title: run?.title ?? null,
    run_starts_at: run?.starts_at ?? null,
    run_ends_at: run?.ends_at ?? null,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    content: row.body ?? null,
    published_at: row.published_at,
    updated_at: row.updated_at,
  };
}

function exportWritingCheck(row: WritingCheckExportRow) {
  const lesson = firstEmbedded<{ slug?: string; title?: string }>(row.lessons);
  const course = firstEmbedded<{ slug?: string; title?: string }>(row.courses);
  return {
    check_id: row.id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    lesson_slug: lesson?.slug ?? null,
    lesson_title: lesson?.title ?? null,
    block_id: row.block_id,
    lesson_version_id: row.lesson_version_id,
    text: row.body,
    status: row.status,
    feedback: row.status === "done" ? (row.result ?? null) : null,
    prompt_version: row.prompt_version,
    model: row.model,
    checked_at: row.created_at,
    finished_at: row.finished_at,
  };
}

function exportWrittenAnswer(row: WritingSubmissionRow) {
  const lesson = firstEmbedded<{ slug?: string; title?: string }>(row.lessons);
  const course = firstEmbedded<{ slug?: string; title?: string }>(row.courses);
  const feedback = firstEmbedded<{ body?: unknown; published_at?: string | null; updated_at?: string }>(
    row.writing_feedback,
  );
  return {
    submission_id: row.id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    lesson_slug: lesson?.slug ?? null,
    lesson_title: lesson?.title ?? null,
    block_id: row.block_id,
    lesson_version_id: row.lesson_version_id,
    sent_to: row.enrolment_id ? "cohort" : "teacher",
    answer: row.body,
    submitted_at: row.submitted_at,
    updated_at: row.updated_at,
    feedback:
      feedback && feedback.published_at
        ? { content: feedback.body ?? null, published_at: feedback.published_at, updated_at: feedback.updated_at ?? null }
        : null,
  };
}

function exportVoiceSubmission(row: VoiceSubmissionRow, audio: Readonly<Record<string, string>>) {
  const lesson = firstEmbedded<{ slug?: string; title?: string; courses?: unknown }>(row.lessons);
  const course = firstEmbedded<{ slug?: string; title?: string }>(lesson?.courses);
  const feedback = firstEmbedded<{ body?: unknown; published_at?: string | null; updated_at?: string }>(
    row.voice_feedback,
  );
  return {
    submission_id: row.id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    lesson_slug: lesson?.slug ?? null,
    lesson_title: lesson?.title ?? null,
    block_id: row.block_id,
    lesson_version_id: row.lesson_version_id,
    submitted_at: row.submitted_at,
    removed_at: row.purged_at,
    content_type: row.content_type,
    size_bytes: row.size_bytes,
    audio_base64: audio[row.id] ?? null,
    feedback:
      feedback && feedback.published_at
        ? { content: feedback.body ?? null, published_at: feedback.published_at, updated_at: feedback.updated_at ?? null }
        : null,
  };
}

/** PostgREST types an embedded resource as an array; these are to-one FKs. */
function firstEmbedded<T>(value: unknown): T | null {
  const embedded = Array.isArray(value) ? value[0] : value;
  return (embedded ?? null) as T | null;
}

function exportLessonOpen(row: LessonOpenRow) {
  const lesson = firstEmbedded<{ slug?: string; title?: string; courses?: unknown }>(row.lessons);
  const course = firstEmbedded<{ slug?: string; title?: string }>(lesson?.courses);
  return {
    lesson_id: row.lesson_id,
    lesson_slug: lesson?.slug ?? null,
    lesson_title: lesson?.title ?? null,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    first_opened_at: row.first_opened_at,
    last_opened_at: row.last_opened_at,
  };
}

function exportLessonListen(row: LessonListenRow) {
  const version = firstEmbedded<{ lesson_id?: string; lessons?: unknown }>(row.lesson_versions);
  const lesson = firstEmbedded<{ slug?: string; title?: string; courses?: unknown }>(version?.lessons);
  const course = firstEmbedded<{ slug?: string; title?: string }>(lesson?.courses);
  return {
    lesson_version_id: row.lesson_version_id,
    block_id: row.block_id,
    lesson_id: version?.lesson_id ?? null,
    lesson_slug: lesson?.slug ?? null,
    lesson_title: lesson?.title ?? null,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    first_listened_at: row.first_listened_at,
    source: row.source,
  };
}

function exportCourseEntitlement(row: CourseEntitlementRow) {
  const course = firstEmbedded<{ slug?: string; title?: string }>(row.courses);
  return {
    course_id: row.course_id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    source: row.source,
    source_ref: row.source_ref,
    granted_at: row.granted_at,
    revoked_at: row.revoked_at,
  };
}

function exportPaymentOrder(row: PaymentOrderExportRow) {
  const course = firstEmbedded<{ slug?: string; title?: string }>(row.courses);
  return {
    order_id: row.id,
    course_id: row.course_id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    currency: row.currency,
    amount_minor: row.amount_minor,
    status: row.status,
    refunded_or_disputed_minor: row.reversed_minor,
    receipt_email: row.receipt_email,
    lava_invoice_id: row.lava_invoice_id,
    created_at: row.created_at,
    paid_at: row.paid_at,
    reversed_at: row.reversed_at,
  };
}

function exportRunEnrolment(row: RunEnrolmentRow) {
  const run = firstEmbedded<{ title?: string | null; starts_at?: string; ends_at?: string; courses?: unknown }>(row.course_runs);
  const course = firstEmbedded<{ slug?: string; title?: string }>(run?.courses);
  return {
    enrolment_id: row.id,
    run_id: row.run_id,
    run_title: run?.title ?? null,
    run_starts_at: run?.starts_at ?? null,
    run_ends_at: run?.ends_at ?? null,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    tier: row.tier,
    enrolled_at: row.enrolled_at,
    revoked_at: row.revoked_at,
  };
}

function exportSignupAcquisition(row: SignupAcquisitionRow) {
  // PostgREST types an embedded resource as an array; this one is a to-one FK.
  const embedded = Array.isArray(row.courses) ? row.courses[0] : row.courses;
  const course = (embedded ?? null) as { slug?: string; title?: string } | null;
  return {
    source: row.source,
    course_id: row.course_id,
    course_slug: course?.slug ?? null,
    course_title: course?.title ?? null,
    recorded_at: row.created_at,
  };
}

/** colloquiz-export-2026-07-27.json */
export function exportFilename(now: Date): string {
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `colloquiz-export-${stamp}.json`;
}
