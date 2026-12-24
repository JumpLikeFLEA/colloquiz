# Onboarding quiz: questions, routes and copy

The landing's "Start for free" opens this quiz (owner, 2026-11-28, docs/decisions/0257). It suggests one or two **routes**, each a package of three to five courses, and the course to start with, whose lesson 1 is free. It is a recommendation, not a placement test: nothing is scored, stored or gated.

Source: the partner's draft «Кнопка «Start for free»: опросник, который подбирает маршрут» (claude.ai artifact 9NrjWsJLwSZwMxMSTYoZav, read 2026-11-28). The Russian copy below is hers, verbatim. The English was translated in a chat session on 2026-11-28 and is pending her review. Lines marked (new) are not in her draft. `lib/onboarding/` implements this file: change both in the same commit.

## Flow

1. **Q1, goal.** One or two of six. With two, "first" means the order of the list below, not the order they were tapped.
2. **Q2, level.** Answers 1–2 give A2; answers 3–4 give B1.
3. **For each goal, in list order:** the package is the goal × level cell below. If that package is already in the result, the goal asks nothing more. Otherwise, if the cell names a Q3 branch, ask it and start with the answer's course; if not, start with the cell's default.
4. **Result:** one card per package, in the order found.

A learner therefore sees two to four questions: Q1, Q2 and one Q3 for each new package that has a branch. Until the level is known, the progress line counts three.

## Q1 — «Для чего вам сейчас больше всего нужен английский?» / "What do you need English for most right now?"

Hint: «можно выбрать до двух» / "pick up to two".

| # | code | RU | EN |
|---|---|---|---|
| 1 | talk | Свободнее разговаривать с людьми | To talk with people more freely |
| 2 | travel | Путешествовать без стресса | To travel without stress |
| 3 | work | Для работы | For work |
| 4 | grammar | Разобраться с грамматикой и говорить без ошибок | To get grammar straight and speak without mistakes |
| 5 | natural | Я уже говорю, но хочу звучать живее и естественнее | I already speak, but I want to sound livelier and more natural |
| 6 | fun | Учить английский с удовольствием и пополнять словарь | To enjoy learning English and grow my vocabulary |

## Q2 — «Что из этого про вас?» / "Which sounds most like you?"

| # | level | RU | EN |
|---|---|---|---|
| 1 | A2 | Понимаю простые фразы, но заговорить очень трудно | I understand simple phrases, but speaking is really hard |
| 2 | A2 | Могу рассказать о себе и о своём дне, но просто и с паузами | I can talk about myself and my day, but simply and with pauses |
| 3 | B1 | Поддерживаю разговор на знакомые темы, но речь простая и бывают ошибки | I can keep up a conversation on familiar topics, but my English is simple and I make mistakes |
| 4 | B1 | Свободно говорю на бытовые темы и о работе, хочу звучать увереннее | I speak freely about everyday things and work, and I want to sound more confident |

Answer 1 counts as A2 for now, because the catalogue starts at A2. If beginner courses appear, it becomes a branch of its own.

## Goal × level

| goal | A2 | B1 |
|---|---|---|
| talk | p1, Q3 = 3A | p4, Q3 = 3B |
| travel | p3, Q3 = 3C | p3, Q3 = 3C |
| work | p1, Q3 = 3D (A2 column); next step: p6 | p6, Q3 = 3D (B1 column) |
| grammar | p2, Q3 = 3E | p5, Q3 = 3F |
| natural | p1, no Q3, start: no-way | p4, Q3 = 3B |
| fun | p1, no Q3, start: no-way; the songs note | the songs showcase, no Q3; also fits: p4 |

## Packages

Courses in package order. "File" means authored/courses/<slug>.json existed at 84a3753; "live" means published and listed on 2026-11-28. On 2026-12-23 the "What's next?" spec (docs/decisions/0354) set p2 and p3 to five courses, in its order, and corrected two slugs to the hosted and authored ones (zombie-apocalypse-plan, dont-be-like-a-gta-6-npc); the same packages serve both features.

