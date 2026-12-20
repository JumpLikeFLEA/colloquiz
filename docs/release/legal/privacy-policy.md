# Privacy Policy

**Colloquiz — https://colloquiz.app**

Version 1.20 · Last updated 2026-12-20

> **Source of truth.** This file is the canonical text. `app/(colloquiz)/(legal)/privacy/page.tsx`
> renders it; edit here first. Placeholders in `[BRACKETS]` must be filled before
> publication — a privacy policy without a real controller name and contact address is
> not compliant.
>
> **Not legal advice.** This is a standard-form GDPR/UK-GDPR policy written to match what
> the code actually does, verified against the repository. Have it reviewed if the
> service grows beyond a personal project.
>
> **Every change bumps the version and date.** Any edit to text that renders on
> /privacy (everything outside these maintainer blockquotes) raises the minor version
> and sets "Last updated" to the commit date, in the same commit. Section 13 promises
> this to users. See docs/decisions/0083-privacy-policy-versioning.md.
>
> **1.7 has been live since the deploy of 2026-10-21 (docs/decisions/0183 "Hosted"); 1.8
> corrects it (docs/decisions/0184, review of 2026-10-23).** Confirmed from the code on
> 2026-10-23:
> - the EU endpoint is used, and `/v2/upload` only on a local stack;
> - the provider reads an opaque copy, never a path that names the learner;
> - the transcript is deleted at AssemblyAI once it is stored;
> - what Anthropic receives (`lib/voice/analysis/request.ts`);
> - the "AI feedback" label on every state;
> - the per-task and daily caps (096);
> - the 180 s cap.
>
> Still the owner's to do before `VOICE_ANALYSIS_MODE` is `on` in production (OPS-027): put the
> AssemblyAI and Anthropic accounts whose keys production uses under the providers' standard
> terms, and keep hosted `VOICE_ANALYSIS_MODE` `off` until then. Do not write that we
> "opted out" of AssemblyAI's model-improvement programme until the owner has set it.
>
> **1.9 adds course imports from a file (docs/decisions/0205, approved 2026-10-24).**
> Production keeps `COURSE_IMPORT_MODE` unset (off) until 1.9 and subprocessors 1.6 are
> deployed. If `lib/courseImport/` or migration 103 changes what is sent or how long a copy
> lives, re-check sections 5 and 7.
>
> **1.11 adds written answers sent to a teacher (docs/decisions/0225 Decision 14, WRITE-004).**
> It must be published before migration 109 is applied to hosted: a written answer sent to a
> teacher is a new data category, which docs/decisions/0095 counts as material. The Telegram
> drafts of docs/decisions/0201 (OPS-029) were numbered 1.11 and subprocessors 1.8; they now
> apply as 1.15 and 1.10, merged by hand into this text (subprocessors stays 1.7 in this card). Section 8 lists written answers in the
> export, which WRITE-005 builds: push that card in the same sitting that applies 109 to hosted,
> so no answer exists while the export omits it. If `writing_submissions`, `writing_feedback` or
> `_writing_can_review` change who can read an answer, or an AI check is added (0225 Decision 13),
> re-check sections 3 to 5, 7 and 12.
>
> **1.12 adds the end-of-lesson comparison (docs/decisions/0229, VOICE-017).** It ships in the
> same push as VOICE-017's code, which is what sends the outline.
>
> **1.13 adds the notebook (docs/decisions/0235, 0236, OPS-043).** It must be published before
> PROG-012's migration is applied to hosted, because that migration copies feedback that already
> exists. Section 8 lists the notebook in the export, which PROG-012 builds: push that in the same
> sitting as the hosted apply. The linked teacher's view (PROG-020) and the delete control
> (PROG-016) come later, so the text says a teacher "may" see entries, and that we delete an entry
> on request. If PROG-018 keeps a phrase in the browser before sign-in, re-check section 3.4.
>
> **1.14 keeps why a correction was a mistake (docs/decisions/0300, PROG-025).** It must be
> published before migration 123 is applied to hosted, because 123 starts copying the
> explanation. Migration 124 copies it into corrections the notebook already holds; it is applied
> to hosted only on the owner's word. The retention row for copied entries is unchanged: the
> explanation is part of the entry and goes with it.
>
> **1.15 adds free access given by us (docs/decisions/0307).** Migration 125 stores nothing by
> itself: the first row is written when an admin gives access in Studio, which ships in the same
> push as this text. New wording, pending owner review.
>
> **1.16 adds the audio clips a learner listened to (docs/decisions/0310, PROG-026).** It must be
> published before migration 126 is applied to hosted, because 126 starts storing listens, and
> 127 writes listens for lessons learners had already finished (`source = 'backfill'`, shown as
> such in the export). Section 8 lists listens in the export, which PROG-026 builds. A listen
> is not shown to a course author or a teacher; whether a lesson is finished, which listens now
> decide, already was ("your activity in it", section 4). Approved by the owner 2026-12-11. 126 was
> applied to hosted the same day; 127 and 128 wait for PLAY-027 (docs/decisions/0311 "Hosted").
>
> **1.17 adds the AI check on writing (docs/decisions/0313, WRITE-006).** It must be published
> before migration 129 is applied to hosted, because 129 starts storing checked texts, and
> before `WRITING_ANALYSIS_MODE` is `on` in production. Section 8 lists checks in the export,
> which WRITE-009 builds: push that in the same sitting as the hosted apply. Confirm what
> Anthropic receives against `lib/writing/analysis/request.ts` before publishing. Nobody but the
> learner reads a check yet; a Studio view (a follow-up card) re-checks sections 5 and 12. New
> wording, pending owner review.
>
> **1.18 lets course authors read AI writing checks (docs/decisions/0314).** It must be published
> before migration 130 is applied to hosted: 130 lets a course's editors read the finished checks
> on it, but only those created at or after the moment 130 is first applied
> (`_writing_checks_author_cutoff()`), so a text checked under 1.17's "only you see it" stays the
> learner's alone. Sections 3.1, 4, 5, 12 and 13. Section 13 says a change that "materially
> affects your rights" is announced in the app or by email before it takes effect: whether a new
> reader of future checks is such a change, and whether the "Check with AI" button should say who
> reads the result, was the owner's call before publishing. Approved by the owner 2026-12-14
> ("publish the privacy and apply migration"), with no in-app notice and the button unchanged.
>
> **1.19 adds Vocabulary (docs/decisions/0331, 0332, OPS-063).** It must be published before
> VOC-002's migration is applied to hosted, and before VOC-003 (Anthropic translation) or VOC-004
> (Google speech) reach production. Sections 3 to 9 and 12. Re-check before publishing, and
> correct in those cards if they ship differently: what Anthropic receives for a translation
> against VOC-003's request builder (the phrase, the sentence, our instruction; no user id); that
> VOC-004 calls Google through the EU endpoint `eu-texttospeech.googleapis.com` with the phrase
> text only (if the chosen voice is not served there, this text and subprocessors 1.11 change
> first); that `vocab_ai_claims` rows go after 48 hours (0332 section 1); and that only a phrase
> highlighted in lesson text (it has a source sentence) reads and writes the shared translation
> cache and the shared clip, while a typed phrase and a phrase added from Fixes (the learner's own
> speech) get a translation and a clip stored with that learner's word only, deleted with the word
> or the account (owner, 2026-12-18, 0332 section 4.4). Said phrases and what a linked teacher sees
> of the notebook were VOC-012's lines (1.20, below).
>
> **No in-app notice for 1.19 (owner, 2026-12-18, as for 1.18).** Vocabulary processes only words
> a learner saves after 1.19 takes effect. Own notes written before it are moved into Vocabulary
> by `_vocab_import_own_notes()` (0332 section 4.2) and translated from the course word list only:
> none is sent to Anthropic or Google until the learner edits the word or saves it again.
>
> **1.20 retires the phrases said in a recording (VOC-012, docs/decisions/0331 rulings 2 and 3).**
> Migration 141 stops `_notebook_copy` writing said rows, deletes the existing ones and re-emits
> `linked_student_notebook` with fixes only; this text is published with it, never ahead of or
> behind it. Sections 3, 4, 5 and 13. No in-app notice (0095): 1.20 only narrows what is kept and
> what a teacher sees, and adds no data, purpose, recipient or provider.

