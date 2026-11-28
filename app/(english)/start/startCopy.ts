import type { BranchKey, GoalKey, PackageKey } from "@/lib/onboarding/routes";
import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";

/**
 * ONB-002 (docs/decisions/0257) — the onboarding quiz's strings, EN and RU,
 * transcribed from docs/onboarding-quiz.md ("Copy" and the question tables):
 * change both in the same commit. The Russian is the partner's, verbatim; the
 * English was translated in a chat session on 2026-11-28 and is pending her
 * review. `backHome` is not in the spec (the top bar's back link; added by
 * ONB-002); `comingSoon` and `nothingPlayable` are the spec's (new) lines.
 * Everything here is read by Server Components, so a lang's
 * strings are never shipped as a whole object to a client.
 *
 * `{n}`, `{goal}`, `{answer}`, `{level}`, `{title}` are filled by `fill`.
 * In Russian a quoted goal or answer starts lower-case (`lowerFirst`), as in
 * the partner's prototype; English quotes it as written.
 */

export interface BranchCopy {
  title: string;
  options: readonly string[];
}

export interface StartCopy {
  metaTitle: string;
  introTitle: string;
  introLine: string;
  /** (new) the top bar's link back to the landing. */
  backHome: string;
  stepLabel: string;
  stepLabelGoal: string;
  back: string;
  next: string;
  showRoute: string;
  noGoal: string;
  tooMany: string;
  noAnswer: string;
  resultEyebrow: string;
  routeTag: string;
  saidAnswer: string;
  saidGoal: string;
  startBadge: string;
  /** (new) */
  comingSoon: string;
  startButton: string;
  nextStep: string;
  songsNote: string;
  songsLine: string;
  alsoFits: string;
  /** (new) */
  nothingPlayable: string;
  startOver: string;
  allCourses: string;
  q1: { title: string; hint: string; options: Readonly<Record<GoalKey, string>> };
  q2: { title: string; options: readonly string[] };
  branches: Readonly<Record<BranchKey, BranchCopy>>;
  packageNames: Readonly<Record<PackageKey, string>>;
}

