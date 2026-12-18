# Subprocessors

**Colloquiz — https://colloquiz.app** · Version 1.11 · Last updated 2026-12-18

These are the third parties that process personal data on our behalf. The
[Privacy Policy](./privacy-policy.md) links here. Keep this file current — adding a
processor is a change users are entitled to know about.

Each entry names what the provider actually touches in *this* codebase, so the list can be
verified rather than trusted.

---

## In use today

| Provider | Role | Personal data processed | Location | Transfer basis | Where it appears in the code |
| --- | --- | --- | --- | --- | --- |
| **Supabase** (Supabase Inc.) | Database, authentication, file storage | Everything: email, password hash, profile, results, groups, duels, notifications, avatars | Ireland (`eu-west-1`), EU | SCCs where applicable | `lib/supabase/*`, all `supabase/migrations/**` |
| **Vercel** (Vercel Inc.) | Application hosting, CDN, serverless execution | Request data in operational logs: IP, user agent, path, timestamp. Processes all request payloads in transit | Region `dub1` (Dublin, IE) | EU–US DPF / SCCs | `vercel.json` |
| **Resend** | Outbound email — **account mail only** (sign-up confirmation, password reset) | Email address, and the message content | EU/US | EU–US DPF / SCCs | Configured as custom SMTP **inside Supabase Auth**; the app holds no API key and sends no mail of its own |
| **Google Cloud Text-to-Speech** (Google Cloud EMEA Ltd., Dublin) | Pronunciation of a word a signed-in learner saves to Vocabulary — **only for a word not voiced before** | The text of the word only (up to 5 words, 40 characters). No name, email, account identifier, note or sentence. The clip returned is stored once in our storage without a user id and played to every learner who saves the same word. Google's documentation says it does not log customer text or audio sent to the service | The EU endpoint `eu-texttospeech.googleapis.com`, which Google's documentation says keeps data at rest and in use within Europe | Google's Cloud Data Processing Addendum, part of the Google Cloud terms accepted with the account; EU SCCs and the Data Privacy Framework where applicable. To be confirmed by the owner before VOC-004 goes live | VOC-004 (not built yet: its module and environment variable are added here when it lands). Retention: none at Google (its data logging page, read 2026-12-18); location: its regional endpoints page, read 2026-12-18 |
| **Google** (Google Ireland Ltd.) | OAuth sign-in — **only if the user chooses it** | Email address, account identifier, name and picture as returned by the provider | EU/US | EU–US DPF / SCCs | `app/(auth)/AuthScreen.tsx`, `app/auth/callback/route.ts` |
| **Telegram** (Telegram Messenger Inc.; EEA representative: European Data Protection Office, Brussels) | Sign-in, and reminder messages — **only if the user chooses them** | An identifier Telegram issues for this Service (not the Telegram account number), name and username, as Telegram returns them (printed in `docs/decisions/0098`). For reminders: the Telegram chat id of a user who pressed Start in the bot, and the text of the reminder messages sent to it (course and lesson titles, a link) | Outside the EEA | Sign-in: not applicable, we send Telegram no personal data; you sign in on Telegram's own page and Telegram sends us the fields listed. Reminders: we send the chat id and message text to Telegram's Bot API, only for users who turned reminders on; the transfer basis is for the owner to confirm before launch | `app/(colloquiz)/(auth)/AuthScreen.tsx`, `app/components/lesson-player/RegistrationOffer.tsx`, `app/auth/callback/route.ts`, `app/api/telegram/webhook/route.ts`, `lib/telegram/send.ts` |
| **AssemblyAI** (AssemblyAI Inc., New York, US) | Speech-to-text for voice tasks — **only for a take a signed-in learner sends** | The audio of the take, read from a short-lived private address we give it, and the transcript it returns with word timings. No name or email is sent; the address contains random identifiers. AssemblyAI stores account and usage data, and may process file names through its own subprocessors, in the US | Audio and transcripts: the EU endpoint `api.eu.assemblyai.com`, which its documentation says processes and stores them in AWS regions in the EU. Account and usage data: US. Its staff outside the EU may access data for an incident or a support request | AssemblyAI's DPA (effective 2026-01-22) forms part of its Terms of Service and needs no separate signature; it applies the EU SCCs (deemed entered into) or the Data Privacy Framework where the recipient is certified, and the UK SCCs | `lib/voice/*` (the transcription step), `ASSEMBLYAI_API_KEY`. Training: its documentation says files sent to its European servers are not used for training; every take goes there. Retention: we ask it to delete each transcript once received, and the audio it read goes with it; a transcript that is never deleted is deleted automatically from 30 days (its documentation) |
| **Anthropic** | Writes the AI feedback on a voice take from its transcript — **only for a take a signed-in learner sends** — and on a written text — **only for a text a signed-in learner checks with "Check with AI"** — and drafts a course from a file an author imports in Studio — **only for an author who has the import permission and starts an import** — and translates a word a signed-in learner saves to Vocabulary — **only when neither the course's word list nor an earlier translation has one** | The transcript, the task and the course author's list of expressions for it, and our instruction; for a final take and for an end-of-lesson take, also the learner's first transcript and the goal and main error from its analysis; for an end-of-lesson take, also an outline of the course's later lessons (titles, descriptions and the expressions their voice tasks listen for), which is course content, not personal data. No audio, name, email or account identifier. For a written text: the text the learner checked, the task, the course level, the lesson's title and description and the expressions the lesson practises, and our instruction; no name, email or account identifier. For a course import: the whole file (a PDF is uploaded to its Files API under the fixed name `source.pdf`; Word, Markdown and text are sent as text, Word without its images), the title, address and level the author typed, our instructions, and parts of what the model wrote in earlier steps of the same import (its plan, lesson titles). We add no name, email, account identifier or file name; whatever the file contains, including a PDF's document properties, goes as it is. For a Vocabulary translation: the word (up to 5 words, 40 characters), the sentence of the lesson or correction it was saved from, if any, and our instruction; no name, email, account identifier, note or recording. The translation returned is cached without a user id and reused for anyone who saves the same word in the same lesson | Not stated in its DPA; treated as outside the EEA | Anthropic's DPA is incorporated into its Commercial Terms (module two EU SCCs, UK and Swiss addenda; it does not mention the Data Privacy Framework). The Commercial Terms are accepted on first use of the API | `lib/voice/*` (the analysis step), `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL_VOICE`. Writing: `lib/writing/analysis/*`, `WRITING_ANALYSIS_MODEL`, the same key. Training: the Commercial Terms say "Anthropic may not train models on Customer Content from Services." Retention: inputs and outputs are deleted within 30 days, or kept up to 2 years if flagged as a usage-policy violation (Anthropic privacy centre, article dated 2026-07-01). Course import: `lib/courseImport/*`, `COURSE_IMPORT_MODEL`, the same key; the training sentence applies to it too. An uploaded PDF stays in the Files API until we delete it, which we do when the import ends, and a daily sweep (`app/api/cron/course-import-sweep`) deletes any left behind. The same privacy-centre article lists the Files API as an exception to the 30-day deletion, and the Files API is not eligible for zero data retention (Anthropic's API and data retention page, read 2026-10-24) |