---

## 1. Who is responsible for your data

Colloquiz ("the Service") is operated by **Gleb Chernov**, an individual based in
**Serbia**, acting as the **data controller**. Because the Service is offered to users in
the United Kingdom and the European Economic Area, we process personal data in accordance
with the **UK and EU General Data Protection Regulation** (which apply to us under Art.
3(2) GDPR) as well as Serbia's Law on Personal Data Protection.

Contact for any privacy matter, including exercising the rights in section 8:
**privacy@colloquiz.app**

We are a small independent project and are not required to appoint a Data Protection
Officer.

## 2. Scope

This policy covers the Colloquiz web application at https://colloquiz.app and its
associated API. It does not cover any third-party site you reach by leaving the Service.

## 3. What we collect

We collect only what the Service needs to function. There is no advertising, no
profiling for advertising, no sale of personal data, and no automated decision-making
that produces legal or similarly significant effects. The automatic feedback on a voice
recording (section 12) is not such a decision; section 12 says why.

### 3.1 Data you give us

| Data | Where it comes from | Why |
| --- | --- | --- |
| Email address | Sign-up, or your Google account if you use it | Account identity, sign-in, password reset, service email |
| Password | Sign-up (stored only as a salted hash by our authentication provider — we never see it) | Sign-in |
| Display name / full name | Optional, Settings › Account | Shown to you; your public name appears on leaderboards and to members of groups you join |
| City | Optional, Settings › Account | Shown on your own profile only |
| Profile picture | Optional, Settings › Account | Shown to you and to members of groups you join |
| Your age confirmation | Sign-up | We only offer the Service to people aged 13 and over |
| Feedback and question reports | When you submit them | To fix problems and moderate the question bank |
| Telegram identity — if you sign in with Telegram: an identifier Telegram issues for this Service (not your Telegram account number), your name and your username, as Telegram returns them | Sign-in with Telegram | Account identity and sign-in. Instead of an email address, a Telegram account has a username, which is what a course author sees |
| Voice recordings — if you are signed in and send one for a voice task, in any course: the audio | You, in the voice task | So you get automatic feedback on it (section 12), so the course author can listen and, in a cohort course, answer in writing, and so you can compare your first and last recording |
| Files you import — if you are an author with the import permission and you upload a file to draft a course (PDF, Word, Markdown or plain text): the file, and the title, address and level you enter | You, in Studio | So the Service can draft a course from your file for you to review and edit (section 12) |
| Written answers — if you are signed in and press Send on a writing task that the author set to send answers: the text you wrote (up to 4,000 characters) | You, in the writing task | So the course author, or your teacher, can read it and write feedback. Only the people described in section 5 see it |
| Texts you check with AI — if you are signed in and press "Check with AI" on a writing task: the text you wrote (up to 4,000 characters), as it was when you pressed it | You, in the writing task | So you get automatic feedback on it (section 12). You see it, and so do the course's authors for a text checked after version 1.18 took effect (section 5) |
| Messages — if you write to a teacher you have linked to: what you write and, if you choose, a frozen copy of an exercise and your answer to it | You, in the messages page or the "Ask the teacher" link on an exercise | So you can ask your teacher a question about the content or a task. Only you and that teacher see it |
| Vocabulary — if you save words: each word or short phrase (up to 5 words), its Russian translation (one we add, or one you type), a note if you add one, the sentence of the lesson or correction you saved it from, the course and lesson, and the date. Notes you wrote in your notebook before Vocabulary existed are moved into it | You, in a lesson or the notebook | To keep the words you want to learn, and to let you practise them in the Quiz. Only you see them, and they are never shown to a teacher or a course author |
| Invite contact label — an author's note of a name and a contact (email or @telegram) for someone they invite to a course | The course author, not you | To send you the invite. Only the course author sees it |

### 3.2 Data created as you use the Service

