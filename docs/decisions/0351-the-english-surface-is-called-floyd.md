# 0351 — SHELL-043: the English surface is called Floyd

2026-12-23, SHELL-043 (#441). Supersedes 0161 for the name and 0156 Decision 11 for the tagline.

## Context

The English surface has been "Alina Cher", tagline "английский с умом", since 2026-10-17 (0156
Decision 11, built by 0161). 0333 (2026-12-18) planned a new domain and a new name for the
product. On 2026-12-22 the owner settled the name: **Floyd**, tagline **"born to speak"**, the
same English words in both languages. These are owner decisions, not open questions. The domain
is still open (0333); the logo is VIS-012 (#442).

## Decisions

1. **Display strings change; internal names stay.** Changed (an `rg -i "alina cher"` over `app`,
   `lib` and `e2e` at 86b78f1, comments excluded, printed 28 lines; after, 0):
   - `lib/alliengll/copy.ts`: `siteName` (the title template `%s · Floyd`, og:site_name, the
     share cards' alt text), `wordmark` (the course and lesson band header, the share-card
     wordmark) and the lesson completion card's `shareText`.
   - `lib/alliengll/tagline.ts`: `TAGLINE` is "born to speak" (the landing header and the
     sign-in frame).
   - `app/(english)/landingCopy.ts`: both `wordmark` values.
   - `app/(colloquiz)/(auth)/PaperAuthFrame.tsx`: the sign-in frame's wordmark.
   - `courseCopy.ts` `shareText` and `completedCopy.ts` `body`, both languages.
   - The four `/my/quiz` tab titles (`quizCopy.ts`, `studyCopy.ts`, `matchCopy.ts`,
     `testCopy.ts`).
   - The calendar feed's `X-WR-CALNAME` (`app/api/calendar/[file]/route.ts`).
   - The notebook text file's first line, `FLOYD · NOTEBOOK` / `FLOYD · БЛОКНОТ`
     (`lib/notebook/textFile.ts`).
   - The tests asserting these (`textFile.test.ts`, `ics.test.ts`, `e2e/signedInHome.spec.ts`,
     a test title in `AuthScreen.test.tsx`).
2. **Russian sentences keep their wording with the name swapped**: "Курс пройден на Floyd",
   "Этот курс прошли до конца на Floyd." The name is not declined or transliterated.
3. **Alina the person is unchanged**: the hero bio, her photo, the Instagram and YouTube links
   (`@AlinaCherBlog`) in `landingCopy.ts`.
4. **Kept, as 0161 kept "Alliengll"**: `surface-alina`, `lib/alliengll/*`, `AlinaMarks`, the
   storage keys (`alliengll.attempts.v1`, `alina.dino.best.v1`) and cookies, file and folder
   names. Renaming a storage key would orphan what learners have saved. Also unchanged:
   Colloquiz, the domain, the legal pages and the email templates (MIG-014, MIG-022), and the
   ICS `PRODID` (`-//Colloquiz//Calendar feed//EN`, which is not shown to a subscriber).
5. **Comments**: only those that state the current name or tagline as a fact were updated
   (`copy.ts`, `tagline.ts`, `app/(english)/layout.tsx`, `LandingHeader.tsx`, `BandTopBar.tsx`,
   `ogImageCard.tsx`). The rest name "the Alina Cher look", grid paper or redesign, which is the
   name of that body of work (0156, 0163, 0165), and stay. Two comments still describe the
   title suffix as "· Alina Cher": `courses/catalogueCopy.ts:15` and
   `invite/[token]/inviteCopy.ts:13`; they were left per the card's comment rule and the code
   they describe reads `siteName`, so the rendered suffix is "· Floyd".
6. **The calendar feed name changes for new subscribers only**, as 0161 Decision 3 noted for
   the previous rename: a calendar app caches `X-WR-CALNAME`, so an existing subscriber may keep
   "Alina Cher" until they rename it. No data changes.

## Revisit when

- The domain is chosen (0333): the origin, the legal pages and the email templates change then.
- VIS-012 replaces the logo; the wordmark's text is this file's, its look is that card's.
