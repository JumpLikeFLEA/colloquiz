# 0350 — Vocabulary speech: the provider, the voice, the paths, the probe

2026-12-22, VOC-004 (#425). Owner's calls on plan v2 the same day; the earlier answers (2026-12-19)
still stand.

## Context

0331 ruling 7 asks for the original phrase, never the translation, spoken by a young female
General American voice. It is generated when a learner first adds the phrase, stored once and
shared, and never generated for a whole author list. On 2026-12-19 the owner deferred VOC-004
until the speech provider was settled, with Azure AI Speech the lead option beside Google
(backlog note, c73f7f1). VOC-005, VOC-006 and VOC-008 shipped with no ▶ meanwhile (0338 item 1,
0340, 0342 item 1, 0348 item 10).

## Decision

1. **The provider is Google Cloud Text-to-Speech** on the EU endpoint
   `eu-texttospeech.googleapis.com` (owner, 2026-12-22).
   - It is called by `fetch` with an API key restricted to Cloud TTS, so there is **no npm
     package** and no service-account JSON.
   - The key is `GOOGLE_TTS_API_KEY`, set in Vercel (Production, Sensitive). It is sent as the
     `X-Goog-Api-Key` header, never in the URL, and is never logged.
   - Billing has a per-minute quota and a $5 budget alert (owner).
   - Privacy policy 1.19 and subprocessors 1.11 already name Google and this endpoint (the 1.19
     note in `docs/release/legal/privacy-policy.md`), so the legal text needs no change.
2. **The voice is `en-US-Chirp3-HD-Leda`** (owner, 2026-12-22). The owner auditioned four en-US
   female voices on the EU endpoint (Chirp3-HD Aoede, Chirp3-HD Leda, Neural2 C and Neural2 F) and
   picked Leda by ear. That meets acceptance line 2 ("at least 3 … the owner picks one by ear"),
   so the audition script planned on 2026-12-19 is not built.
3. **Price, read off https://cloud.google.com/text-to-speech/pricing on 2026-12-22:**
   - Chirp 3: HD costs "US$0.00003 per character (US$30 per 1 million characters)", with "0 to 1
     million characters" free a month. Neural2, for comparison, is US$16 per million, also with 1
     million free.
   - "The total number of characters in the input string are counted for billing purposes,
     including spaces and newline characters." The request is plain text, never SSML.
   - **Estimate, not a measurement:** a clip averages ~15 characters, so ~$0.00045 a clip past
     the free tier, and $0.0225 per learner per day at the 50-clip cap (0332 section 5.4).
4. **The ledger** gets a nullable `characters` column (owner, 2026-12-19), provider `google`,
   feature `vocab_speech`. The Costs page sees speech like every other provider.
5. **The bucket**: public, with two kinds of path, as written in 0332 §4.4 "Settled at VOC-004's
   plan":
   - `shared/<sha256(phrase_key:voice)>.mp3` for a `lesson_text` word.
   - `private/<uuid>.mp3` for a `typed` or `fix` word, deleted with the word or the account,
     with a nightly sweep removing orphans.
   - Why public: a clip holds only the phrase's sound. A private path is a random UUID referenced
     only by its learner's word, and with no list policy it cannot be found any other way.
     Signed URLs would have to be minted on every read of the notebook and the Quiz, for no gain.
6. **Retries** (owner, 2026-12-22): `vocab_words.speech_attempts`, 0 to 3.
   - The nightly sweep stops after 3 failed tries, and the word stays without ▶. Resetting the
     column to 0 by hand allows a retry. A phrase change resets it, as with
     `translation_attempts` (138).
   - The cron output logs Google's error status for a refused phrase, never the phrase.
7. **The chip waits briefly for ▶** (owner, 2026-12-22). After saving, it re-reads the word at
   about 2, 4 and 8 s, stops as soon as `audio_key` arrives or the chip closes, and shows nothing
   extra if it never does: no spinner, no error. The notebook and Study pick the clip up on their
   next load.
8. **The export carries the public URL**, built at export time from `audio_key` by the one URL
   helper (owner, 2026-12-22), so a later change of the Supabase host is one place. The path stays
   out of the file.
9. **No preview stage** (owner, 2026-12-22): there are no real users yet, so the reachability
   check ran on production, through the admin-only `GET /api/admin/tts-probe` committed on main
   (3587c9b). It is removed in the card's final commit. Acceptance line 1 was changed to say so,
   in backlog.mjs and in the issue body, with the owner's permission.
10. **Real Google locally once** (owner, 2026-12-22): the local key stays until the pipeline step.
    Generation, upload and ▶ are tested once against real Google on the local stack, then the
    owner deletes the key.

## The probe (acceptance line 1)

The same three phrases, with Leda on the EU endpoint.

| Where | Statuses | Times | Bytes (5 / 13 / 39 characters) |
|---|---|---|---|
| The laptop (local key), 2026-12-22 | 200, 200, 200 | 494, 377, 417 ms | 3,072 / 6,624 / 8,736 |
| Production (owner's call) | 200, 200, 200 | 281, 344, 465 ms | 3,072 / 6,912 / 12,384 |

**Hypothesis (unverified):** the same text gave different sizes in the two runs, so Chirp 3 HD
probably does not render a text identically twice. The storage projection therefore uses the
largest size measured, not one call's figure.

## Rejected

- **A service-account JSON with `@google-cloud/text-to-speech`:** a new dependency and a private
  key as a secret, for one REST call.
- **Azure AI Speech:** the owner settled on Google.
- **Neural2 F or C:** cheaper (US$16 against US$30 per million), but the owner preferred Leda by
  ear. At this volume the free tier covers either.
- **Every clip at a hash:** a typed or fix phrase may come from the learner's own speech, which
  0332 §4.4 keeps out of anything shared.
- **The audition script:** the owner ran the audition.

## Revisit when

- The month's characters approach the 1 million free tier, or the $5 alert fires.
- Google withdraws Leda or the EU endpoint, or moves Chirp 3 HD's price.
- The Supabase Free plan's 1 GB storage comes within reach (the projection is printed at VOC-004's
  go-live).

## Built: migration 144 (decided while writing it)

- **`vocab_delete`, `vocab_edit` and `delete_my_account` are not re-emitted**, a change from plan v2
  step 3. The plan had them return the private path they orphan. Instead, the server reads the
  word's `audio_key` under the learner's own session before the call (RLS shows only their own
  words; verify 144 section 8), and removes a `private/` object after the call succeeds. The
  account-delete route does the same before `delete_my_account`. Why: account deletion is
  full-protocol code, and re-emitting its 150-line body (136) to return a list the route can read
  itself adds risk for no gain. A removal that fails is caught by the nightly orphan sweep either
  way.
- **SQL cannot delete a storage object, measured:** a delete on `storage.objects` raises "Direct
  deletion from storage tables is not allowed. Use the Storage API instead." (Supabase's
  `storage.protect_delete` trigger, local stack 2026-12-22; verify 144 section 1). That is why
  every removal goes through the Storage API.