| key | RU | EN | level | courses (slug — title) |
|---|---|---|---|---|
| p1 | Начать говорить | Start speaking | A2 | no-way — No way! (live) · fine-thanks-and-you — Fine, thanks. And you? (file) · whats-the-word — What's the word? (live) · talking-about-nothing — Talking About Nothing (file) |
| p2 | Времена в деле | Tenses in action | A2 | groundhog-day — Groundhog Day (file) · groundhog-day-2 — Groundhog Day 2: Tuesday · what-happened-last-night — What Happened Last Night? (file) · where-were-you-at-9-p-m — Where Were You at 9 p.m.? · new-year-new-me — New Year, New Me |
| p3 | Поездка без стресса | Stress-free travel | A2 | your-suitcase-flew-without-you — Your Suitcase Flew Without You · one-star — One Star · the-key-is-under-the-mat — The Key Is Under the Mat · sauce-on-the-side — Sauce on the Side · just-smile-and-wave — Just Smile and Wave |
| p4 | Звучать живее | Sound livelier | B1 | tricky-pairs — Tricky Pairs (live, no lessons yet) · drama-queen — Drama Queen · conspiracy-theory — Conspiracy Theory |
| p5 | Грамматика B1 в речи | B1 grammar in speech | B1 | never-have-i-ever — Never Have I Ever · how-long-have-you-been-seventeen — How Long Have You Been Seventeen? · zombie-apocalypse-plan — The Zombie Apocalypse Plan · how-to-gossip-in-english — How to Gossip in English |
| p6 | Английский для работы | English for work | B1+ | houston-we-have-a-problem — Houston, We Have a Problem · pineapple-on-pizza — Pineapple on Pizza · explain-your-job-to-grandma — Explain Your Job to Grandma · dont-be-like-a-gta-6-npc — Don't Be Like a GTA 6 NPC |
| songs | Курсы по песням | Learning with songs | B1–B2 | songs-enjoy-the-silence (live, B1) · songs-in-the-end (file, B1) · songs-still-waiting (file, B1) · songs-the-kids-arent-alright (file, B1) · songs-boulevard-of-broken-dreams (file, A2) · songs-lonely-day (file, A2) |

Slugs: a course with a file keeps the file's slug. Every other slug is the one Studio derives from the title (slugifyLessonTitle, lib/lessonSlug.ts), so a course created in Studio under exactly that title joins its route with no code change.

## Q3 branches

The answer decides the first course; the package's other courses follow in package order.

### 3A — talk + A2 → p1 — «Что чаще всего происходит в разговоре?» / "What happens most often when you talk to someone?"

| # | RU | EN | start |
|---|---|---|---|
| 1 | Теряюсь и не знаю, как отреагировать | I get lost and don't know how to react | no-way |
| 2 | Отвечаю коротко, и разговор затухает | I give short answers and the conversation dies out | fine-thanks-and-you |
| 3 | Забываю нужное слово и замолкаю | I forget the word I need and go quiet | whats-the-word |
| 4 | Не знаю, о чём говорить с малознакомыми людьми | I don't know what to talk about with people I barely know | talking-about-nothing |

### 3B — talk + B1 and natural + B1 → p4 — «Что мешает звучать так, как хочется?» / "What stops you from sounding the way you want?"

| # | RU | EN | start |
|---|---|---|---|
| 1 | Говорю одними и теми же простыми словами | I keep using the same simple words | drama-queen |
| 2 | Сомневаюсь, какое слово выбрать, и боюсь сказать не то | I'm not sure which word to pick, and I'm afraid of saying the wrong thing | tricky-pairs |
| 3 | Тяжело связывать мысли, предложения не складываются | It's hard to link my thoughts; my sentences don't come together | conspiracy-theory |

### 3C — travel, either level → p3 — «Что в поездке пугает больше всего?» / "What scares you most about a trip?"

| # | RU | EN | start |
|---|---|---|---|
| 1 | Аэропорт: задержки, багаж, пересадки | The airport: delays, luggage, connections | your-suitcase-flew-without-you |
| 2 | Отель: заселение и проблемы с номером | The hotel: checking in and problems with the room | one-star |
| 3 | Кафе и рестораны | Cafés and restaurants | sauce-on-the-side |
| 4 | Не понимаю, что мне говорят | I don't understand what people say to me | just-smile-and-wave |

### 3D — work → p6 (B1) or p1 (A2) — «Что на работе даётся труднее всего?» / "What's hardest for you at work?"

The same question at both levels; the courses differ.

| # | RU | EN | B1: p6 | A2: p1 |
|---|---|---|---|---|
| 1 | Созвоны и встречи | Calls and meetings | houston-we-have-a-problem | whats-the-word |
| 2 | Высказать мнение и не согласиться | Giving my opinion and disagreeing | pineapple-on-pizza | no-way |
| 3 | Рассказать, чем я занимаюсь | Explaining what I do | explain-your-job-to-grandma | fine-thanks-and-you |
| 4 | Small talk с коллегами | Small talk with colleagues | dont-be-like-a-gta-6-npc | talking-about-nothing |

### 3E — grammar + A2 → p2 — «О чём вам труднее всего рассказать?» / "What's hardest for you to talk about?"

| # | RU | EN | start |
|---|---|---|---|
| 1 | Что я обычно делаю и что происходит сейчас | What I usually do and what's happening now | groundhog-day |
| 2 | Что было вчера | What happened yesterday | what-happened-last-night |
| 3 | Что я делал в какой-то момент | What I was doing at a particular moment | where-were-you-at-9-p-m |
| 4 | О планах | My plans | new-year-new-me |

### 3F — grammar + B1 → p5 — «О чём вам труднее всего рассказать?» / "What's hardest for you to talk about?"