| Data | Why |
| --- | --- |
| Quiz results — every attempt, the questions served, your answers, score and time | To show your progress, history and statistics, and to award XP and achievements |
| Experience points, level, daily streak, last activity date | Gamification features you can see on your dashboard |
| Achievements unlocked and when | Same |
| In-progress quiz sessions | So a quiz survives closing the browser and resumes where you left off |
| Group memberships and role, and questions or quizzes you author in a group | To run the collaborative-group features |
| Duel records — opponent, outcome, scores — and an internal skill rating | To run 1-v-1 duels and show a skill tier |
| Notifications and your notification preferences | To tell you about things that concern you inside the app |
| Quizzes you create or share, and share links you generate | To provide those features |
| English lesson practice-item attempts — each item you complete, its score, and which lesson block it belongs to | To score your lesson and show your progress, and, if you started before signing in, to carry that progress onto your account once you do |
| Your answers — for each practice item you complete while signed in, the answer you gave, in addition to its score | To show your answers back to you, to let a lesson resume where you left off, and, if you have linked to a teacher (section 5), to let that teacher see them |
| Teacher links — which teacher you linked to, when, and when and by whom it ended | To make the teacher features work only for people who chose them |
| Homework a linked teacher assigns you — the lesson or course, the optional due date and a note | To show you what your teacher asked for. A due date never locks a lesson |
| Private groups — a name a teacher gives to a set of their linked students, and whether you are in it | The teacher's own organisation of their students. You are not shown the group's name in the app |
| Calendar feed token — if you turn on "Subscribe in your calendar": a private web address for your dates | So your calendar app can show them. We store only a hashed form of the token |
| Telegram reminders — if you turn them on: the number of the Telegram chat where you pressed Start in our bot (your chat id), the language of the site and the time zone of your browser when you did, and when you turned reminders on and off | So the bot can message you about a course you joined. A one-hour link you press is stored only as a hashed token |
| English lesson opens — which lessons you opened while signed in, and when | To show you your progress, and to show the author of the course how learners move through it |
| English lesson listens — which audio clips in a lesson you listened to, and when. For a lesson you had already finished when we started recording this (December 2026), a note that we counted its clips as heard, marked as such | A lesson with audio counts as finished once its clips are heard, so this is how we show your progress. If you listened before signing in, it carries that progress onto your account once you do |
| Cohort enrolments — if you join a cohort course: the run, your tier, when you joined and, if it happened, when your access was ended (for example after a refund) | To give you access to the course and to open its lessons week by week |
| Free access — if we give you free access to the courses: that you have it, whether it was by email or by a link, when it started and ended, and a short private note we may keep about why | To open the courses for you, and to know who has free access |
| The author's written feedback on a voice task, and a final comment — if you join a cohort course | So you can read it under your recording |
| Feedback on a written answer — what the author or teacher writes about it, who wrote it, and when; you see it only once they publish it | So you can read it under your answer |
| Voice transcripts and AI feedback — for a voice recording you send: a text transcript of what you said (including filler words and false starts), the automatic feedback made from it, which instruction version and AI model made it, and a count of how many recordings of each task you have sent | To show you the feedback, to compare your first and last recording, and to keep the limits on how many recordings get feedback |
| AI feedback on a written text — for a text you check: the automatic feedback made from it, which instruction version and AI model made it, and when | To show you the feedback, and to keep the limit of one check per writing task and the daily limit |
| Notebook, copied from AI feedback — one correction per recording (what you said, a better way to say it, and why), and the AI summary with its goal or next step; each with the date, the course and the lesson. Feedback you already had when the notebook was added is copied too. Before version 1.20 the notebook also copied the phrases from the lesson that you said in a recording; those copies were deleted when 1.20 took effect | To give you one place to keep them, after the recording is gone. No new AI analysis is made for this |
| Vocabulary practice — for each word, where you are with it in Study ("Know it" or "Still learning") and when that last changed; and, for 48 hours, a count of the translations and pronunciations made for your words | To show you which words you are still learning, and to keep the daily limits on new translations and pronunciations. A Test score is not stored |
| Course imports — for each import: its status, the plan and the lessons the AI wrote, a report of what it changed or flagged, how many tokens each AI call used and which model and instruction version made them, and the reason if it failed | To show you its progress and the report, to apply the limits on how many imports you can start, and so we can fix problems |

**Your numeric skill rating is never shown to anyone, including you.** It is stored with
database permissions that make it unreadable outside the duel calculation itself; only a
coarse tier is displayed.

### 3.3 Technical data

Our hosting and database providers process standard server data — IP address, user agent,
request paths and timestamps — in their own operational logs, for delivering the Service
and for security. We do not build user profiles from this.

We use a privacy-focused, **cookieless** analytics service that records aggregate page
views and page-performance measurements. It does not use cookies, does not track you
across sites, and does not identify you.

For the English course platform, we also record a small number of usage events in our
own database: when someone opens the first page of a visit, starts or completes a
lesson, or signs up. Each event is tagged only with a coarse indication of how the
visitor arrived (for example, from an Instagram or Telegram post, or directly), and its
time is recorded only to the hour. These events are not linked to your account and carry
no cookie, fingerprint or other identifier. To remember the arrival channel for the rest
of a visit, your browser stores that single value in session storage, which is cleared
when you close the tab. If your browser sends a Global Privacy Control or Do Not Track
signal, we do not store it and record no arrival channel. To prevent abuse, your IP
address is briefly logged separately from the events, never stored with them, and
deleted automatically once it is no longer needed for that purpose.

Separately, when you create an account on the English course platform, we store with
your account, once, which course you signed up from (if you signed up from a course or
lesson page) and that same coarse arrival channel. This tells us which courses and
channels bring learners, so we can decide which courses to make next. It is recorded
only at sign-up and never updated afterwards, it is visible only to you (in your data
export) and to us, and it is deleted when you delete your account. If your browser
sends a Global Privacy Control or Do Not Track signal, nothing is recorded.

### 3.4 Cookies and similar technologies

We use **only strictly necessary cookies**:

| Cookie | Purpose | Lifetime |
| --- | --- | --- |
| `sb-*` (several) | Keep you signed in; refresh your session | Session / until sign-out or expiry |
| Theme preference | Remembers whether you chose light or dark mode | Persistent, local to your browser |

Because these are strictly necessary to provide a service you have explicitly requested,
they are exempt from the consent requirement under the ePrivacy Directive and its national
implementations. **We therefore do not show a cookie banner.** We set no advertising,
tracking or analytics cookies. If that ever changes, we will ask for your consent first.

Your browser's local storage is used for small interface conveniences (for example a
remembered tab, or your best time in the Quiz's Match game), which never leave your device. For the English course platform
specifically, it also holds the scores of practice items you complete, and which audio clips
you listened to, before you have an account. Once you sign in, those scores and listens are
uploaded to your account and then cleared from the browser. A writing task also keeps what you are typing there, on that device, so
a reload does not lose it. If the task sends answers to a teacher, that draft is removed
when you press Send and it succeeds. If the task is for practice only, or you are not signed
in, or no teacher or course author is set to receive your answer, the text stays on your device,
is never uploaded and is not read by anyone, unless you are signed in and press "Check with AI"
(section 5); you can clear it by clearing your browser's site data.

When you sign up by email, those scores and listens are also held briefly on our server, so they
reach your account even if you open the confirmation link on a different device or
browser. They are stored against a one-time code carried in your confirmation link; we
keep only a hashed form of that code. The stash is used up the first time the link is
opened. If the link is never opened, it stops working after 7 days and is deleted the
next time anyone signs up — not on a fixed schedule. The IP address of the request that
creates it is logged separately, only to prevent abuse, and deleted automatically after
one hour.

### 3.5 What we do not collect

We do not collect special-category data (health, race, religion, political opinions,
biometrics, sexual orientation), payment details, or precise location. We do not use voice recordings to recognise or identify you, so they are not biometric data. We collect no
payment details: paid courses are paid to the author through a third-party platform, and
we never see your card or account details there. Please do not put such information into free-text fields such as your display
name, feedback, notebook or Vocabulary notes, or into a file you import.

