import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of copy.ts's lesson sections (docs/decisions/0364): what a lesson page in Russian
 * shows on the player's buttons, the band, the strip and the completion card. The sign-up offer's
 * and the course-complete card's are ./signupOfferCopyRu.ts and ./courseCompleteCopyRu.ts. Formal «вы». Where a key existed before 0080 the pre-0080 Russian
 * is reused (`git show e609655^:lib/alliengll/copy.ts`); all of it is pending partner review, and
 * the consent line (./signupOfferCopyRu.ts) pending the owner's.
 *
 * SERVER ONLY by use: the lesson page sends these strings with its render (lessonCopyPayload.ts)
 * and Server Components (LessonBand, LessonUnavailable, TeaserBlock) read them directly. A Client
 * Component never imports this module, so the free lesson's JS carries one language
 * (`npm run budget:local`, 0364 "Measured").
 */
export const copyRu: {
  player: LessonCopy["player"];
  theory: LessonCopy["theory"];
  completion: LessonCopy["completion"];
} = {
  player: {
    submit: "Проверить",
    next: "Далее",
    retry: "Попробовать ещё раз",
    backToCourse: "К курсу",
    exercise: "Задание {n} из {m}",
    exercises: { one: "задание", few: "задания", many: "заданий", other: "задания" },
    clips: { one: "аудиозапись", few: "аудиозаписи", many: "аудиозаписей", other: "аудиозаписи" },
    minutes: "мин",
    lesson: "Урок {n} из {m}",
    progressLabel: "Прогресс урока",
    why: "Почему?",
    hide: "Скрыть",
    true: "Верно",
    false: "Неверно",
    dragReorderHint: "Удерживайте ручку и перетаскивайте, чтобы изменить порядок.",
    tapToMatch: "Нажмите, чтобы сопоставить",
    returnToPool: "Вернуть в список",
    allStatementsSorted: "Все утверждения распределены",
    correctAnswerPrefix: "Правильно",
    correctPositionPrefix: "Правильное место",
    gapLabel: "Пропуск",
    clearAll: "Очистить всё",
    allWordsPlaced: "Все слова расставлены",
    previousBestLabel: "Ваш лучший результат",
    previousBestNote: "Ответьте ещё раз, чтобы его побить. Лучший результат сохранится.",
    previousBestRestoredNote: "Ниже ваши последние ответы. Пройдите урок заново, чтобы побить результат: лучший сохранится.",
    retakeLesson: "Пройти урок заново",
    answeredBefore: "Уже отвечали",
    chapterAnswered: "готово",
    chapterAllAnswered: "всё готово",
    listened: "Прослушано",
    chapterToggle: "Показать или скрыть главу",
    contentsDoor: "Содержание",
    clearAnswer: "Убрать этот ответ",
    emptySlot: "Пустое место для ответа — нажмите, чтобы выбрать",
  },

  theory: {
    exampleLabel: "Пример",
    selfCheckPlaceholder: "Ваш ответ",
    selfCheckModelAnswerLabel: "Пример ответа",
    selfCheckShowModelAnswer: "Показать пример ответа",
    tableShow: "Показать текст",
    tableHide: "Скрыть текст",
    carouselLabel: "Картинки",
    carouselPrevious: "Предыдущая картинка",
    carouselNext: "Следующая картинка",
    videoTitle: "Видео к уроку",
    videoPlayAriaLabel: "Воспроизвести видео",
    videoClickToPlay: "Нажмите, чтобы посмотреть видео",
  },

  completion: {
    title: "Урок пройден",
    scoreLabel: "Ваш результат",
    nextLesson: "Следующий урок",
    reviewTitle: "Разбор ответов",
    reviewExercise: "Задание",
    scoreOf: "из",
    remaining: "Осталось {items}",
    remainingBody: "Ответьте на все задания, и здесь появится ваш результат.",
    remainingAnd: "и",
    remainingClipsBody: "Ответьте на все задания и прослушайте все аудиозаписи, чтобы завершить урок.",
  },

};