| # | RU | EN | start |
|---|---|---|---|
| 1 | О своём опыте: «я никогда не…», «я уже…» | My experiences: "I've never…", "I've already…" | never-have-i-ever |
| 2 | Как давно я что-то делаю | How long I've been doing something | how-long-have-you-been-seventeen |
| 3 | Что было бы, если… | What would happen if… | zombie-apocalypse-plan |
| 4 | Что сказал кто-то другой | What someone else said | how-to-gossip-in-english |

## Special cases

- **Two goals, one package** (talk + natural at B1, talk + work at A2): one route; only the first goal in list order asks its Q3.
- **work + A2:** p1 as the foundation, and the next-step line points to p6. The line shows whenever work is among the goals at A2, even when p1 came from another goal.
- **travel + B1:** p3, shown with no remark.
- **fun + A2:** p1 starting with No way!, plus the songs note. The note shows only while no A2 song course is live, so it cannot become untrue.
- **fun + B1:** the songs showcase, which lists the live song courses, each linking to its course page, plus the also-fits line for p4. The line is dropped when p4 is already one of the result's routes.

## The result

- Course order in a route: the start course first, then the package's other courses in package order.
- A course is **live** when it is published and listed, and **playable** when it is live and has a lesson open to the viewer (the course page's own rule, firstOpenLesson). A live course links to its course page and shows its title from the database. Any other course shows its title from this file and the Coming soon badge, with no link.
- The start link goes to the first open lesson of the first playable course in route order. If the route has no playable course, the result shows the "nothing playable" note and links to the first playable course of p1; failing that, to the first catalogue course with an open lesson.
- Each route card has its own Start for free button. Below the cards: Start over and See all courses (/#catalogue).
- Each live, self-paced course on sale shows the course page's price and buy link (PAY-012, 0323 Decision 5). The result asks for no sign-in (the draft: «Результат не закрываем требованием email или Telegram»).
- The answers live in the URL. A reload or another browser shows the same result, and Back from the lesson returns to it. Nothing is stored.

## Copy

| key | RU | EN |
|---|---|---|
| intro title (on Q1) | Найдём, с чего начать именно вам | Let's find where you should start |
| intro line | 2–4 вопроса · 30 секунд | 2–4 questions · 30 seconds |
| step label | Вопрос {n} | Question {n} |
| step label on a Q3 | Вопрос {n} · {goal}* | Question {n} · {goal} |
| back | Назад | Back |
| next | Дальше | Next |
| last Q3 button | Показать маршрут | Show my route |
| no goal picked | Выберите хотя бы один вариант | Pick at least one |
| too many goals | Можно выбрать не больше двух | You can pick up to two |
| no answer | Выберите вариант | Pick an answer |
| result eyebrow | Ваш результат | Your result |
| route tag | Маршрут · {level} | Route · {level} |
| said, with a Q3 | Вы сказали: «{answer}»*. Этот маршрут как раз про это. | You said: "{answer}". This route is about exactly that. |
| said, without a Q3 | Маршрут под вашу цель: «{goal}»*. | A route for your goal: "{goal}". |
| start badge | Начните отсюда, урок 1 бесплатно | Start here: lesson 1 is free |
| coming soon (new) | Скоро | Coming soon |
| start button | Начать бесплатно | Start for free |
| next step (work + A2) | Следующий шаг: «Английский для работы» | Next step: "English for work" |
| songs note (fun + A2) | Курсы по песням откроются на уровне B1 | Song courses open up at B1 |
| songs card line | Выберите любимую песню, первый урок бесплатно. | Pick a song you love; the first lesson is free. |
| also fits (fun + B1) | Ещё подойдёт маршрут «Звучать живее»: Tricky Pairs, Drama Queen, Conspiracy Theory | The "Sound livelier" route fits too: Tricky Pairs, Drama Queen, Conspiracy Theory |
| nothing playable (new) | Этот маршрут ещё наполняется. А пока начните с бесплатного урока курса «{title}». | This route is still being filled. Meanwhile, start with the free lesson of "{title}". |
| buy link (course hero's) | Купить курс · {price} | Buy the course · {price} |
| start over | Пройти заново | Start over |
| all courses | Посмотреть все курсы | See all courses |
| landing closingTitle (changed; new) | Найдём ваш первый урок за 30 секунд | Find your first lesson in 30 seconds |

\* In Russian the quoted goal or answer starts with a lower-case letter, as in her prototype ("Small talk с коллегами" becomes "small talk с коллегами"). English quotes it as written.

## Not in v1

The draft's pricing and follow-up ideas wait for PAY-002:
- the bundle price next to the price of its courses bought one by one;
- Buy route, and a cheaper combo for two routes;
- the screen after a free lesson 1: continue this course, or the whole route;
- the next course's free lesson 1;
- one or two Telegram-bot reminders, one of them in the New Year sale;
- upgrading to the bundle with credit for a course already bought.

## Open with the partner

- Tricky Pairs is A2 on the site and in its file, but sits in the B1 package p4.
- Two A2 song courses exist (Boulevard of Broken Dreams, Lonely Day). Should fun + A2 offer them?
- A song course for p4, which has three courses.
- Her review of the English, and of the lines marked (new).