## 4. Why we process it, and our legal basis

| Purpose | Legal basis |
| --- | --- |
| Creating and running your account; providing quizzes, progress, groups, duels, and English lesson attempts and listens | **Contract** (Art. 6(1)(b)) — performance of our Terms of Service |
| Sending account email: confirmation, password reset | **Contract** |
| Temporarily linking English lesson scores and listens from before you signed up to your account, via the confirmation link you request at sign-up | **Contract** (Art. 6(1)(b)) — a step you request in order to enter into the contract |
| Keeping the Service secure, preventing abuse, moderating reported content | **Legitimate interests** (Art. 6(1)(f)) — running a safe service |
| Aggregate, non-identifying analytics to keep the Service working | **Legitimate interests** — we use privacy-preserving, cookieless tools, which we consider a minimal intrusion |
| Signing you in with Telegram, if you choose it | **Contract** (Art. 6(1)(b)) — the sign-in method you asked for |
| Opening the courses for you if we give you free access, and keeping a record of it | **Contract** (Art. 6(1)(b)) — providing the access you accepted or asked for |
| Running a cohort course you joined: your enrolments (run and tier), opening its lessons week by week, recording which lessons you opened, and your voice recordings with the author's written feedback and final comment | **Contract** (Art. 6(1)(b)) — providing the course you joined |
| Sending your voice recording to a speech-to-text provider and an AI provider, and showing you the feedback, when you press Send on a voice task | **Contract** (Art. 6(1)(b)) — voice feedback is a feature of the Service that you start yourself by pressing Send; nothing is sent to either provider before that |
| A course author hearing the recordings you send, and reading their transcripts and the AI feedback, in any course you take while signed in | **Contract** (Art. 6(1)(b)) in a cohort course you joined. In a free course or a course you were given access to, **legitimate interests** (Art. 6(1)(f)) — letting the author see whether the feedback is wrong, hide it, and improve the course; you can object (section 8) |
| Sending a file you chose to import to an AI provider, and drafting a course from it, when you press Start import | **Contract** (Art. 6(1)(b)) — a feature of the Service that an administrator enabled for your account and that you start yourself; nothing is sent before you press the button |
| A course author seeing, in a cohort course you joined, your email or Telegram username, your invite's contact label, how you found the course, and your activity in it | **Contract** (Art. 6(1)(b)) — running the course you joined |
| Storing the answers you give while signed in, so they can be shown back to you and a lesson can resume | **Contract** (Art. 6(1)(b)) — saving your answers and scores as part of your progress is part of the Service, as Terms section 4 describes. Where a reader holds that this goes beyond what the contract needs, **legitimate interests** (Art. 6(1)(f)) — giving you your answers back. You can object (section 8) |
| Keeping your notebook: copying corrections and summaries from your AI feedback, and storing the notes you write | **Contract** (Art. 6(1)(b)) — the notebook is part of the Service you get when you are signed in |
| Keeping your Vocabulary and your progress in Study; sending a word you save, with its sentence, to an AI provider for a translation, and the word alone to a speech provider for its pronunciation | **Contract** (Art. 6(1)(b)) — Vocabulary and the Quiz are part of the Service you get when you are signed in, and you start each of these steps yourself by saving a word; nothing is sent before you save it |
| Sending a written answer when you press Send on a writing task, so the course author (in a cohort course you joined) or your teacher (if you are linked to one who edits the course or assigned the lesson) can read it and write feedback | **Contract** (Art. 6(1)(b)) — in a cohort course, the written feedback the course promises; for a linked teacher, the teacher relationship you asked for by linking (the next row). It is a feature you start yourself by pressing Send; nothing is sent while you type, and a practice answer is never sent |
| Sending a text you wrote in a writing task to an AI provider, and showing you the feedback, when you press "Check with AI" | **Contract** (Art. 6(1)(b)) — feedback on writing is a feature of the Service that you start yourself by pressing the button; nothing is sent while you type |
| Showing the course's authors a text you checked with AI and its feedback (section 5) | **Legitimate interests** (Art. 6(1)(f)) — the author sees how learners answer the course's writing tasks and whether the AI feedback on them is right, so they can fix a task or the course. Only a finished check, and only one made after version 1.18 took effect. You can object (section 8) |
| A teacher you have linked to seeing your answers, your scores and part of your notebook (section 5), writing to you, grouping you and assigning you homework | **Contract** (Art. 6(1)(b)) — the teacher relationship you asked for by linking, after the app has told you what the teacher will see. We considered consent and did not choose it: a link made by claiming a run invite is a step to join a course you have chosen, so consent to it would not be freely given. You can leave a link at any time whatever the basis (section 5) |
| The calendar feed, if you turn it on | **Contract** (Art. 6(1)(b)) — a feature of the Service that you switch on yourself; turning it off, or replacing the address, stops it |
| Messaging you in Telegram about a course you joined, if you turn reminders on | **Contract** (Art. 6(1)(b)) — a feature of the Service that you switch on yourself by pressing Start in our bot; you turn it off with the button in the app, with /stop in the bot, or by blocking the bot |
| A course author seeing, in a free course, your email or Telegram username, how you found the course, and your activity in it, including lesson opens | **Legitimate interests** (Art. 6(1)(f)) — helping the author run and improve the course and reach its learners. You can object (section 8) |
| An author's contact label for you before you have claimed an invite | **Legitimate interests** — sending the invite you were offered |
| Recording which course and arrival channel you signed up from | **Legitimate interests** — learning which courses and channels bring learners, so we know which courses to make; one record per account, never updated, and not recorded under Global Privacy Control or Do Not Track |
| Complying with legal obligations | **Legal obligation** (Art. 6(1)(c)) |

You may object to any processing based on legitimate interests — see section 8.

## 5. Who we share it with

We do not sell your personal data and we do not share it for anyone else's marketing.

We use the service providers ("processors") listed in **[Subprocessors](./subprocessors.md)**.
Each is bound by a data processing agreement and may process your data only on our
instructions.

Some information is visible to other users by design:

- Your **public name** and XP appear on leaderboards, unless you turn this off in
  Settings.
- Your public name, and your profile picture if set, are visible to members of any group
  you join, and to anyone you duel.
- Questions and quizzes you author inside a group are visible to that group.

Your email address is not shown to other learners.

**Telegram reminders.** If you turn them on, the bot sends you messages through Telegram,
so Telegram receives the text of each message (course and lesson titles and a link) and
your chat id, and can see that you use the bot. Telegram is listed in the
[subprocessors](./subprocessors.md). We do not send Telegram anything else about you.