## Added as part of the 1.0 release

| Provider | Role | Personal data processed | Location | Transfer basis | Status |
| --- | --- | --- | --- | --- | --- |
| **Vercel Analytics + Speed Insights** | Aggregate page views and Web Vitals | None identifying. **Cookieless** — this is why the Service needs no cookie banner | EU | — | ☑ live — `<Analytics />` + `<SpeedInsights />` in `app/layout.tsx` (`@vercel/analytics`, `@vercel/speed-insights`) |

## Not a subprocessor of personal data

| Provider | Why it is listed | Why it is not a subprocessor |
| --- | --- | --- |
| **Anthropic**, for quiz-question drafting only | Drafts candidate quiz questions | Receives a subject and topic only. **No user data of any kind is sent**, and no user data is used for training. See `lib/generator/llm.ts` — the payload is authored content, never a profile, result or answer. The same company is a subprocessor for voice feedback and course imports (above) |

---

## Change procedure

1. Add or amend the row here **before** the provider goes live.
2. Confirm a DPA is in place (usually accepting the provider's standard terms).
3. Bump the version and date at the top of this file and of the Privacy Policy.
4. If the change materially affects users, notify them in-app per Terms §10.

Change log: 1.1 (2026-10-08) added Telegram. No notice was needed: production has no
real accounts before launch (docs/decisions/0095, Decision 1). 1.2 (2026-10-14)
Telegram sign-in is live: its legal entity, its transfer basis, and the fields it
actually returns, which include no profile picture (docs/decisions/0098). Removing a
field that was never received is not material (0095).
1.3 (2026-10-18) Telegram gains a messaging role: reminder messages to users who linked the bot
(COH-010, docs/decisions/0173). This is a new data category, so after launch it needs the
in-app notice of Terms §10 (docs/decisions/0095 Option A).
1.4 (2026-10-21) AssemblyAI added and Anthropic moved into the processor list, for voice
feedback on every course (docs/decisions/0156, 0184). A new data category and a new
recipient, so after launch it needs the in-app notice of Terms §10 (docs/decisions/0095
Option A). The providers' terms were read on 2026-10-21 from their public pages.
1.5 (2026-10-23) Corrected the AssemblyAI and Anthropic rows: what Anthropic receives for a
final take, AssemblyAI's EU regions and support access, retention and training
(docs/decisions/0184).
1.6 (2026-10-24) Anthropic gains a second purpose: drafting a course from a file an author
imports in Studio (docs/decisions/0203, 0205). A new data category (an author's uploaded
file) and a new purpose for an existing recipient. No notice was needed: there was no
account to notify (owner, 2026-10-24; docs/decisions/0095, Decision 1).
1.7 (2026-11-05) Discord OAuth sign-in removed: the provider was disabled in Supabase on
2026-11-05 and the app no longer offers it (docs/decisions/0221). The Discord feedback webhook row
stays. Removing a recipient is not material (0095).
1.8 (2026-11-20) Anthropic's voice-feedback row now covers an end-of-lesson take (VOICE-017,
docs/decisions/0229): the learner's first transcript, goal and main error, which it already receives
for a final take, and an outline of the course's later lessons, which is course content, not personal
data. No new recipient, no new purpose and no new category of personal data, so not material by
docs/decisions/0095's reference table: version bump only.
1.9 (2026-11-20) Discord removed as a recipient: the feedback webhook that told the operator of new in-app
feedback is gone (OPS-040, docs/decisions/0232). Feedback is still stored and read in the admin queue. Removing a
recipient is not material (0095; the 1.7 precedent): version bump only.
1.10 (2026-12-12) Anthropic gains a third purpose: AI feedback on a text a signed-in learner checks in a
writing task (docs/decisions/0313). A new data category (a written text that used to stay on the device) for
an existing recipient: material by docs/decisions/0095, so it needs the in-app notice of Terms §10 before
`WRITING_ANALYSIS_MODE` is on in production.
1.11 (2026-12-18) Vocabulary (docs/decisions/0331, 0332, OPS-063): Anthropic gains a fourth purpose,
translating a word a learner saves, with the sentence it came from; Google Cloud Text-to-Speech is added
for its pronunciation, with the word's text only. A new recipient and a new data category: material by
docs/decisions/0095's reference table, so after launch it needs the in-app notice of Terms §10 before
VOC-003 or VOC-004 reach production, unless the owner rules otherwise.

> Before go-live (OPS-027) the owner confirms that the AssemblyAI and Anthropic accounts
> whose keys production uses are under the providers' standard terms (the DPA is part of
> them), and records the date in docs/decisions/0184.
