# 0295 — AI feedback: disclaimer and notebook line wording (VOICE-022)

Decision 1 is replaced by 0302 (VOICE-023, owner, 2026-12-08): the line is "Open notebook ›".

## Context

The partner's notes doc, point 6: the disclaimer under every AI feedback and the line that
follows a finished feedback read long. The doc gives the new disclaimer, "This feedback is made
by AI from your recording. It can make mistakes. It is not a grade.", and two options for the
notebook line: "Open notebook ›" or "Saved to your notebook ✓".

## Decisions

1. **Notebook line: "Saved to your notebook ✓"** (owner, 2026-12-08, asked in the session).
   The whole line is the link to `/my/notebook`, so the way into the notebook PROG-015 added
   (0242) stays; the ✓ is `aria-hidden`, so the link's name is "Saved to your notebook".
   `notebookLinkCopy.afterFeedback` carries the text.
2. **Disclaimer:** `voiceAnalysisCopy.disclaimer` takes the doc's sentence verbatim.
3. **`/my/notebook`'s English `aiLead`** (unattended) is aligned, worded for several
   recordings: "This feedback is made by AI from your recordings. It can make mistakes. It is
   not a grade."
4. **The Russian `aiLead` is left as it is** (unattended). The doc gives no Russian, the
   surface's Russian is the partner's, and the current sentence already says the same three
   things (automatic, can be wrong, not a grade).
5. **`notebookLinkCopy.afterCourse` is left as it is** (unattended). The doc's point is about
   the line under a feedback; the course-complete card's sentence ("The phrases you said in this
   course are saved in your notebook." with "Open notebook") is a different place, with no
   "fix" in it, and no wording was offered for it.
6. **Legal check.** Terms of Service ("Voice tasks and AI feedback": "comes from an AI system.
   It can be wrong, it is not a grade") and the privacy policy ("labelled "AI feedback", and it
   can be wrong… It is not a grade") still agree with the new disclaimer: made by AI, can make
   mistakes, not a grade. No legal revision.

## Revisit if

The partner supplies Russian for the notebook lead or a shorter course-complete line, or a
learner reads "Saved to your notebook" as a status and not a link (then "Open notebook ›").