export function fill(template: string, vars: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** A goal or answer as it is quoted inside a sentence. */
export function quoted(lang: SurfaceLang, text: string): string {
  return lang === "ru" ? lowerFirst(text) : text;
}

const ru: StartCopy = {
  metaTitle: "Найдём, с чего начать",
  introTitle: "Найдём, с чего начать именно вам",
  introLine: "2–4 вопроса · 30 секунд",
  backHome: "На главную",
  stepLabel: "Вопрос {n}",
  stepLabelGoal: "Вопрос {n} · {goal}",
  back: "Назад",
  next: "Дальше",
  showRoute: "Показать маршрут",
  noGoal: "Выберите хотя бы один вариант",
  tooMany: "Можно выбрать не больше двух",
  noAnswer: "Выберите вариант",
  resultEyebrow: "Ваш результат",
  routeTag: "Маршрут · {level}",
  saidAnswer: "Вы сказали: «{answer}». Этот маршрут как раз про это.",
  saidGoal: "Маршрут под вашу цель: «{goal}».",
  startBadge: "Начните отсюда, урок 1 бесплатно",
  comingSoon: "Скоро",
  startButton: "Начать бесплатно",
  nextStep: "Следующий шаг: «{route}»",
  songsNote: "Курсы по песням откроются на уровне B1",
  songsLine: "Выберите любимую песню, первый урок бесплатно.",
  alsoFits: "Ещё подойдёт маршрут «{route}»: {courses}",
  nothingPlayable: "Этот маршрут ещё наполняется. А пока начните с бесплатного урока курса «{title}».",
  startOver: "Пройти заново",
  allCourses: "Посмотреть все курсы",
  q1: {
    title: "Для чего вам сейчас больше всего нужен английский?",
    hint: "можно выбрать до двух",
    options: {
      talk: "Свободнее разговаривать с людьми",
      travel: "Путешествовать без стресса",
      work: "Для работы",
      grammar: "Разобраться с грамматикой и говорить без ошибок",
      natural: "Я уже говорю, но хочу звучать живее и естественнее",
      fun: "Учить английский с удовольствием и пополнять словарь",
    },
  },
  q2: {
    title: "Что про вас ближе всего?",
    options: [
      "Понимаю простые фразы, но заговорить очень трудно",
      "Могу рассказать о себе и о своём дне, но просто и с паузами",
      "Поддерживаю разговор на знакомые темы, но речь простая и бывают ошибки",
      "Свободно говорю на бытовые темы и о работе, хочу звучать увереннее",
    ],
  },
  branches: {
    "3A": {
      title: "Что чаще всего происходит в разговоре?",
      options: [
        "Теряюсь и не знаю, как отреагировать",
        "Отвечаю коротко, и разговор затухает",
        "Забываю нужное слово и замолкаю",
        "Не знаю, о чём говорить с малознакомыми людьми",
      ],
    },
    "3B": {
      title: "Что мешает звучать так, как хочется?",
      options: [
        "Говорю одними и теми же простыми словами",
        "Сомневаюсь, какое слово выбрать, и боюсь сказать не то",
        "Тяжело связывать мысли, предложения не складываются",
      ],
    },
    "3C": {
      title: "Что в поездке пугает больше всего?",
      options: [
        "Аэропорт: задержки, багаж, пересадки",
        "Отель: заселение и проблемы с номером",
        "Кафе и рестораны",
        "Не понимаю, что мне говорят",
      ],
    },
    "3D": {
      title: "Что на работе даётся труднее всего?",
      options: ["Созвоны и встречи", "Высказать мнение и не согласиться", "Рассказать, чем я занимаюсь", "Small talk с коллегами"],
    },
    "3E": {
      title: "О чём вам труднее всего рассказать?",
      options: [
        "Что я обычно делаю и что происходит сейчас",
        "Что было вчера",
        "Что я делал в какой-то момент",
        "О планах",
      ],
    },
    "3F": {
      title: "О чём вам труднее всего рассказать?",
      options: [
        "О своём опыте: «я никогда не…», «я уже…»",
        "Как давно я что-то делаю",
        "Что было бы, если…",
        "Что сказал кто-то другой",
      ],
    },
  },
  packageNames: {
    p1: "Начать говорить",
    p2: "Времена в деле",
    p3: "Поездка без стресса",
    p4: "Звучать живее",
    p5: "Грамматика B1 в речи",
    p6: "Английский для работы",
    songs: "Курсы по песням",
  },
};

const en: StartCopy = {
  metaTitle: "Let's find where to start",
  introTitle: "Let's find where you should start",
  introLine: "2–4 questions · 30 seconds",
  backHome: "Home",
  stepLabel: "Question {n}",
  stepLabelGoal: "Question {n} · {goal}",
  back: "Back",
  next: "Next",
  showRoute: "Show my route",
  noGoal: "Pick at least one",
  tooMany: "You can pick up to two",
  noAnswer: "Pick an answer",
  resultEyebrow: "Your result",
  routeTag: "Route · {level}",
  saidAnswer: 'You said: "{answer}". This route is about exactly that.',
  saidGoal: 'A route for your goal: "{goal}".',
  startBadge: "Start here: lesson 1 is free",
  comingSoon: "Coming soon",
  startButton: "Start for free",
  nextStep: 'Next step: "{route}"',
  songsNote: "Song courses open up at B1",
  songsLine: "Pick a song you love; the first lesson is free.",
  alsoFits: 'The "{route}" route fits too: {courses}',
  nothingPlayable: 'This route is still being filled. Meanwhile, start with the free lesson of "{title}".',
  startOver: "Start over",
  allCourses: "See all courses",
  q1: {
    title: "What do you need English for most right now?",
    hint: "pick up to two",
    options: {
      talk: "To talk with people more freely",
      travel: "To travel without stress",
      work: "For work",
      grammar: "To get grammar straight and speak without mistakes",
      natural: "I already speak, but I want to sound livelier and more natural",
      fun: "To enjoy learning English and grow my vocabulary",
    },
  },
  q2: {
    title: "Which sounds most like you?",
    options: [
      "I understand simple phrases, but speaking is really hard",
      "I can talk about myself and my day, but simply and with pauses",
      "I can keep up a conversation on familiar topics, but my English is simple and I make mistakes",
      "I speak freely about everyday things and work, and I want to sound more confident",
    ],
  },
  branches: {
    "3A": {
      title: "What happens most often when you talk to someone?",
      options: [
        "I get lost and don't know how to react",
        "I give short answers and the conversation dies out",
        "I forget the word I need and go quiet",
        "I don't know what to talk about with people I barely know",
      ],
    },
    "3B": {
      title: "What stops you from sounding the way you want?",
      options: [
        "I keep using the same simple words",
        "I'm not sure which word to pick, and I'm afraid of saying the wrong thing",
        "It's hard to link my thoughts; my sentences don't come together",
      ],
    },
    "3C": {
      title: "What scares you most about a trip?",
      options: [
        "The airport: delays, luggage, connections",
        "The hotel: checking in and problems with the room",
        "Cafés and restaurants",
        "I don't understand what people say to me",
      ],
    },
    "3D": {
      title: "What's hardest for you at work?",
      options: ["Calls and meetings", "Giving my opinion and disagreeing", "Explaining what I do", "Small talk with colleagues"],
    },
    "3E": {
      title: "What's hardest for you to talk about?",
      options: [
        "What I usually do and what's happening now",
        "What happened yesterday",
        "What I was doing at a particular moment",
        "My plans",
      ],
    },
    "3F": {
      title: "What's hardest for you to talk about?",
      options: [
        'My experiences: "I\'ve never…", "I\'ve already…"',
        "How long I've been doing something",
        "What would happen if…",
        "What someone else said",
      ],
    },
  },
  packageNames: {
    p1: "Start speaking",
    p2: "Tenses in action",
    p3: "Stress-free travel",
    p4: "Sound livelier",
    p5: "B1 grammar in speech",
    p6: "English for work",
    songs: "Learning with songs",
  },
};

export const startCopy: Readonly<Record<SurfaceLang, StartCopy>> = { ru, en };
