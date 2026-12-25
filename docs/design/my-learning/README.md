# My learning redesign: the owner's spec and mockups

The owner's spec and mockups for the My learning page (docs/decisions/0361, 0362), stored verbatim
as sent on 2026-12-25, copied here from a session scratchpad that can be cleared. Nothing in the
app serves these files.

| File | What it is |
|---|---|
| `floyd-my-learning.md` | The owner's spec: page order, the header with the EN/RU switch on every page, the main block, Notebook, Quiz, Keep Talking, My courses, the interface texts (EN and RU), style and phone rules. |
| `Learning.dc.html`, `LearningPhone.dc.html` | A learner with a purchased course, desktop and phone. |
| `New.dc.html`, `NewPhone.dc.html` | A new learner, desktop and phone. |

The mockups are exported canvas pages: they reference a `support.js` and image blobs that are not
included, so they do not render on their own; their markup is the layout reference. Their hex
values are not used (the app's colours are tokens in `app/globals.css`; the mapping is in
docs/decisions/0362), and their sample data (Chloe, towel, One Star) is not real. The canvas's
other pages (`Main`, `Open`, `Phone`, an old header draft) were left out on purpose.
