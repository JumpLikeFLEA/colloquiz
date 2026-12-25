# Floyd: My learning page redesign

> **Owner decision (2026-12-25):** the EN/RU language switch on every page (section 4, "Language switch on every page") is APPROVED. It overrides docs/handoff.md's "Do not extend the toggle without asking". Record it in docs/decisions/ and update docs/handoff.md ("Audience and language") in the same commit.

Mockup: https://claude.ai/artifact/VCtNrhqsnqpHsg5sfZfyCQ#page-6debe649d5a4 (page "My learning"; press Play to try the tabs and the language switch). The owner's spec file pointed at https://claude.ai/artifact/9v2kTHFUdKV43yQq67oRPZ; the owner's /factory message gave the VCtNrhqsnqpHsg5sfZfyCQ link.

The mockup has four screens: a learner with a course and a new learner, each on desktop and on a phone. The second canvas page, "Шапка, первый вариант", is an old header draft. Ignore it.

## 1. Goal

The page should answer one question: "What do I do now?" Today every card looks the same and the main action sits at the bottom.

## 2. What changes

| Now | New |
| :---- | :---- |
| Tabs Overview / Notebook / Settings | Removed |
| Settings tab | Gear button in the header. It opens the existing Settings page |
| "Your account" label, "My learning" title, subtitle | A greeting with the learner's name |
| Notebook as a plain row | Large yellow Notebook block with a preview |
| Quiz at the bottom | Quiz block next to Notebook, same size |
| Empty dashed Courses box | Main block at the top: start or continue |
| Studio card on the page | Moved to the profile menu, shown only to accounts with Studio access |
| (none) | New block: Keep Talking, a speaking game |

Notebook and Quiz are two separate features with two separate buttons:

- **Notebook** stores everything: saved words, saved phrases, and fixes from recordings.
- **Quiz** only trains saved words.

## 3. Page order

|  | New learner | Learner with a purchased course |
| :---- | :---- | :---- |
| 1 | Header | Header |
| 2 | Greeting | Greeting |
| 3 | Main block: free lesson | Main block: continue the course |
| 4 | Notebook + Quiz | Keep Talking (open) |
| 5 | Keep Talking (locked) | Notebook + Quiz |
| 6 | (none) | My courses (if there are other courses) |

A learner who has started only a free lesson sees "continue the lesson" in the main block. Keep Talking stays locked and stays below Notebook + Quiz. My courses, if shown, goes last.

## 4. Header

Left: the current Floyd logo, unchanged. The logo in the mockup is a stand-in.

Right, in this order:

1. "All courses" link (hidden on phones)
2. Language switch EN / RU. It changes the interface at once, and the choice is remembered
3. Profile button "My learning" with the avatar (phones: avatar only)
4. Gear button, `aria-label` "Settings" / "Настройки". It opens the Settings page. No popup

### Language switch on every page

The EN / RU switch must be in the header of **every page**, not only the landing page: landing, catalogue, course page, lessons, My learning, Notebook, Quiz and all its modes, Keep Talking, Settings, sign-in and payment pages that belong to Floyd.

- Same place and same look everywhere.
- One choice for the whole site. The learner sets it once, and every page opens in that language. For signed-in learners, save it in the account, so it also works on another device.
- Switching keeps the learner on the same page. In a lesson, Quiz or Keep Talking it must not reset progress, typed answers or recordings.
- It changes only the interface: menus, buttons, hints, messages. It does not change the course content.
- On phones the switch stays visible in the header. Do not hide it in a menu.

All controls are 44px high and stay in one row on phones. If the Settings page has its own language option, keep it in sync with the switch or remove it.

## 5. Main block

**New learner:** lilac block, text on the left, the flying dino with a rainbow trail on the right.

- "Start for free" does what the current button does.
- "Browse courses" opens the catalogue.

**Learner with a started course:** course cover, "Lesson 3 of 6", course title, one line about where they stopped, a progress bar with one segment per lesson, and one button.