- **A Cyrillic phrase is never voiced** (`vocab_pending_audio`, and the request path's same
  test): an English voice is not given Russian. Such a word shows no ▶ and no "No sound yet".
- **A shared upload whose word went stale is left unrecorded.** It is overwritten by the next
  generation of that phrase at the same path. Only a `lesson_text` word can write `shared/`, which
  `vocab_fill_audio` checks before writing anything.
- **The sweep lists each learner only up to their speech cap** (78c7913, decided after a
  measurement): `vocab_pending_audio` lists a learner at most `vocab_ai_daily_limit()` minus their
  speech claims of the last 24 hours. Before it, the first local sweep listed 200 words, 50 voiced
  and 150 refused `daily_cap`, all from one fixture learner with 1,000 pending words, and reached
  no other learner. After it, the same stack's sweep listed 12, capped 0, voiced 12.
  `vocab_pending_translations` (138) and `vocab_pending_extras` (143) have the same unlimited
  oldest-first shape (read, not measured); left to its own card.
- Verify: `supabase/verify/144_vocab_speech.sql`, PASS-144 with 74 cells on the local stack and on
  hosted (2026-12-23).

## Storage at go-live (acceptance: the projection)

Hosted, 2026-12-23, the owner's one allowed query: 391,852,450 bytes in use (lesson-images
388,851,173 in 2,234 objects; voice-recordings 2,289,981 in 18; avatars 711,296 in 1). The largest
clip measured is 12,384 bytes (the production probe, 39 characters); the 63 local clips average
5,585 and reach 10,176. 10,000 clips at 12,384 bytes is 123,840,000 bytes, so 515,692,450 in all:
51.6% of the Free plan's 1 GB. The projection counts clips, not phrases, since a private clip is
never shared.

## The probe route

Removed in VOC-004's final commit, as item 9 said.
