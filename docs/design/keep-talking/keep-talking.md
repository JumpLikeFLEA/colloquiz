# Keep Talking

(Owner's document, attached to the /factory request on 2026-12-25. The "Questions" section — 250
questions, 50 per level — is omitted here because the identical list, in the same order, is in
`mockup.html` in this folder (the `LEVELS` array). IDs: `a2-01`..`a2-50`, `b1-01`..`b1-50`,
`b1plus-01`..`b1plus-50`, `b2-01`..`b2-50`, `c1-01`..`c1-50`, numbered in that order. Per level the
order is 8 life, 8 story, 9 opinion, 8 choose, 9 imagine, 8 explain. The original also mentions a
`keep-talking-questions.json`; it was not attached — generate it from the mock-up's list.)

A speaking game for Floyd. The learner picks a level, gets a random question and answers it out loud. A dino on a jetpack flies while they talk, and its rainbow trail follows their voice.

**Mock-up:** see `mockup.html` and the screenshots in this folder.
**Goal:** help learners who understand English but freeze when they have to speak.
**Levels:** A2, B1, B1+, B2, C1.
**Status:** clickable mock-up. The flow and the visuals are ready, but the voice in it is simulated.

## How to play

1. The learner chooses a level above the scene.
2. They press "Spin a question". The cloud flicks through a few questions for about a second and stops on one.
3. They have 15 seconds to think. They can ask for another question.
4. They press "Start talking" and speak for up to 90 seconds. They can finish at any moment.
5. The recording turns into a rainbow, where thin parts are pauses. The learner can listen to it.
6. They can answer the same question again. Both takes then appear one under the other.
7. AI feedback opens only if they press "Get feedback".

## Rules that matter

- **The recording never starts by itself**, even when the 15 seconds are over. The timer then changes to "Ready when you are".
- **A pause is not a mistake.** The dino drops lower and waits, but never falls, and nothing is lost.
- **Finishing early is fine.** Never show messages such as "You ran out of time" or "Too short".
- **No scores or grades.** The result is a rainbow and a few facts.
- **The second take is optional**, but its button is the most visible one.
- **The level is never random.** Only the question inside the chosen level is.

## Access

The game opens after the purchase of any course and then stays available at any time. Without a purchase, it is greyed out with an invitation to buy. This state is not in the mock-up yet.

## Screens

| State | On screen | Buttons | Dino |
| :---- | :---- | :---- | :---- |
| `start` | empty cloud, level setting | Spin a question | neutral |
| `spin` | questions flick through the cloud, about 1.1 s | none, level setting is off | neutral |
| `think` | question, bonus words, countdown from 15 | Another question, Start talking | neutral |
| `rec` | question, bonus words, timer, progress bar | Finish | happy, mouth open |
| `done` | one or two rainbows with facts | Play, Say it again, better, New question, Get feedback | hidden |

- Changing the level resets the round and goes back to `start`. It is not possible during `spin` and `rec`.
- "Say it again, better" goes to `think` with the same question.
- After a third take, keep the first one and replace the second, so that the learner always compares with the start.
- "New question" clears the takes on the screen.

## Choosing a question

```json
{ "id": "b1-09", "level": "B1", "type": "story", "text": "Tell me about a trip that didn’t go to plan." }
```

- Pick at random from the questions of the chosen level.
- Never give two questions of the same `type` in a row. Without this rule, a random order still feels repetitive. If more than half of the questions left are of one type, take that type next, so that they don't pile up at the end.
- Don't repeat a question until all 50 have come up. Then start again, but not with the last one.
- Save the list of used questions for each learner, so that it survives closing the page.
- "Another question" counts the skipped question as used.

| Type | What the learner does | Per level |
|---|---|---|
| `life` | talks about themselves and people they know | 8 |
| `story` | tells about something that happened | 8 |
| `opinion` | says what they think, and why | 9 |
| `choose` | picks one of two options | 8 |
| `imagine` | thinks about a "what if" | 9 |
| `explain` | explains, advises, describes or persuades | 8 |

The level depends on the language the learner needs for the answer, not on how big the topic is. "Can money make people happy?" works at A2 because it can be answered in simple words.

- Keep the `id` stable. Texts may be edited later.

If the learner's level is known from the entry test or their last course, select it in advance. They can still change it.

## Recording

- Ask for microphone access when the learner first presses "Start talking", not when the page opens.
- Stop automatically at 90 seconds.
- Use the volume of the microphone for the flight. No speech recognition is needed for this part.
- Measure the background noise for a moment first, and count as voice only what is louder than that.
- A long pause is silence of 1 second or more.

### Rainbow and flight

The mock-up updates 20 times a second. Two smoothed values drive everything:

| Value | While talking | During silence | Smoothing per step |
| :---- | :---- | :---- | :---- |
| height of the dino, 0 to 1 | moves gently between 0.44 and 1 | goes down to 0.05 | 0.06 up, 0.05 down |
| width of the rainbow, 0 to 1 | 0.55 to 1, by volume | 0.12 | 0.14 |

Save both values during the recording. The rainbow on the result screen is drawn from the same data.

## Bonus words

- Show three random words from the learner's Notebook. With fewer than three, show what there is. With none, hide the block.
- A word lights up yellow when the learner says it. Nothing happens if they don't.
- Other forms count: *got lost* is a match for *get lost*.
- Lighting up during speech needs live speech recognition. If that is too expensive or slow, light the words up on the result screen after transcription.

## Result

For each take, show the length in seconds, the number of long pauses and the number of bonus words. "Play" plays the recording, and a white line moves along the rainbow.

## AI feedback

- It runs only when the learner asks for it, which also keeps costs down.
- It has two parts: one thing that worked and one thing to try next time.
- For A2 it is in Russian, from B1 up in English, as in written tasks.
- With two takes, it can compare them.
- Alina writes the prompts.

## Interface text

Floyd has two interface languages. The questions and bonus words always stay in English.

| Where | English | Russian |
| :---- | :---- | :---- |
| Label | Speaking game | Разговорная игра |
| Intro | Choose your level, spin a question and talk about it. The dino flies while you speak and waits while you think. | Выберите уровень, получите случайный вопрос и ответьте на него вслух. Динозавр летит, пока вы говорите, и ждёт, пока вы думаете. |
| Level | Your level | Ваш уровень |
| Time | Up to 90 seconds to talk | До 90 секунд на ответ |
| Empty cloud | Your question will land here | Здесь появится ваш вопрос |
| Start | A random question for your level | Случайный вопрос для вашего уровня |
| Button | Spin a question | Получить вопрос |
| Spinning | Spinning… | Выбираем вопрос… |
| Thinking | Think for a moment: 15 | Время подумать: 15 |
| Time is up | Ready when you are | Начинайте, когда будете готовы |
| Button | Another question | Другой вопрос |
| Button | Start talking | Начать говорить |
| Button | Finish | Закончить |
| Words | Bonus words | Бонусные слова |
| One take | That was your voice | Так звучал ваш голос |
| Two takes | Two takes, one question | Две попытки, один вопрос |
| Take | Take 1 | Попытка 1 |
| Facts | 48 seconds, 3 long pauses, 1 bonus word | 48 секунд, 3 долгие паузы, 1 бонусное слово |
| Button | Say it again, better | Сказать ещё раз, лучше |
| Button | New question | Новый вопрос |
| Button | Get feedback | Получить разбор |
| No microphone | We can't hear you. Allow the microphone in your browser and try again. | Мы вас не слышим. Разрешите доступ к микрофону в браузере и попробуйте ещё раз. |
| Only silence | We didn't catch any sound. Check your microphone and try again. | Звука не было. Проверьте микрофон и попробуйте ещё раз. |
| Locked | Keep Talking opens with any course. | Keep Talking открывается с покупкой любого курса. |

The last three rows are not in the mock-up yet. Russian needs correct plural forms: 1 секунда, 2 секунды, 5 секунд.

## When something goes wrong

| Case | What to do |
| :---- | :---- |
| Microphone access is refused | show the message, keep the question |
| Only silence was recorded | show the message, don't save the take |
| The page is closed or loses focus while recording | stop and keep what was recorded |
| Upload fails | keep the recording on the device and offer to try again |
| Feedback fails | keep the result on the screen and offer to try again |

## Visual design

Fonts: Unbounded for headings and the timer, Montserrat for everything else.

| Element | Colour |
| :---- | :---- |
| Night sky | `#2A2160` |
| Hills | `#43388D`, `#584AAE` |
| Moon | `#EDE7FF`, craters `#D8CEF8` |
| Main button, progress bar | `#5740D1` |
| Chosen level, bonus word that was said | `#FBE673` |
| Bonus word outline | `#8B78E6` |
| Record and stop icons | `#E8705F` |
| Text and outlines | `#1D1A38` |
| Rainbow | `#EF6F6C` `#F59F5B` `#F8DB6C` `#7BCB8F` `#6CAFE6` `#A78BEA` |

- The main layout is a computer screen, with a 2:1 scene. On screens 640 px wide or less it becomes 4:5, and the bonus words move to the bottom.
- Questions longer than 52 characters use a slightly smaller font. All 250 fit the cloud.
- With "reduce motion" on, turn off the spinning, the hills and the swaying. The rainbow still follows the voice.
- All buttons work from the keyboard.
- Don't use the prism from the cover of The Dark Side of the Moon.

Dino images are the same as in Dino Doors: `fly.webp` and `happy.webp`, 1200 × 800, transparent background (already in the repo at `public/images/dino/doors/`). The rainbow starts at the jetpack nozzle, 33.6% from the left and 36.8% from the top.

## What is simulated in the mock-up

- The microphone, the voice and the pauses. The second take always has fewer pauses.
- The bonus words and the moments when they light up.
- "Play": the line moves, but there is no sound.
- The feedback text.
- The buttons "Hold to pause the voice" and "Skip to the end" are only for showing the mock-up. Leave them out of the real game.

## Open questions

- Are recordings stored, and for how long? Can the learner delete them?
- Is there a daily limit on AI feedback?
- Does the learner see their earlier answers to the same question?
- Should mistakes from the feedback go to the Notebook, as they do in courses?