- Show only one course: the one opened most recently. Other courses are in My courses.
- If the learner has purchased courses but has not started any, show the first of them, without the progress line, with the button "Start the course".
- When this course is finished, show the next course in progress. If there is none, show the first purchased course that is not started. If there are none left, show "Choose your next course" with a button to the catalogue.
- The button opens the lesson where the learner stopped.
- Progress segments: finished = purple, current = yellow, not started = white.
- The line about where they stopped needs its own text for each lesson. If there is no text, hide the line.

## 6. Notebook

Yellow block that looks like a notebook page with three tabs: **Words**, **Phrases**, **Fixes**.

- A tab switches the preview inside the block. It does not leave the page.
- Words: the 4 latest saved words with translations.
- Phrases: the 4 latest saved phrases.
- Fixes: the 3 latest fixes. The wrong sentence is crossed out, the right one is below it, with the corrected part highlighted in green.
- "Open Notebook" opens the full Notebook.
- An empty tab shows a short hint (texts in section 10).

Tab names must match the sections of the real Notebook. If they are different there, use the real names.

## 7. Quiz

White block, same size as Notebook, with a night scene from Dino Doors.

- Four buttons open each mode directly: Study, Test, Match, Dino Doors.
- "Open the Quiz" opens the Quiz page.
- The text shows the real number of saved words.
- No saved words: the modes run on six ready-made words, and the text says so.
- With saved words the scene shows the dino. For a new learner it shows a cloud with a word instead, because the dino is already in the main block.

## 8. Keep Talking (new)

A speaking game for practice at any time. The learner chooses a level (A2, B1, B1+, B2), spins a random question and talks about it. The dino flies while they speak and waits while they think. B2 has 90 seconds to talk. The game screen has its own mockup; this file covers only the block on My learning.

**Access:** opens after the purchase of any course or package. A free lesson does not open it. It opens right after payment, with no extra step.

### Open

- Full-width dark block. No dino here.
- The visual is a record button based on the "o" in the Floyd logo: a rainbow ring, a pink centre, a white microphone, and rainbow sound waves on both sides.
- Both the "Start talking" button and the record button open the game. Recording does not start on this page.

### Locked

- Same layout, all grey. A lock replaces the microphone, and the round button is not clickable.
- A small label on top: "Opens with any course".
- "Choose a course" stays bright and opens the catalogue.
- Text must stay readable on grey: contrast at least 4.5:1.

Check access on the server too, so a direct link to the game does not open it without a purchase. Send those learners to the catalogue.

## 9. My courses

All the learner's other courses: started, purchased and finished. The course in the main block is not repeated here. If there are no other courses, hide the whole section.

- Order: in progress first (most recently opened at the front), then purchased but not started, then finished.
- Each card has a cover, a title, a progress bar and a status: "Lesson 4 of 5", "Not started" or "Finished".
- A click opens the course. It then becomes the course in the main block.
- "All courses" opens the catalogue.

## 10. Interface texts

Course titles and the names Notebook, Quiz, Study, Test, Match, Dino Doors and Keep Talking are not translated.