**Teachers you link to.** A "teacher" is a course author you choose to link to, by opening their student link or by claiming an invite they created. Before you confirm, the app tells you what they will see. If you link:

- the teacher sees, for lessons in courses they edit and for lessons and courses they assigned you as homework (for a single assigned lesson, that lesson only), each of your attempts with the answer you gave to each exercise, its score, and your best score for the lesson, and the written answers you sent for those lessons (see "Written answers" below). They may also see, from your notebook, the corrections (with why each correction was needed) copied from your recordings in those lessons, and the AI summaries of those recordings (for a recording that is compared with an earlier one, only if the earlier one's lesson is also among those lessons). They never see the notes you write yourself. They do not see your answers in other lessons or courses, your quiz results or any other Colloquiz data;
- you and the teacher can write to each other in one conversation. Nobody else reads it. You can attach a frozen copy of an exercise, and your answer to it if you tick that box;
- the teacher can put you in private groups, which are their own labels, not shown to you in the app (they are included in your data export), other learners or other teachers, and can assign you homework;
- you can leave at any time in My courses › Your teachers, and the teacher can remove you. When a link ends, the teacher can no longer see your answers, written answers, scores or notebook entries, you are taken out of their groups, and they can no longer assign you homework. The conversation stays readable to both of you and takes no new messages. Copies of an exercise or answer you attached stay in it until you delete your account.

Storing your answers does not depend on a link: we store them for every signed-in learner, and only you, and teachers you are linked to as described above, can read them. If you never link, no teacher sees them.

**Written answers.** A writing task is never scored and is not part of your lesson score. If the author set it to send answers and you are signed in, pressing Send stores your text on our servers, and it goes to one of two places:

- in a cohort course you joined, to the authors of the course: anyone who can edit it;
- otherwise, if you are linked to a teacher who edits the course or assigned you the lesson, to the teachers for whom that is true. Nobody else is sent it. You are told on the task where your answer will go.

A reader sees the text, who sent it and when. You can edit it and send it again until feedback on it is published; we keep only the latest text, and after feedback is published the answer can no longer be changed. A feedback draft is not visible to you until it is published. Access is decided each time someone opens the answer: when a link ends, or the homework that made the lesson readable is deleted, that teacher stops seeing it at once. In a cohort course the authors keep access after the run ends, and after your access to the course is ended (for example after a refund), for as long as the answer exists. An answer you did not send, a practice task, and any task you open without being signed in, never reach us, unless you press "Check with AI" (below): the text stays on your device. No provider in the [subprocessors](./subprocessors.md) receives a written answer you send other than the ones that host the Service. We access written answers only to run the Service.

**AI check on writing.** If you are signed in and press "Check with AI" on a writing task, practice or not, we store the text as it is at that moment, and **Anthropic**, listed in the [subprocessors](./subprocessors.md), receives it with the task, the course's level, the lesson's title and description, the expressions the lesson practises, and our instruction, and returns the feedback. It does not receive your name, email or account details. The course's authors (see "Course authors" below) can read the text you checked and its feedback if you checked it after version 1.18 of this policy took effect; a text you checked before then stays visible only to you. A check that failed or has not finished is seen only by you. A teacher who does not edit the course does not see your checks, even when you also send the answer to them. Anthropic acts as our processor, does not train on what we send (section 12), and section 7 says how long it keeps it. Please do not write anything you would not want read by a machine, such as health details or other people's personal data. If you are not signed in, the button is not offered and nothing is sent.

**Your notebook.** You see all of it. A teacher you have linked to may see part of it, as described above; nobody else does. A course author who is not a teacher you linked to does not see your notebook, although the author of a course does see the AI feedback that entries from that course are copied from, for as long as that feedback is kept (see "Voice recordings" below). No provider in the [subprocessors](./subprocessors.md) receives your notebook other than the ones that host the Service. We access it only to run the Service.

**Your Vocabulary.** Only you see it: not a teacher you have linked to, not a course author, and no other learner. When you save a word, we look for its translation first in the course's own word list. If it has none, **Anthropic**, listed in the [subprocessors](./subprocessors.md), receives the word, the sentence you saved it from (if there is one) and our instruction, and returns a Russian translation. To voice a word, **Google Cloud Text-to-Speech**, also listed there, receives the word's text only, and returns an audio clip. Neither receives your name, email, account details, your note or anything you recorded.

What happens to the translation and the clip depends on where the word came from:

- **A word you highlight in a lesson's text** is the course's own wording. Its AI translation and its clip are kept without any link to you and reused for every learner who saves the same word (a translation, for the same word in the same lesson), so such a word may arrive already translated and voiced, and another learner may get the translation or the clip first made for yours, never knowing it was yours.
- **A word you type, or add from a correction in your notebook** (which comes from your own speech), is never shared: its translation and clip are stored with your word only, used for nobody else, and deleted with the word or your account.

A translation you type yourself always stays on your word only. Notes you wrote in your notebook before Vocabulary existed are moved into it and translated from the course's word list only; nothing about them is sent to Anthropic or Google until you edit the word or save it again. Anthropic acts as our processor and does not train on what we send (section 12); Google acts as our processor and does not log the text it voices (section 7).

**Dates and the calendar feed.** A teacher can add dated events (such as a test day) to a run or a group; they contain nothing about you and are shown to the people in that run or group. If you turn on the calendar feed, your calendar app (for example Google or Apple Calendar) fetches your dates from a private address and keeps them under its own terms. Anyone who has the address can read your dates, so do not share it; you can replace it at any time, which stops the old one working.

**Course authors.** In this policy, "the course author" means anyone who edits the
course. The author of a course you take while signed in, free or paid, sees your email
address or Telegram username; your invite's contact label (if you were invited); how you
found the course (the course and the arrival channel); and your activity in that course:
lessons opened and completed, recordings sent and answered, and your last activity. The
author also sees the texts you checked with AI in that course's writing tasks, with their
feedback, when you checked them after version 1.18 took effect ("AI check on writing" above).
The purpose is to run the course and contact you about it. The author also sees, for each
exercise, the average score of signed-in learners, shown only when at least 5 learners
attempted it, and, unless you have linked to that author as a teacher (below), never the score of an individual learner. For a cohort course you joined
this rests on contract; for a free course it rests on legitimate interests, and you can
object (section 8).

**Voice recordings** are heard by you and the course author. This holds for every
course: a cohort course, a free course and a paid course you were given access to. The
author also reads the transcript and the AI feedback made from your recording, and can hide
feedback that is wrong. Hiding it also removes what your notebook copied from it. Once the
recording has been deleted at the end of its retention period (section 7), the author can no
longer do this: only you can delete those entries, or we can if you ask us. If you have linked to that author as a teacher (above), the same
applies. We access recordings only to run the Service. They are never used for promotion.
When you press Send, two providers listed in the [subprocessors](./subprocessors.md) handle
your recording, and no one else does:

- **AssemblyAI** turns the audio into a transcript. We give it a short-lived private address
  from which it reads the audio. We send it no name or email; the address contains random
  identifiers.
- **Anthropic** receives the transcript, the task and the list of expressions the author
  wrote for it, and our instruction, and returns the feedback. For a final recording, and
  for an end-of-lesson recording (usually at the end of a course's free first lesson), it
  also receives the transcript of your first recording and the goal and main error from
  that recording's feedback, so it can compare the two. For an end-of-lesson recording it
  also receives an outline of the course's later lessons (their titles, descriptions and
  the expressions their speaking tasks practise), so the feedback can point to lessons that
  practise what it found. It does not receive the audio or your account details.

Both providers receive what you say, so please do not say anything in a recording that you
would not want written down, such as health details or other people's personal data.

Both providers act as our processors under their data processing terms. Neither uses what
we send it to train models (section 12), and section 7 says how long each keeps it. If you
are not signed in, a recording stays on your device and is never uploaded: no provider
receives it.

**Course imports.** If you are an author with the import permission and you import a file,
**Anthropic** receives all of it: the whole PDF, or the whole text of a Word, Markdown or
text file (we leave out a Word file's images). With it go the title, address and level you
entered, our instructions, and parts of what the model has already written for the same
import, such as its plan. We add nothing about you: no name, email or account identifier,
and not the name of your file. Whatever the file itself contains goes as it is, including
any author details a PDF keeps in its document properties, so please do not import a file
that contains other people's personal data, such as students' names and contact details,
or health details. Anthropic acts as our processor and does not train on what we send
(section 12); section 7 says how long it keeps it. The result is a new draft course in your
Studio, and nothing is published until you publish it.

**Invite contact labels** are seen only by the course author. **Cohort enrolments** and
**lesson opens** are visible to you and to the course author. The author's **written
feedback and final comment** are visible to you and to the author. If you sign in with
Telegram, Telegram is a provider of that sign-in, listed in the subprocessor list, and
your **Telegram identity** is visible to us and, as a username, to the author of a course
you take.

We will disclose data if legally compelled to do so, and will tell you unless prohibited.

## 6. Where your data is held

The Service is hosted in the **European Union** (Dublin, Ireland). Our database and
authentication provider stores your data in **Ireland (`eu-west-1`)**.

We (the operator) are based in **Serbia**, a country outside the EEA for which the
European Commission has not issued an adequacy decision. Some subprocessors are also
established outside the EEA. Where personal data is transferred to us or to them, the
transfer relies on the European Commission's **Standard Contractual Clauses** and, where
applicable, the **EU–US Data Privacy Framework**. Details are in the
[subprocessor list](./subprocessors.md). In particular, **AssemblyAI** transcribes recordings through its European endpoint. It says
that endpoint processes and stores audio and transcripts in the EU. It stores its account
and usage data in the United States, and its staff outside the EU may access a recording or
transcript when handling an incident or a support request, under the transfer terms of its
data processing addendum. **Anthropic**, which handles transcripts and imported files, does not state where it
processes them, so we treat that as a transfer outside the EEA under the Standard
Contractual Clauses in its data processing addendum. **Google Cloud Text-to-Speech** voices
your words through its European endpoint, which Google says keeps the data it processes within
the EU.

## 7. How long we keep it

| Data | Retention |
| --- | --- |
| Account and profile data | Until you close your account |
| Quiz results, achievements, XP | Until you close your account; afterwards retained in **anonymised** form (no name, no email, not linked to you) so that aggregate statistics and other users' group and duel records stay intact |
| In-progress quiz sessions | Deleted on completion, on abandonment, or after a period of inactivity |
| Notifications | Deleted when your account is closed |
| Feedback and question reports | Up to 24 months, so we can track recurring problems |
| Provider server logs | Per the provider's own policy, typically days to a few weeks |
| English lesson practice attempts | Until you close your account; then **deleted outright**, not anonymised — see section 9 |
| Signup source (the course and arrival channel you signed up from) | Until you close your account; then **deleted outright** |
| Telegram identity | Until you close your account; then erased with your profile details |
| Voice recordings | A recording you replace is deleted when you replace it. In a cohort course, all recordings are deleted 6 months after the end of the run. In any other course, a recording is deleted 6 months after you sent it. In both cases a recording is also deleted when you delete your account, whichever comes first |
| Voice transcripts and AI feedback | The transcript and the full feedback are deleted together with the recording they were made from, at the same time and for the same reasons, except for the copies in your notebook (next row). The feedback on a later recording can quote short passages of your first recording; those quotes are deleted with that later feedback, unless a summary copied to your notebook contains one |
| Notebook entries copied from AI feedback | Until you delete the entry (or ask us to) or close your account; then **deleted outright**. They are also deleted when you replace the recording they were copied from, or when the course author hides its feedback. They are kept when the recording is deleted at the end of its retention period, and after that only you can have them removed. A summary that compares two recordings belongs to the later one: if it quotes the earlier recording, replacing the earlier recording or hiding its feedback does not remove that quote |
| Notebook notes you wrote before version 1.19 | Moved into Vocabulary (next row): each note is deleted from the notebook once it has been copied there. A note that could not be copied (for example because you already had the same word) stays in the notebook until you delete it (or ask us to) or close your account; then **deleted outright** |
| Vocabulary: your words, their translations, notes and sentences, and your progress in Study | Until you delete the word or close your account; then **deleted outright** |
| The count of translations and pronunciations made for your words (kept to apply the daily limits) | 48 hours, or until you close your account, whichever comes first |
| AI translations and pronunciation clips of words highlighted in a lesson's text | Kept without any link to you, reused for every learner who saves the same word, and not deleted when you close your account, since nothing in them identifies you. A translation is deleted when the lesson it was made for is deleted |
| AI translations and pronunciation clips of words you typed or added from a correction | Stored with your word only; deleted when you delete the word or close your account |
| What Anthropic and Google keep of a word | Anthropic: its published policy is to delete inputs and outputs within 30 days of receipt, and to keep them for up to 2 years if a request is flagged as a violation of its usage policy. Google: its documentation says it does not log the text it voices or the audio it returns |
| The count of recordings you sent for each task (kept to apply the limits on AI feedback) | Deleted 6 months after you sent the recording, or when you delete your account, whichever comes first. If the feedback made from that recording is still kept (a cohort course keeps recordings until 6 months after the run ends), the count is deleted once the feedback is |
| What AssemblyAI and Anthropic keep of a voice recording | AssemblyAI: as soon as we have a transcript we ask AssemblyAI to delete it, and its documentation says the audio it read is deleted with the transcript. If that request fails, its documentation says it starts deleting a transcript automatically 30 days after it was made. It keeps some metadata for logging and billing. Anthropic: its published policy is to delete inputs and outputs within 30 days of receipt, and to keep them for up to 2 years if a request is flagged as a violation of its usage policy. |
| A file you import (our copy, and for a PDF the copy at Anthropic) | Deleted when the import finishes or fails, and when you delete your account. An import that stops without finishing is failed after 24 hours, and a daily clean-up then deletes any copy left behind, normally within about three days of the upload |
| Import records (status, plan, drafted lessons, report, token counts) | Until you delete your account; then **deleted outright**. Deleting the course does not delete them. The draft course itself is course content and is kept for as long as the course is |
| What Anthropic keeps of an import | A PDF stays in Anthropic's file storage until we delete it, which we do when the import ends (above). Anthropic's retention policy treats that storage as under our control rather than under its 30-day deletion; its documentation says a deleted file may still be used by a request running at that moment, and is then deleted under its data retention policy. Everything else an import sends, including the text of a Word, Markdown or text file, and Claude's answers: Anthropic's published policy is to delete inputs and outputs within 30 days of receipt or generation, and to keep them for up to 2 years if a request is flagged as a violation of its usage policy |
| The author's written feedback and final comment | Until you close your account; then **deleted outright** |
| Texts you checked with AI, and the AI feedback on them | Until you close your account; then **deleted outright**. Anthropic: its published policy is to delete inputs and outputs within 30 days of receipt, and to keep them for up to 2 years if a request is flagged as a violation of its usage policy |
| Written answers you sent, and the feedback on them | Until you close your account; then **deleted outright**. Ending a teacher link stops that teacher reading them (section 5) but does not delete them. The end of a run changes nothing: the course authors keep access. A text you did not send is only on your device, until you clear it |
| Invite contact labels | Once you claim the invite, kept with your enrolment and deleted when you delete your account. A label never claimed is deleted 30 days after the invite expires or is revoked |
| Cohort enrolments | Until you close your account; then **deleted outright** |
| Free access and the note about it | Until you close your account; then **deleted outright**. A link nobody used is deleted, with its note, 30 days after it expires or is cancelled |
| English lesson opens | Until you close your account; then **deleted outright** |
| English lesson listens | Until you close your account; then **deleted outright** |
| Your answers | Until you close your account; then **deleted outright** |
| Teacher links | Until you close your account; then **deleted outright**. Ending a link does not delete your answers |
| Messages, with any exercise or answer attached | Until you close your account; then **deleted outright** |
| Private groups and homework naming you | Until the link ends or you close your account, whichever comes first; then removed from the teacher's groups and homework |
| Calendar feed token | Until you replace it or close your account |
| Telegram reminders (chat id, language, time zone, dates) | Until you close your account; then **deleted outright**. Turning reminders off, /stop or blocking the bot stops the messages and marks the link as stopped; the row stays until you close your account, or until you turn reminders on again. A link you did not use is deleted when you turn reminders off or make a new one |
| Cross-device claim stash (pre-signup lesson scores held server-side) | Deleted when the confirmation link is first used; if never used, unusable after 7 days and deleted at the next sign-up after that |
| IP address logged when creating a cross-device claim stash | 1 hour |

## 8. Your rights

Under the GDPR / UK GDPR you have the right to:

- **Access** your data, and to receive a **portable copy**. You can do this yourself,
  immediately: **Settings › Data and privacy › Export my data** produces a complete JSON
  file of your profile, results, achievements, group memberships, duel history,
  English lesson practice attempts with the answers you gave, the course and channel you signed up from, your teacher links, your conversations with teachers, the names of any private groups a teacher has put you in, the homework assigned to you, whether you have a calendar feed (never its token), your Telegram reminders link (chat id, language, time zone and dates), the
  lessons you opened, the audio clips you listened to, your cohort enrolments, any free access we gave you with our note about it, your Telegram identity, and the author's
  written feedback and final comment, and the written answers you sent with the feedback published on them, the texts you checked with AI with their feedback, your notebook (the
  entries copied from AI feedback, the summaries and your own notes), and your Vocabulary (each word with its translation, note, sentence, course and lesson, and your progress in Study). The export includes a copy of your voice
  recordings with their transcripts and AI feedback, and an invite contact label is included once you have claimed it.
- **Rectify** inaccurate data — Settings › Account.
- **Erase** your data ("right to be forgotten") — **Settings › Data and privacy › Delete
  my account**. See section 9 for exactly what this does.
- **Restrict** or **object to** processing based on legitimate interests.
- **Withdraw consent** where we rely on it (we currently do not rely on consent for
  anything except optional profile fields you choose to fill in).
- **Complain** to a supervisory authority. You may complain to the authority in your
  country of residence — a list is at https://edpb.europa.eu/about-edpb/board/members_en
  — or, in the UK, to the ICO at https://ico.org.uk.

To exercise any right not available in the app, email privacy@colloquiz.app. We respond
within one month.

## 9. What deleting your account does

When you delete your account we, immediately and irreversibly:

- erase your name, public name, city and profile picture;
- remove your notifications, notification preferences and any in-progress quiz;
- remove you from all leaderboards;
- erase your English lesson practice attempts and the answers stored with them outright — see the contrast below;
- end your teacher links, delete your conversations with teachers in full (both sides, with anything attached), take you out of their groups and homework, and delete your calendar feed token and your Telegram reminders link;
- erase the record of which course and channel you signed up from;
- erase your voice recordings with their transcripts and AI feedback, your whole notebook (copied entries, summaries and your own notes), your Vocabulary with your progress in Study and the count kept for its daily limits, the written answers you sent and the feedback on them, the texts you checked with AI and their feedback, the author's written feedback and final comment, your
  cohort enrolments, any free access and the note about it, your lesson opens and listens, the invite contact label kept with your
  enrolment, and your Telegram identity;
- delete your course imports with the plan, lessons and report they stored, and any copy
  of an imported file still held, here or at Anthropic;
- close your sign-in — you can no longer access the account, and neither can anyone else.

We **retain your quiz results and any questions or quizzes you contributed, in
anonymised form**, with no link back to you. We do this because other people's data
depends on it: group members' quiz histories, shared questions other learners are
answering, and aggregate subject statistics would otherwise be destroyed or corrupted.
This is permitted under Art. 17(3) and Art. 89 — anonymised data is no longer personal
data. Your English lesson practice attempts, and the course data listed above, are different:
apart from the per-exercise averages described in section 5, which include no one's
identity, nothing in the Service reads your attempts, answers, recordings or
notebook except you, the author of the course (not the notebook) and, for attempts, answers
and part of the notebook, a teacher you have linked to. No
other user's record depends on them, so they are deleted outright rather than kept
anonymised. Once deleted, your attempts no longer count toward those averages.

If you would prefer a different outcome, email privacy@colloquiz.app and we will discuss what
is possible.

## 10. Security

Access to your data is enforced at the database level by row-level security policies, so
one account cannot read another's records even if the application had a bug. Passwords are
salted and hashed by our authentication provider and are never visible to us. Traffic is
encrypted in transit (TLS). Administrative access is limited to the operator.

No system is perfectly secure. If a breach affects your rights and freedoms, we will
notify the relevant supervisory authority within 72 hours and tell you directly where
required.

## 11. Children

The Service is for people aged **13 and over**. You must confirm your age when you sign
up. We do not knowingly collect data from anyone under 13. If you believe a child under 13
has created an account, email privacy@colloquiz.app and we will delete it.

If you are under 18, a parent or guardian should be aware of your use of the Service.

## 12. AI systems

We use AI systems in five places. None of them makes a decision about you.

**Quiz questions.** Some questions in the library are drafted with the help of an AI system
and then reviewed. **No personal data of yours is sent to that system** — it receives only
a subject and topic, and returns candidate questions. Your answers, results and profile are
never used for this.

**Feedback on a voice recording.** When you are signed in and press Send on a voice task,
two AI systems work on your recording:

1. A speech-to-text service (**AssemblyAI**) writes down what you said, keeping the filler
   words and false starts, because the feedback is about them. We ask it to transcribe only the first 3 minutes of a recording, so the feedback covers
   those 3 minutes.
2. A language model (**Anthropic's Claude**) reads that transcript and returns feedback:
   which of the expressions the author listed you used, one main error, what worked, a
   goal for next time, and, for a final or an end-of-lesson recording, how it compares with your
   first. Feedback on an end-of-lesson recording can also point to up to two later
   lessons of the course that practise something it found.

Every piece of this feedback is labelled **"AI feedback"**, and it can be wrong; the
transcript it is made from can contain mistakes too. It is not a grade, it is not
part of your lesson score, and it does not decide whether you complete a lesson or a course.
A cohort course keeps the author's own written feedback alongside it. The course author can
read it and hide feedback that is wrong; you then see that it was withdrawn and can send
again. We limit how many recordings of one task get feedback and how many a learner gets in
a day.

**Feedback on a written text.** When you are signed in and press "Check with AI" on a writing
task, a language model (**Anthropic's Claude**) reads your text and returns feedback: whether it
answers the task, what worked, its errors with one main error, which of the lesson's expressions
you used, an improved version of your text, and a goal for next time. It is labelled **"AI
feedback"** and can be wrong. It is not a grade, it is not part of your lesson score, and it does
not decide whether you complete a lesson or a course. Each writing task gets one check, and we
limit how many checks a learner gets in a day. The course's authors can read the text and the
feedback, as section 5 describes; they cannot change or hide it.

**Translating and voicing your words.** When you save a word to Vocabulary and the course's
word list has no translation for it, a language model (**Anthropic's Claude**) reads the word
and the sentence you saved it from and returns one Russian translation for its meaning there.
A speech service (**Google Cloud Text-to-Speech**) reads the word aloud in an American English
voice. A translation can be wrong; you can change it. We limit how many new translations and
pronunciations a learner gets in a day; past the limit, the word is saved and they follow later.

**Why this is not an "automated decision" under Art. 22 GDPR.** Art. 22 covers a decision
based solely on automated processing that has legal or similarly significant effects on
you. Neither kind of feedback decides anything: it grants or refuses no access, no certificate, no
price and no mark, and nothing in the Service changes for you whatever it says. It is
advice for your own study, which you can ignore, or replace by recording again.

**Drafting a course from your file.** If you are an author with the import permission, a
language model (**Anthropic's Claude**) reads the file you import and drafts a course from
it: lessons, exercises, answer keys and explanations. A draft can be wrong. It is a draft
course in your Studio that you read and edit before you publish it, and the import shows a
report of what it changed or could not do. It uses nothing about learners from the
Service and decides nothing about anyone.

**Training.** We do not use your recordings, transcripts, texts, words, feedback or imported files to train any model,
and no provider uses them for training. Anthropic's Commercial Terms say it may not
train models on customer content from its services. AssemblyAI's documentation says it does
not use files sent to its European servers for training, and we send every recording there.
Google's documentation says it does not log the text it voices.

**Written answers.** A written answer you send to a course author or a teacher is read by
people, as section 5 describes. It reaches an AI system only if you also press "Check with AI",
and then only as the text described above.

**Anonymous visitors** are not affected: without an account a recording or a text stays on
your device.

## 13. Changes to this policy

We will post any change here with a new version number and date. For a change that
materially affects your rights, we will tell you in the app or by email before it takes
effect. Version 1.7 added voice recordings in every course and the AI feedback in
section 12. Version 1.8 corrected what Anthropic receives for a final recording, and what AssemblyAI
keeps, where it keeps it, and why it does not train on recordings. Version 1.9 added
importing a course from a file, for authors who have the permission (sections 3 to 7, 9 and 12).
Version 1.10 removed Discord sign-in, which is no longer offered (section 3.1). Version 1.11
added written answers that you can send to a course author or a teacher, and the feedback
they write on them (sections 3 to 5, 7 to 9 and 12). Version 1.12 added feedback on an
end-of-lesson recording, which is compared with your first recording and can point to later
lessons of the course (sections 5 and 12). Version 1.13 added the notebook: copies of parts of
the AI feedback that are kept after the recording is deleted, notes you write yourself, and the
part of it a teacher you have linked to may see (sections 3 to 5 and 7 to 9). Version 1.14
keeps, with each correction copied to the notebook, why it was a mistake (sections 3 and 5).
Version 1.15 added free access that we may give you, and the note we may keep about it
(sections 3, 4 and 7 to 9). Version 1.16 added which audio clips you listened to in a lesson,
which now count towards finishing it (sections 3, 4 and 7 to 9). Version 1.17 added AI feedback
on a text you write in a writing task, when you ask for it (sections 3 to 5, 7 to 9 and 12).
Version 1.18 lets the course's authors read a text you check with AI after it took effect, and
its feedback; texts checked before then stay visible only to you (sections 3.1, 4, 5 and 12).
Version 1.19 added Vocabulary, the words you save with their translations and pronunciations,
and the Quiz; the notes you wrote in your notebook move into it; Google Cloud Text-to-Speech
joins the providers (sections 3 to 9 and 12). Version 1.20 stopped copying the phrases you said in
a recording into the notebook and deleted those already copied, so a teacher you have linked to no
longer sees them (sections 3 to 5).

---

_Questions? privacy@colloquiz.app._
