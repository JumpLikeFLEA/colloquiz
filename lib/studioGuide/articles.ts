// TCH-015 (docs/decisions/0206 Decisions 7, 8, 14) — the Studio Guide as typed
// data. One list: the checklist links into it, the sidebar entry lists it, and
// the vitest (articles.test.ts) checks that every "Go there" path is a real
// app/(studio) route and every checklist step names an article here.
//
// Standing rule (CLAUDE.md): a change to a Studio flow updates its article in
// the same commit. A button's exact label is written in **bold**; GuideText
// renders that as <strong> and nothing else.

/** Who may read an article (0206 Decision 8): "importer" needs
 * can_import_course(), "topics" needs can_manage_topics() (AUTH-027, 0273: an
 * admin or a seat with the Topics switch), "admin" is for admins only. */
export type GuideAudience = "all" | "importer" | "topics" | "admin";

export type GuideArticle = {
  slug: string;
  title: string;
  /** One line: what this is for. */
  purpose: string;
  steps: string[];
  tips: string[];
  /** The Studio page the steps start from. A static path: the vitest resolves it. */
  goTo: { label: string; path: string };
  audience: GuideAudience;
};

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    slug: "your-first-course",
    title: "Your first course",
    purpose: "The shortest way from a new seat to a course your students can open.",
    steps: [
      "Create a course. See **Create a course**.",
      "Add a lesson and put some theory and an exercise in it. See **Lessons and exercises**.",
      "Add a cover picture and a short summary. A course cannot be published without them. See **Cover and summary**.",
      "Look at the lesson the way a learner does. See **Preview**.",
      "Publish the lesson, then the course. See **Publish**.",
      "Share it: make your student link and send it to your students. See **Your student link**.",
    ],
    tips: [
      "A course you publish is not in the public catalogue. It opens by its link, so nobody sees it until you share it.",
      "The **Get started** list on the Inbox ticks these steps for you as you go.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "create-a-course",
    title: "Create a course",
    purpose: "Make an empty course you can fill with lessons.",
    steps: [
      "Open **Courses** in the menu.",
      "Press **New course**.",
      "Type a title. The slug (the last part of the course's web address) fills in from the title. You can change it before you create the course.",
      "Create the course. It opens in the editor as a draft.",
    ],
    tips: [
      "A draft is visible only to you. Nothing you do on a draft reaches a learner.",
      "No two courses can share a slug. If yours is taken, add a word to it.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "import-a-course",
    title: "Import a course from a file",
    purpose: "Turn a PDF, DOCX, Markdown or text file into a draft course.",
    steps: [
      "Open **Courses** in the menu and press **Import from file**. **Imports**, next to it, lists the imports you have started.",
      "Choose the file, type a title and pick the level.",
      "Press **Start import** and wait. You can leave the page; the import keeps going.",
      "When it is done, press **Open course**. Read the notes under **Review before you publish**: they list what the import changed or was unsure about.",
    ],
    tips: [
      "The file is sent to Anthropic to draft the course. The form says so before you start.",
      "The result is always a draft. Nothing is published until you publish it.",
    ],
    goTo: { label: "Import from file", path: "/studio/imports/new" },
    audience: "importer",
  },
  {
    slug: "lessons-and-exercises",
    title: "Lessons and exercises",
    purpose: "Add lessons to a course and fill them with theory and exercises.",
    steps: [
      "Open the course and press **Add lesson**. Type a title and press **Add lesson** again.",
      "Open the lesson. Use **Add block** to add theory (text, images, audio, tables, video) or an exercise.",
      "Exercises are under the **Exercise** heading of that menu: multiple choice, true / false, put in order, match pairs, fill the gaps and more. A new exercise starts empty, and every message tells you what is missing.",
      "For a long lesson, group the blocks into chapters with **Add chapter**. Click a chapter's title to fold it away while you work; the pencil beside it (**Edit chapter title**) changes the title. Learners can fold chapters too, and a Contents panel next to the lesson lists your chapters. To repeat a block, press its copy icon (**Duplicate block**): the copy appears right under it.",
      "Press **Save**. A saved lesson is a draft until you publish it (see **Publish**).",
      "To make a variant for another level or group, press the copy icon on a lesson row, or **Duplicate** at the top of the course, and confirm. The copy opens at once.",
    ],
    tips: [
      "Type in a text box as in any editor. Enter starts a new line everywhere except a heading. To mark words, select them and press the **Bold** button, **Em** (emphasis), **EN** (English), **A** or **B** (the two highlights); the button stays lit while the cursor is in marked text. Shortcuts: Ctrl+B for **Bold**, Ctrl+I for **Em**, Ctrl+Alt+1 for **EN**, Ctrl+Alt+2 for **A**, Ctrl+Alt+3 for **B** (⌘ and ⌥ on a Mac); a button's tooltip names its own. A word takes A or B, never both.",
      "Explanations are optional. With one, a learner who gets a part wrong can press **Why?** to read it; without one, they see the right answer only. One **Fallback explanation** covers every part that has none.",
      "An **Image** block shows the picture at its own shape, uncropped. Press **Upload image**, or click the image box and paste a picture with Ctrl+V (⌘V on a Mac). Then choose its **Size**: Small, Medium, Large or Full width. Image blocks placed one after another show as one carousel, numbered 1 / 3, 2 / 3 and so on; put another block between them to show them one under another.",
      "An **Audio** block takes an MP3 or M4A file up to 5 MB: press **Upload audio**, then add a caption if you want one, such as the line being spoken. Learners play it in the lesson; nothing depends on it.",
      "A **Table** can be **Hidden until the learner opens it**. Learners see **Show the text** and open it when they want: use it for an audio script, so they listen before they read.",
      "A copy is always an unpublished draft with its own images. A copied course is not listed and you are its only editor. Nothing about learners is copied: answers, access, runs, invites, homework and recordings stay with the original.",
      "A lesson is about 10 to 15 minutes. A course is 3 to 8 lessons.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "preview",
    title: "Preview",
    purpose: "See a lesson exactly as a learner sees it before you publish it.",
    steps: [
      "Open the lesson in the editor.",
      "Press **Preview**. Changes you haven't saved are saved first. If a block has an error, you stay in the editor with the error shown: fix it and press **Preview** again.",
      "The lesson opens on the learners' own page, the way a visitor who isn't signed in sees it, with a bar on top. Go through it as a learner would. Nothing you answer or record in a preview is saved.",
      "Press **Publish this version** in the bar to publish what you see, or **Back to editor** to keep working.",
    ],
    tips: [
      "Check it at a phone's width too. Most learners arrive from a phone.",
      "Links in the lesson (Back to course, Next lesson) open the public pages, as they do for a learner.",
      "The **EN** / **RU** switch at the top shows the lesson's buttons and messages in English or Russian, as a learner can choose. Your lesson text stays as you wrote it.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "access-levels",
    title: "Access levels",
    purpose: "Choose who may open each lesson.",
    steps: [
      "Open the course. Each lesson row has a menu next to its title.",
      "Pick **Open to anyone** for lessons a visitor can play without an account, **Sign-in required** for lessons that need a free account, or **Purchase required** for lessons that need access you have granted.",
      "A course needs at least one lesson that is open to anyone before it can be published. The editor tells you if you try to remove the last one.",
    ],
    tips: [
      "The default is fine for a first course. You do not have to change anything here.",
      "Use the eye icon on a row to see what a visitor who isn't signed in sees on a lesson that is not open to them. It opens on the learners' own page, with a bar on top and **Back to course in Studio**.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "cover-and-summary",
    title: "Cover and summary",
    purpose: "The picture and the one-line description on the course's card.",
    steps: [
      "Open the course and find **Course details**.",
      "Type the catalogue summary: one short sentence about what a learner gets.",
      "Choose a cover image. You can crop it before it uploads.",
      "Press **Save**. The **Catalogue card preview** below shows how the card looks.",
      "Further down, in **Topics**, tick every topic that fits and press **Save topics**. Learners use topics to filter the catalogue.",
    ],
    tips: [
      "The cover and summary are required to publish. If **Publish** refuses, check these first. Topics are optional.",
      "A topic that has been retired stays on the course, shown under **Also tagged with retired topics**, and saving doesn't remove it.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "signature-phrases",
    title: "Signature phrases",
    purpose: "The English lines the home page's little dinosaur says, each linking to your course. They are written for you when the course is imported.",
    steps: [
      "Open the course and find **Signature phrases** to see the four or five lines the dinosaur says for it, and the short text on each phrase button.",
      "Nothing to fill in: the lines are taken from the course's own material when it is imported.",
      "A course with none (for example one built here by hand) doesn't appear in the dinosaur block. Ask the site admin to add them.",
    ],
    tips: [
      "The dinosaur only says phrases of published courses that are listed in the catalogue.",
      "The same lines are the words to collect in the hidden dinosaur game.",
      "Duplicating a course doesn't copy its phrases.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    // AUTH-031 (docs/decisions/0337); Download CSV, VOC-014 (0359).
    slug: "course-words",
    title: "The course's word list",
    purpose:
      "The English phrases of your course with one Russian translation each, and, if you like, a short meaning in English and an example sentence. When a learner saves one of them while reading a lesson, it arrives in their Vocabulary with what you wrote.",
    steps: [
      "Open the course and find **Words**. The line under the heading counts all the words, those missing a translation and those not checked yet. The list shows 50 words a page; use the arrows under it for the next page.",
      "Search by a phrase or a translation, or pick **Missing translation** or **Not checked yet** in the menu beside the search. **Clear filters** shows every word again.",
      "To check a word, read its translation. If it is right, tap the tick. If not, tap the pencil, correct the translation, the note, the meaning or the example, and tap **Save**. Either way the word is marked checked.",
      "Read a whole page and every translation on it is right? Tap **Mark this page checked** under the list and confirm. It marks the page's words that have a translation and aren't checked yet; then go to the next page.",
      "To add a word, tap **Add word**, type the phrase (up to 5 words), its translation and, if you like, a note, a meaning in English (up to 60 characters) and an example sentence (up to 120), then tap **Add**. The translation can wait: the word then shows under **Missing translation**.",
      "To add or change many words at once, tap **Import file** and pick a CSV or TSV file with up to five columns: phrase, translation, note, meaning, example. You first see what would be added, changed and left as it is, and every refused row with its line and the reason. Tap **Import** to write the rest.",
      "To get the whole list as a file, tap **Download CSV**. It has the same five columns with a header row, whatever the search or the menu shows. Change it in a spreadsheet and bring it back with **Import file**.",
      "To remove a word, tap the bin and confirm.",
    ],
    tips: [
      "A phrase already in the list is updated by an import, never added twice. An empty cell in the file keeps what the word already has.",
      "The meaning and the example show on the back of a learner's Study card. Without them we may write them for the word ourselves; yours always come first.",
      "Re-importing a file that changes nothing marks nothing as checked.",
      "A word you deleted stays deleted when the course file is imported again. Adding it here, or importing a file with it, brings it back.",
      "Words learners already saved keep the translation they had; a changed translation only affects words saved from now on. A meaning or an example you add later reaches words already saved, by the next morning.",
      "A file can have up to 10,000 rows. Excel files saved as CSV with semicolons work too.",
      "A downloaded file imported back unchanged adds nothing and changes nothing.",
      "If Excel puts each row in one column, open the file with Data → From Text/CSV and choose the comma.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "publish",
    title: "Publish",
    purpose: "Make the course open to the people you share it with.",
    steps: [
      "Publish each lesson learners should see: open it, press **Preview**, then **Publish this version**. Learners only ever see a published lesson.",
      "Check that the course has a cover, a summary and a lesson that is open to anyone.",
      "Open the course and press **Publish** at the top right.",
      "To take it down later, press **Unpublish**. People who already have access keep it.",
    ],
    tips: [
      "A published course of yours is unlisted: it opens by its link and is not in the public catalogue unless an admin lists it.",
      "If you change a lesson after publishing it, its label says **Unpublished changes**. Learners keep seeing the old version until you publish the new one.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "your-student-link",
    title: "Your student link",
    purpose: "One link you send to a student so they appear in your list.",
    steps: [
      "Open **Learners** in the menu.",
      "In **Your student link**, press **Create link**.",
      "Copy the link and send it to your student. It is shown once; if you lose it, press **Rotate link** for a new one (the old one stops working).",
      "When the student opens it and presses **Join**, they appear under your linked students.",
    ],
    tips: [
      "The student sees what you will be able to see before they join.",
      "You can remove a linked student at any time from the same page.",
    ],
    goTo: { label: "Open Learners", path: "/studio/learners" },
    audience: "all",
  },
  {
    slug: "homework",
    title: "Homework",
    purpose: "Give students a lesson or a whole course to do, with an optional due date.",
    steps: [
      "Open **Homework** in the menu and press **Assign homework**.",
      "Choose the course and what to assign: one lesson or **The whole course**.",
      "Pick a due date if you want one, add a note, and tick who it is for: groups or single students.",
      "Press **Assign**. Students see it on their **My learning** page and on the lesson.",
    ],
    tips: [
      "A due date is information only. Nothing locks when it passes.",
      "The list shows who has finished. Open **Students** on an assignment to see each person.",
      "Press **Results by exercise** on an assignment to see every student's best score on every exercise in one grid, and choose a cell to read their answer.",
      "Your **Inbox** has a **Homework** section: work due in the next 7 days or past due that someone hasn't finished, and work everyone finished in the last 7 days.",
    ],
    goTo: { label: "Open Homework", path: "/studio/homework" },
    audience: "all",
  },
  // TCH-016 (0206 Decision 13): the articles for every other feature.
  {
    slug: "voice-tasks",
    title: "Voice tasks",
    purpose: "Ask learners to record themselves speaking, inside a lesson.",
    steps: [
      "Open the lesson in the editor, press **Add block** and choose **Voice task** (below the exercises).",
      "Type the prompt: what the learner should say. Press Enter to start a new line, for example to put two situations on lines of their own.",
      "Set the length limit, then choose **Kind of task**. **None** is a weekly task. **Exercise — one AI check** lets the learner record as many takes as they like and check one: that take gets the exercise's only AI feedback. If the task is one of the course's comparison recordings, choose **Before** (the first recording), **Interim** (the end of the free first lesson: compared with Before, with links to later lessons that practise what the learner needs) or **After** (the end of the course).",
      "Optionally fill **Expressions to listen for (optional)**: one expression per line. Learners see them as chips to try to use, and the AI feedback marks the ones they said.",
      "Press **Save**, then publish the lesson (see **Publish**).",
    ],
    tips: [
      "A voice task is never scored and does not count toward the lesson's exercises.",
      "Setting a task to Interim or After fills its expressions from the Before task, once. A list you wrote yourself is never overwritten.",
      "An Interim task must come after the Before task: publishing refuses it in an earlier lesson, or above the Before task in the same lesson.",
      "A visitor without an account can practise, but the recording stays on their device and is not sent.",
      "An exercise's checked take and its AI feedback are in **Reviews › AI · voice**. It never enters the review queue, even on a cohort course. If you hide its feedback, the learner can check again.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "writing-tasks",
    title: "Writing tasks",
    purpose: "Ask learners to write an answer to a prompt, inside a lesson.",
    steps: [
      "Open the lesson in the editor, press **Add block** and choose **Writing task** (below **Voice task**).",
      "Type the prompt: what the learner should write about. Press Enter to start a new line.",
      "Switch **Send answers to the teacher** on if you want to read the answers, or leave it off for practice only.",
      "Press **Save**, then publish the lesson (see **Publish**).",
    ],
    tips: [
      "A writing task is never scored and does not count toward the lesson's exercises.",
      "Answers can be up to 4,000 characters, about 650 words.",
      "With the switch on, a cohort learner's answer goes to the course's authors, and a student linked to you sends it to you. Everyone else practises: the text stays on their device. Read and answer them in **Reviews**, on the **Written answers** tab.",
      "When a learner presses **Check with AI** on a writing task, practice or not, you can read their text and its AI feedback in **Reviews**, on the **AI · writing** tab. You cannot hide or change it.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "reviews-and-ai-feedback",
    title: "Reviews: recordings, written answers and AI feedback",
    purpose: "Answer recordings and written answers sent to you, and see or hide the AI feedback learners get.",
    steps: [
      "Open **Reviews** in the menu. The **Recordings** tab holds cohort recordings; use the Course, Run, Week and Status filters to find one.",
      "Listen to the take, write your feedback in the box (the **Bold** button or Ctrl/⌘+B makes text bold), and check **What the learner sees**.",
      "Press **Publish**. Use **Save draft** to keep it private until you are ready.",
      "For answers to writing tasks, choose the **Written answers** tab. Read the answer, write your feedback the same way and press **Publish**. Publishing locks the learner's answer.",
      "To read the AI feedback on any recording of your courses, choose the **AI · voice** tab and open a take.",
      "If an analysis is wrong, open it and press **Hide this analysis**. The learner then sees that the feedback was withdrawn and can send the recording again.",
      "To read the AI feedback on a text a learner checked in a writing task, choose the **AI · writing** tab and open it.",
    ],
    tips: [
      "Once feedback is published the learner can no longer replace that recording or edit that written answer. If a learner edits an answer after you saved a draft, the card says **Edited after your draft**.",
      "The number on **Reviews** counts recordings and written answers still waiting for you.",
      "AI feedback is shown to the learner at once and is never a score. On a cohort course it sits beside your written feedback.",
      "**AI · writing** lists finished checks made after learners were told that authors can read them; earlier checks stay private to the learner.",
      "A hidden analysis stays in the list, marked Withdrawn, so you can see what was hidden. Hiding cannot be undone.",
      "Final comments for a whole run are in the **Final comments** section of the **Recordings** tab.",
    ],
    goTo: { label: "Open Reviews", path: "/studio/reviews" },
    audience: "all",
  },
  {
    slug: "groups",
    title: "Groups",
    purpose: "Put linked students into named groups so you can filter and assign to them together.",
    steps: [
      "Open **Learners** and press **Groups**.",
      "Type a name and press **Create group**.",
      "Open the group. Under **Add students**, tick the students and press **Add to group**.",
      "Back on **Learners**, use the **Group** filter to narrow the list to one group.",
    ],
    tips: [
      "Only students linked to you can be in a group (see **Your student link**).",
      "Students never see a group's name in the app. It appears only in their own data export.",
      "Assign homework to a whole group from the group's page, or add an event for just that group.",
      "**Delete group** also removes the group's events. It does not remove the students.",
    ],
    goTo: { label: "Open Groups", path: "/studio/learners/groups" },
    audience: "all",
  },
  {
    slug: "messages-and-telegram",
    title: "Messages and Telegram",
    purpose: "Talk to a linked student in the app, and get a Telegram ping when they write.",
    steps: [
      "Open **Messages** in the menu. Conversations with a student's unanswered question come first.",
      "Open a conversation, write your reply and send it. To start one, choose a student under the list's **Linked students you haven't written to** heading.",
      "If a question needs no reply, press **No reply needed**. The conversation leaves your unanswered list and returns if the student writes again.",
      "To get Telegram pings, press **Get messages in Telegram** at the top of the Messages page and follow the link. **Turn off** stops them.",
    ],
    tips: [
      "Students can start a conversation with **Ask the teacher** under an exercise; their answer can come attached.",
      "A conversation closes when the student link ends. You can still read it.",
      "Telegram only tells you something arrived. Reply in the app.",
    ],
    goTo: { label: "Open Messages", path: "/studio/messages" },
    audience: "all",
  },
  {
    slug: "calendar-and-events",
    title: "Calendar and events",
    purpose: "See every call, event, start and due date in one month view, and add your own events.",
    steps: [
      "Open **Calendar** in the menu. Use the arrows and **Today** to move between months.",
      "To add an event for a cohort run, open the course's runs page (see **Cohort runs, calls and invites**) and press **Add event** in that run's Events section.",
      "To add an event for a group, open the group (see **Groups**) and press **Add event**.",
      "Fill in the title and the start; the end and a link are optional.",
      "To put the calendar in your phone's or computer's calendar app, press **Create link** under **Subscribe in your calendar** and paste the address into it.",
    ],
    tips: [
      "Times show in your own time zone.",
      "The subscription address is shown once. **Replace link** gives a new one and stops the old one working everywhere.",
      "An event for a run is seen by both tiers. An event for a group is seen only by that group's students, without the group's name.",
    ],
    goTo: { label: "Open Calendar", path: "/studio/calendar" },
    audience: "all",
  },
  {
    slug: "course-access",
    title: "Course access",
    purpose: "Open a self-paced paid course for a linked student who paid you outside the app.",
    steps: [
      "Open **Learners** and then the student's page. The student must be linked to you.",
      "Find **Course access**. It lists your self-paced courses.",
      "Press **Open access** on the course. The row then says **Access opened**.",
      "To take it back, press **Close access** and confirm.",
    ],
    tips: [
      "The same grants are listed on the course's own page under **Granted access**.",
      "If a student bought the course in the app, the row says **Purchased**. If they have it from an admin, it says so. Neither has a button: you cannot change what you did not give.",
      "Cohort courses do not use this. They use runs and invites.",
    ],
    goTo: { label: "Open Learners", path: "/studio/learners" },
    audience: "all",
  },
  {
    slug: "learners-and-stats",
    title: "Learners and stats",
    purpose: "See who is in your courses, how far they got, and how each exercise is going.",
    steps: [
      "Open **Learners**. Filter by Course and Run to see people, with lessons opened and completed and recordings sent.",
      "Open a learner's name for their page: lessons, recordings and feedback. For a linked student it also shows **Answers** with their scores, and **Notebook**: the fixes and AI summaries copied from their recordings in lessons you can read.",
      "For a whole course, open it and press **Stats**: how many learners opened and completed each lesson, and the average for each exercise.",
    ],
    tips: [
      "Scores are shown only for students linked to you. Other learners show no scores.",
      "A linked student's notebook shows only lessons you can read: courses you edit, and lessons or courses you assigned them. Their own notes are never shown, and nothing shows once the link ends.",
      "An exercise's average appears from 5 learners and counts each learner's first try. It restarts when you edit the exercise.",
      "You see only learners of the courses you edit.",
    ],
    goTo: { label: "Open Learners", path: "/studio/learners" },
    audience: "all",
  },
  {
    slug: "cohort-runs",
    title: "Cohort runs, calls and invites",
    purpose: "Run a course for a group on a common start date, with lessons opening week by week.",
    steps: [
      "Open the course and, under **Format**, choose Cohort. Give each lesson a week.",
      "Press **Runs and calls**, then **New run**. Give it a title and a start date.",
      "In the run, press **Add call** for each live call. **Repeat weekly** makes it a series.",
      "Under Invites, press **New invite**: type the learner's name and contact and choose Basic or Extended. Copy the link (it is shown once) and send it.",
      "To move a claimed learner between tiers, press **Change tier**. To end someone's access, press **Revoke**.",
    ],
    tips: [
      "A run's start cannot be changed once it has begun, and a published lesson's week cannot be moved later while a run is in progress.",
      "Extended learners see the run's calls. Basic learners do not.",
      "Add **How to join (link)** to the course so visitors know where to get access.",
      "An unclaimed invite can be deleted. A claimed one can only be revoked.",
    ],
    goTo: { label: "Open your courses", path: "/studio/courses" },
    audience: "all",
  },
  {
    slug: "your-seat",
    title: "Your seat and what a lapse does",
    purpose: "What your author seat allows, and what stays open if it ends.",
    steps: [
      "Your seat lets you create courses, edit them and use every Studio page.",
      "If the seat ends, a banner tells you at the top of every Studio page. Studio becomes read-only: buttons that change things are disabled.",
      "Ask the admin to extend the seat. Writing works again as soon as they do.",
    ],
    tips: [
      "Nothing is lost. Published courses stay up and students keep their access.",
      "You can still read and reply to messages and write feedback on recordings while the seat has ended.",
      "Your own data export includes the seat notes an admin keeps about you.",
    ],
    goTo: { label: "Open Studio", path: "/studio" },
    audience: "all",
  },
  {
    slug: "authors",
    title: "Authors: seats",
    purpose: "Give a teacher a seat, extend it, freeze it and mark the house seat.",
    steps: [
      "Open **Authors** in the menu. Under **Add a teacher**, type the email of an existing account, an optional public name and an optional **Through** date.",
      "Press **Add seat**. Copy the welcome message that appears and send it to the teacher yourself.",
      "To lengthen a seat, press **Extend**: pick a date, or use the +1, +3 and +12 month buttons to fill it, then press **Set date**.",
      "To stop a seat now, press **Freeze now** and confirm.",
      "Use **Mark as house seat** for the partner's own seat, or **Make a regular seat** to undo it.",
      "Each seat also has a **Course import** switch and a **Topics** switch. See **Import grants** and **Manage topics**.",
    ],
    tips: [
      "The teacher needs an account first. An unknown email is refused.",
      "A seat that ends within 7 days shows in the warning colour; an ended one in red.",
      "The notes field is private to admins, and is included in the teacher's data export.",
    ],
    goTo: { label: "Open Authors", path: "/studio/authors" },
    audience: "admin",
  },
  {
    slug: "catalogue-listing",
    title: "Catalogue listing",
    purpose: "Choose which published courses appear in the public catalogue.",
    steps: [
      "Open **Catalogue** in the menu, or open a course and find its **Catalogue** card.",
      "Switch a published course on to list it. Switch it off to take it out.",
    ],
    tips: [
      "A teacher's published course is not listed until you list it. It still opens by its link.",
      "A draft cannot be listed: the switch is disabled.",
      "Listed courses show **By <name>** on the course page, unless it is a house course.",
    ],
    goTo: { label: "Open Catalogue", path: "/studio/catalogue" },
    audience: "admin",
  },
  {
    slug: "free-access",
    title: "Free access",
    purpose: "Let someone take every course in the catalogue without paying.",
    steps: [
      "Open **Free access** in the menu.",
      "If the person has an account, type its email under **By email** and press **Give access**. It works at once. Tell them yourself: the app sends no email.",
      "For anyone else, press **Create link** under **By link**, copy the link and send it. It can't be shown again.",
      "They open the link, sign in or create an account, and press the button on the page. The list then shows their email.",
      "To stop it, press **Revoke** on their row, or **Cancel link** on a link nobody has used.",
    ],
    tips: [
      "A link works for one person and expires after 30 days.",
      "Courses you add to the catalogue later are included. A course you take out of the catalogue closes for them.",
      "A teacher's unlisted course stays closed.",
      "A cohort course opens in full, without waiting for its weeks. They get no calls and no teacher's feedback.",
      "Revoking keeps their progress and anything they bought.",
    ],
    goTo: { label: "Open Free access", path: "/studio/access" },
    audience: "admin",
  },
  {
    slug: "import-grants",
    title: "Import grants",
    purpose: "Let a teacher import a course from a file.",
    steps: [
      "Open **Authors**. Each seat has a **Course import** switch.",
      "Switch it on for a seat. The teacher then sees **Import from file** and **Imports** on the Courses page.",
      "Switch it off to remove the ability.",
      "The **Topics** switch beside it works the same way: it lets a teacher manage the catalogue's topics. See **Manage topics**.",
    ],
    tips: [
      "A teacher is limited to 3 imports in 24 hours.",
      "The switch shows the stored setting. If the seat has lapsed, the card says so: the import works again when the seat is extended.",
      "An imported file is sent to Anthropic to draft the course. The import form says so.",
    ],
    goTo: { label: "Open Authors", path: "/studio/authors" },
    audience: "admin",
  },
  {
    slug: "manage-topics",
    title: "Manage topics",
    purpose: "Choose the topics learners filter the catalogue by and that courses are tagged with.",
    steps: [
      "Open **Topics** in the menu. It is there for admins and for seats an admin has switched **Topics** on for.",
      "To add one, type the English and Russian labels under **Add a topic**. The code fills in from the English label; change it now if you want, then press **Add topic**.",
      "Change a name any time: edit the two labels and press **Save labels**.",
      "Use the arrows to move a topic up or down. The order is the order of the filter chips.",
      "Press **Retire** to take a topic out of the filters and the tagging list. It moves under **Retired**; press **Restore** to bring it back.",
    ],
    tips: [
      "The code is permanent. It appears in shared links, so it can't be changed after you add the topic. Labels can.",
      "Retiring is not deleting: courses keep their links to a retired topic, and restoring it brings every one back.",
      "The course count includes draft courses.",
      "A seat whose time has ended can't manage topics until it is extended.",
    ],
    goTo: { label: "Open Topics", path: "/studio/topics" },
    audience: "topics",
  },
  {
    slug: "costs",
    title: "Costs",
    purpose: "See what the app spends on Claude and AssemblyAI, what you paid, and how close you are to your limits.",
    steps: [
      "Open **Costs** in the menu. Pick a month with the arrows.",
      "**Paid this month** is the money you entered: bills plus credit top-ups. Usage at list price is shown beside it and is never added to it.",
      "To record a bill or a credit top-up, press **Add an expense**. Edit or delete it from its row.",
      "To watch a resource such as database size or egress, press **Add a limit**. Say whether the app measures it, or enter a reading by hand.",
      "To show a sponsor what the project spends, go to **Sponsor report** at the bottom of the page, choose the first and last month, and press **Download PDF**.",
    ],
    tips: [
      "The sponsor report has the paid totals by month and category, every expense with its reference, and the usage estimate with how it is calculated. It has no learner data.",
      "**Credit left (estimate)** comes from your last top-up and the app's usage, so it is only an estimate.",
      "The ledger holds no user, take or import id, so it survives account deletion.",
      "Prices were taken from the providers' pricing pages on 2026-10-24.",
    ],
    goTo: { label: "Open Costs", path: "/studio/costs" },
    audience: "admin",
  },
  {
    slug: "sales",
    title: "Sales",
    purpose: "Set a course's or a package's price in the app and see every order made through lava.",
    steps: [
      "Open **Sales** in the menu. It opens on **Orders**; open the **Prices** tab to set prices, or **Packages** to sell several courses together.",
      "Under **Prices**, find the course. Paste the offer id from lava's cabinet into **lava offer id**.",
      "Type the price lava charges in **EUR**, **USD** or both, such as 19 or 19.50. Leave a currency empty to not sell in it.",
      "Press **Save prices**. The course page then shows the buy button.",
      "To stop selling, press **Stop selling** and confirm. Everyone who bought it keeps access.",
      "Under **Packages**, open **New package**. Type the **Package key** (such as p1), the title in English and in Russian, and add its courses with **Add a course**; the arrows set their order. Tick **Active** and press **Create package**.",
      "Open the package to set its prices. There is one row per number of its courses a buyer already owns: **Owns none** is the full price, **Owns 1 of 4** the price for the other three, and so on. Each row has its own **lava offer id** and price; press **Save prices** on each.",
      "Under **Orders**, each order shows the course, the amount, the buyer and its status: **Awaiting payment**, **Paid**, **Failed**, **Cancelled**, **Refunded**, **Partly refunded** or **Chargeback**. Tap an order for the receipt email, the exact times and lava's invoice id.",
      "Orders are listed by month. Use the arrows to see an earlier month.",
      "To find one buyer, type their name or email and press Enter, or pick a status. Both search every month; **Clear filters** goes back to this month.",
    ],
    tips: [
      "The price here must be the price of the same offer in lava. If they differ, lava's payment does not open the course; the order stays **Awaiting payment**.",
      "A changed price applies to new checkouts. Orders already made keep their price.",
      "Once a day the app asks lava about orders still awaiting payment, so a lost notice from lava only delays access. A checkout nobody paid for is cancelled after a day.",
      "Refunds and chargebacks are made in lava's cabinet. A full refund or a chargeback closes the course for the buyer; a partial refund does not.",
      "Only cohort courses are missing from **Prices**: their seats are sold through runs and invites. They can't be in a package either.",
      "Buying a package opens only the courses the buyer doesn't have yet. A refund of the package closes those courses and leaves any course they bought on its own open.",
      "A package isn't sold while it is inactive, has no price for the buyer's count, or holds a draft course. The package key can't be changed once saved.",
      "A line above the orders appears when something needs a look: orders awaiting payment for over 2 days, chargebacks in the last 30 days, or a refund lava reported before the payment was confirmed.",
    ],
    goTo: { label: "Open Sales", path: "/studio/sales" },
    audience: "admin",
  },
];

/** Whether the reader may see an article (0206 Decision 8). */
export type GuideReader = { isAdmin: boolean; canImport: boolean; canManageTopics?: boolean };

export function canReadArticle(a: GuideArticle, who: GuideReader): boolean {
  if (a.audience === "all") return true;
  if (a.audience === "admin") return who.isAdmin;
  if (a.audience === "topics") return who.canManageTopics === true;
  return who.canImport;
}

export function visibleArticles(who: GuideReader): GuideArticle[] {
  return GUIDE_ARTICLES.filter((a) => canReadArticle(a, who));
}

export function findArticle(slug: string): GuideArticle | undefined {
  return GUIDE_ARTICLES.find((a) => a.slug === slug);
}