| Place | EN | RU |
| :---- | :---- | :---- |
| Greeting, new | Hi, {name}! | Привет, {name}! |
| Greeting, returning | Welcome back, {name}! | С возвращением, {name}! |
| Header link | All courses | Все курсы |
| Profile button | My learning | Моё обучение |
| Main block title, new | Your first lesson is free | Первый урок бесплатный |
| Main block text, new | Record your voice at the start and at the end, and hear the difference in one lesson. | Запишите голос в начале и в конце урока и услышьте разницу. |
| Main block buttons, new | Start for free / Browse courses | Начать бесплатно / Все курсы |
| Lesson number | Lesson {n} of {total} | Урок {n} из {total} |
| Where they stopped (example) | You stopped at the hotel reception. Let's go on. | Вы сейчас у стойки отеля. Продолжим? |
| Main block button | Continue the lesson | Продолжить урок |
| Main block button, not started | Start the course | Начать курс |
| Main block, nothing left | Choose your next course | Выберите следующий курс |
| Main block button, nothing left | Browse courses | Все курсы |
| Notebook text | Your words, phrases and the fixes from your recordings | Ваши слова, фразы и исправления из записей |
| Notebook tabs | Words / Phrases / Fixes | Слова / Фразы / Ошибки |
| Notebook button | Open Notebook | Открыть Notebook |
| Empty Words | See a useful word in a lesson? Save it, and it will be waiting for you here. | Встретите в уроке полезное слово, сохраните его, и оно появится здесь. |
| Empty Phrases | Save a whole phrase from a lesson, and you will find it here. | Сохраните из урока целую фразу, и она появится здесь. |
| Empty Fixes | Record your voice in a lesson, and your fixes will appear here. | Запишите голос в уроке, и здесь появятся исправления. |
| Quiz text | Practise the {n} words you saved | Потренируйте свои {n} слов |
| Quiz text, no words | No saved words yet? Try the games with six of ours. | Ещё нет своих слов? Попробуйте игры с шестью нашими. |
| Quiz button | Open the Quiz | Открыть Quiz |
| Keep Talking text | Get a random question for your level and talk about it. Come back any time you want to speak. | Случайный вопрос вашего уровня, и можно говорить. Заходите, когда захочется потренировать речь. |
| Keep Talking button | Start talking | Начать говорить |
| Locked label | Opens with any course | Открывается с любым курсом |
| Locked text | A random question and your voice, any time you like. Get any course to open Keep Talking. | Случайный вопрос и ваш голос в любое время. Купите любой курс, и Keep Talking сразу откроется. |
| Locked button | Choose a course | Выбрать курс |
| Courses title | My courses | Мои курсы |
| Finished course | Finished | Пройден |
| Purchased, not started | Not started | Не начат |

Use correct plural forms for {n}: 1 word / 2 words; 1 слово / 2 слова / 5 слов. For one word the Russian line is "Потренируйте своё слово".

## 11. Style

Keep the current Floyd style: light grid background, dark outlines, hard shadows, Unbounded for headings, Montserrat for text.

| Use | Colour |
| :---- | :---- |
| Page background / grid | `#FAF9FE` / `#F0EFF4` |
| Outlines and shadows | `#1D1A38` |
| Main button | `#5740D1` |
| Main block | `#CDC2F7` |
| Notebook, Keep Talking button | `#FBE673` |
| Phrases tab / Fixes tab | `#BFE3CF` / `#FFD3C2` |
| Quiz mode buttons | `#E9E3FD` |
| Keep Talking, open | `#2A2160`, text `#E4DCFF` |
| Record button centre | `#D63A6E` |
| Rainbow | `#EF6F6C` `#F59F5B` `#F8DB6C` `#7BCB8F` `#6CAFE6` `#A78BEA` |
| Keep Talking, locked | background `#ECEBF1`, outline `#A5A3B1`, text `#5C5B6B` |

- Content width: up to 1040px. Block outline 2px, corner radius 20 to 22px, shadow 5px 5px 0.
- The dino floats gently up and down. Turn all motion off when the device asks for reduced motion.

## 12. Phones

- All blocks go in one column, in the order from section 3.
- Course cards go two in a row.
- Buttons are at least 44px high.
- Nothing scrolls sideways.

## 13. Sample data in the mockup

The name Chloe, the words, phrases and fixes, the lesson numbers and the progress are examples. Use real data.

## 14. Not decided yet

Do not build these until Alina confirms:

1. One free trial question in Keep Talking before it locks.
2. A Keep Talking offer on the screen after the free lesson.

## 15. Done when

- [ ] The tabs are gone, and the gear opens the Settings page
- [ ] The language switch changes every text on the page, and the choice stays after a reload
- [ ] The language switch is in the header of every page, and switching inside a lesson does not lose answers or recordings
- [ ] A new learner, a free-lesson learner and a paying learner each see the right blocks in the right order
- [ ] With several courses, the main block shows the last opened one, and the others are in My courses in the right order
- [ ] Notebook and Quiz open two different places
- [ ] Each Quiz mode opens directly from its button
- [ ] Keep Talking is locked without a purchase, also by direct link, and opens right after payment
- [ ] Empty Notebook tabs and a Quiz with no saved words look right
- [ ] Learners do not see Studio
- [ ] The page works at 390px wide with no sideways scroll
