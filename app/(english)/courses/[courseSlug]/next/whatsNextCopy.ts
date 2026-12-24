import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { PracticeLevel, SoldPackage } from "@/lib/whatsNext/data";
import { PACKAGES } from "@/lib/onboarding/routes";

/**
 * The "What's next?" page's strings (docs/decisions/0354 Decision 3), transcribed from the
 * owner's spec `Floyd_тексты_финального_экрана_курсов.md` (2026-12-23). Server-only: imported by
 * the page, never by a client component (0079 "Budget").
 *
 * The spec's rows say: finished course -> headline, and text + button written for the course it
 * leads to. So the headline is keyed by the course finished, the pitch by the TARGET course
 * (0354 Decision 4): in each package every course is a target exactly once, so a learner who
 * skipped a course still reads the pitch for the course they are sent to.
 */

type Pitch = { readonly text: string; readonly button: string };
type Block = Pitch & { readonly headline: string };

export type WhatsNextCopy = {
  readonly metaTitle: string;
  readonly finished: (title: string) => string;
  readonly listen: string;
  readonly before: string;
  readonly after: string;
  readonly nextCourse: string;
  readonly firstLessonFree: string;
  readonly alreadyInPackage: string;
  readonly packageLabel: (name: string) => string;
  readonly save: (amount: string) => string;
  readonly instead: string;
  readonly getPackage: string;
  readonly helpMeChoose: string;
  readonly packageFinished: string;
  readonly nextLevel: string;
  readonly nextPackage: string;
  readonly catalogue: string;
  readonly songCourses: string;
  readonly tryLevel: string;
  readonly backToCourse: string;
  readonly packageNames: Readonly<Record<SoldPackage, string>>;
  readonly headlines: Readonly<Record<string, string>>;
  readonly pitches: Readonly<Record<string, Pitch>>;
  readonly otherDirection: Readonly<Record<SoldPackage, string>>;
  /** Outside the packages: the pitch is the finished course's own (its target may be the catalogue). */
  readonly outside: Readonly<Record<string, Block>>;
  readonly songCourse: Block;
  readonly outsidePackageLink: string;
  readonly packageDone: Readonly<Record<SoldPackage, Block>>;
  /** "What would you like to practise?" cards: the text a fallback target shows (Decision 5). */
  readonly practiceCards: Readonly<Record<SoldPackage, Pitch>>;
  /** The package screen's link to the picker (PROG-029). */
  readonly practiceLink: (level: PracticeLevel) => string;
  /** `/practice/[level]`: the heading, and the heading when one package is left. */
  readonly practiceHeading: string;
  readonly practiceHeadingOne: (level: PracticeLevel) => string;
  /** The price line's label when none of the package is owned; a top-up uses moreCoursesLabel. */
  readonly fullPackage: string;
};

const SONG_SLUGS = PACKAGES.songs.courses.map((c) => c.slug);

const ru: WhatsNextCopy = {
  metaTitle: "Что дальше?",
  finished: (title) => `Курс пройден: ${title}`,
  listen: "Послушайте разницу",
  before: "До",
  after: "После",
  nextCourse: "Следующий курс",
  firstLessonFree: "Первый урок бесплатный",
  alreadyInPackage: "Уже в вашем пакете",
  packageLabel: (name) => `Пакет «${name}»`,
  save: (amount) => `Выгода ${amount}`,
  instead: "вместо",
  getPackage: "Взять весь пакет",
  helpMeChoose: "Помогите мне выбрать",
  packageFinished: "Пакет пройден",
  nextLevel: "Следующий уровень",
  nextPackage: "Следующий пакет",
  catalogue: "Каталог",
  songCourses: "Курсы по песням",
  tryLevel: "Первый урок бесплатный. Попробуйте, подходит ли вам этот уровень",
  backToCourse: "К курсу",
  packageNames: {
    p1: "Начать говорить",
    p2: "Времена в деле",
    p3: "Поездка без стресса",
    p4: "Звучать живее",
    p5: "Грамматика B1 в речи",
    p6: "Английский для работы",
  },
  headlines: {
    "no-way": "Ура! Теперь вы знаете, что сказать, когда вам рассказывают новости",
    "fine-thanks-and-you": "Ура! Теперь вы можете рассказать, как у вас дела",
    "whats-the-word": "Готово! Теперь вы не растеряетесь, если забудете слово",
    "talking-about-nothing": "Получилось! Теперь вы можете первыми начать разговор",
    "groundhog-day": "Ура! Теперь вы можете рассказать о своём обычном дне",
    "groundhog-day-2": "Получилось! Теперь вы можете рассказать, что делаете прямо сейчас",
    "what-happened-last-night": "Готово! Теперь вы можете рассказать, что было вчера",
    "where-were-you-at-9-p-m": "Получилось! Теперь вы рассказываете истории с деталями",
    "new-year-new-me": "Ура! Теперь вы можете рассказать о своих планах",
    "your-suitcase-flew-without-you": "Ура! Теперь вы знаете, что сказать в аэропорту, если что-то пошло не так",
    "one-star": "Готово! Теперь вы знаете, что сказать на ресепшене",
    "the-key-is-under-the-mat": "Получилось! Теперь вы можете договориться с хозяином квартиры",
    "sauce-on-the-side": "Ура! Теперь вы можете заказать именно то, что хотите",
    "just-smile-and-wave": "Готово! Теперь вы можете переспросить, если не поняли",
    "tricky-pairs": "Ура! Теперь вы уверенно выбираете между say и tell",
    "drama-queen": "Готово! Теперь у вас есть слова поярче, чем very good",
    "conspiracy-theory": "Получилось! Теперь вы можете объяснить свою мысль от начала до конца",
    "never-have-i-ever": "Ура! Теперь вы можете рассказать, что уже пробовали, а что ещё нет",
    "how-long-have-you-been-seventeen": "Готово! Теперь вы можете сказать, как давно что-то длится",
    "zombie-apocalypse-plan": "Получилось! Теперь условные предложения есть и в вашей речи",
    "how-to-gossip-in-english": "Ура! Теперь вы можете пересказать, кто что сказал",
    "houston-we-have-a-problem": "Ура! Теперь вы знаете, что сказать на созвоне",
    "pineapple-on-pizza": "Готово! Теперь вы можете возразить и никого не обидеть",
    "explain-your-job-to-grandma": "Получилось! Теперь вашу работу поймёт даже бабушка",
    "dont-be-like-a-gta-6-npc": "Ура! Теперь вы можете поболтать с коллегами",
  },
  pitches: {
    "fine-thanks-and-you": {
      text: "А бывает, что на How are you? вы отвечаете fine, и разговор на этом заканчивается? Научитесь рассказывать, как у вас дела, задавать встречные вопросы и поддерживать беседу.",
      button: "Хочу поддерживать разговор",
    },
    "whats-the-word": {
      text: "А бывает, что нужное слово вылетело из головы? Научитесь объяснять его другими словами и продолжать разговор.",
      button: "Хочу говорить свободнее",
    },
    "talking-about-nothing": {
      text: "А бывает, что вы подключились к звонку раньше остальных, там ещё один человек, и надо о чём-то поговорить? Научитесь начинать small talk, находить общие темы и поддерживать лёгкую беседу.",
      button: "Хочу научиться small talk",
    },
    "no-way": {
      text: "А бывает, что вам рассказывают новость, а в ответ получается только really или wow? Научитесь удивляться, радоваться, сочувствовать и расспрашивать о подробностях.",
      button: "Хочу реагировать живее",
    },
    "groundhog-day-2": {
      text: "А бывает, что вы сомневаетесь: I work или I’m working? В курсе вы разберёте Present Continuous и сравните его с Present Simple. А ещё узнаете, как прошло свидание Дэнни: у него наконец наступил вторник.",
      button: "Хочу узнать, что было дальше",
    },
    "what-happened-last-night": {
      text: "А бывает, что вас спрашивают о выходных, и вы на ходу вспоминаете формы глаголов? В курсе вы разберёте Past Simple с правильными и неправильными глаголами и научитесь рассказывать, что было вчера или в отпуске.",
      button: "Хочу рассказывать истории",
    },
    "where-were-you-at-9-p-m": {
      text: "А бывает, что вместо истории получается список: went, saw, bought? В курсе вы разберёте Past Continuous, сравните его с Past Simple и научитесь описывать, что происходило вокруг в тот момент.",
      button: "Хочу рассказывать интереснее",
    },
    "new-year-new-me": {
      text: "А бывает, что вас спрашивают о планах, и вы сомневаетесь: will или going to? В курсе вы разберёте обе формы и научитесь рассказывать о планах, давать обещания и делать прогнозы.",
      button: "Хочу рассказывать о планах",
    },
    "groundhog-day": {
      text: "А бывает, что в вопросах вы путаете are и do? В курсе вы разберёте глагол to be и Present Simple и научитесь рассказывать о своём обычном дне и расспрашивать других.",
      button: "Хочу разобраться с are и do",
    },
    "one-star": {
      text: "А бывает, что в номере не работает душ, а объясняться на ресепшене не хочется? Научитесь проходить check-in, задавать вопросы об отеле и решать проблемы с номером.",
      button: "Хочу нормальный номер",
    },
    "the-key-is-under-the-mat": {
      text: "А если вы сняли квартиру, а ключа на месте нет? Научитесь договариваться с хозяином о заселении, задавать вопросы о квартире и объяснять, что сломалось.",
      button: "Хочу узнать, что было дальше",
    },
    "sauce-on-the-side": {
      text: "А бывает, что в ресторане вы берёте что попроще, чтобы ничего не уточнять? Научитесь спрашивать о составе блюд, говорить об аллергии, просить приготовить по-другому и решать вопросы со счётом.",
      button: "Хочу заказывать то, что нравится",
    },
    "just-smile-and-wave": {
      text: "А бывает, что вам отвечают быстро и с акцентом, и вы улавливаете только половину? Научитесь переспрашивать, уточнять детали и лучше понимать шотландский, ирландский и другие акценты.",
      button: "Хочу понимать, что мне говорят",
    },
    "your-suitcase-flew-without-you": {
      text: "А если рейс задержали, а чемодан не прилетел? Научитесь узнавать о задержках и пересадках, сообщать о потерянном багаже и выяснять, что делать дальше.",
      button: "Хочу спокойно летать",
    },
    "drama-queen": {
      text: "А бывает, что весь рассказ держится на good и very good? В курсе вы освоите сильные прилагательные вроде hilarious и furious, разговорные преувеличения и фразы, с которыми историю интересно слушать.",
      button: "Хочу говорить ярче",
    },
    "conspiracy-theory": {
      text: "А бывает, что мысль сложная, а по-английски она рассыпается на отдельные предложения? В курсе вы освоите слова-связки и научитесь объяснять причины, выстраивать аргументы и подводить к выводу.",
      button: "Хочу говорить связно",
    },
    "tricky-pairs": {
      text: "А бывает, что вы знаете оба слова и всё равно сомневаетесь: make или do, say или tell? В курсе вы разберёте такие пары, поймёте разницу и отработаете её в речи.",
      button: "Хочу перестать путать слова",
    },
    "how-long-have-you-been-seventeen": {
      text: "А бывает, что вы хотите сказать «я учу английский уже три года» и сомневаетесь, какое время взять? В курсе вы разберёте Present Perfect Continuous, его отличие от Present Perfect, а также for и since.",
      button: "Хочу разобраться с for и since",
    },
    "zombie-apocalypse-plan": {
      text: "А бывает, что правило про if вы помните, а в разговоре всё равно путаете will и would? В курсе вы разберёте условные предложения: Zero, First и Second Conditional. А отработаете их на плане спасения от зомби.",
      button: "Хочу план спасения",
    },
    "how-to-gossip-in-english": {
      text: "А бывает, что вы пересказываете разговор, и времена с порядком слов сбиваются? В курсе вы разберёте косвенную речь (Reported Speech) и научитесь передавать чужие слова, вопросы, просьбы и обещания.",
      button: "Хочу посплетничать",
    },
    "never-have-i-ever": {
      text: "А бывает, что между I went и I’ve been вы выбираете почти наугад? В курсе вы разберёте Present Perfect, сравните его с Past Simple и научитесь рассказывать о своём опыте.",
      button: "Хочу разобраться с Present Perfect",
    },
    "pineapple-on-pizza": {
      text: "А бывает, что вы не согласны с коллегой, но молчите, чтобы не прозвучать резко? Научитесь высказывать своё мнение, дипломатично возражать и приводить аргументы.",
      button: "Хочу возражать дипломатично",
    },
    "explain-your-job-to-grandma": {
      text: "А бывает, что вы называете свою должность, а собеседник вежливо кивает и меняет тему? Научитесь рассказывать, чем вы занимаетесь, объяснять рабочие задачи простыми словами и обходиться без жаргона.",
      button: "Хочу понятно рассказать о работе",
    },
    "dont-be-like-a-gta-6-npc": {
      text: "А бывает, что созвон начинается с шуток и болтовни, а у вас наготове только I’m good, thanks? Научитесь вести small talk с коллегами, подхватывать тему и задавать встречные вопросы.",
      button: "Хочу болтать с коллегами",
    },
    "houston-we-have-a-problem": {
      text: "А бывает, что созвон закончился, а своё мнение вы так и не высказали? Научитесь вступать в обсуждение, сообщать о проблемах и объяснять, что пошло не так.",
      button: "Хочу увереннее говорить на созвонах",
    },
  },
  otherDirection: {
    p1: "Хочу рассказывать истории",
    p2: "Хочу свободнее болтать",
    p3: "Хочу говорить не только в поездках",
    p4: "Хочу подтянуть грамматику",
    p5: "Хочу звучать естественнее",
    p6: "Хочу говорить живее и вне работы",
  },
  outside: {
    "shine-on": {
      headline: "Ура! Теперь вы можете поговорить о Pink Floyd по-английски",
      text: "А есть песня, которую вы давно любите, но в текст никогда не вслушивались? Загляните в каталог и выберите следующую: разберёте её лексику и смысл.",
      button: "Хочу выбрать песню",
    },
    "being-human-is-hard": {
      headline: "Готово! Теперь вы можете поговорить о Last Christmas по-английски",
      text: "А как вы думаете, мужчина и женщина могут просто дружить? На материале When Harry Met Sally научитесь говорить об отношениях, высказывать мнение и спорить.",
      button: "Хочу поспорить",
    },
    "can-men-and-women-be-friends": {
      headline: "Получилось! Теперь вы можете поспорить о дружбе по-английски",
      text: "А бывает, что фильм вас зацепил, а по-английски получается только I liked it? На примере Last Christmas научитесь обсуждать сюжет, героев и свои впечатления.",
      button: "Хочу обсуждать фильмы",
    },
  },
  songCourse: {
    headline: "Ура! Теперь вы понимаете, о чём эта песня",
    text: "А бывает, что песню вы знаете наизусть, а о смысле только догадываетесь? Выберите следующую: разберёте текст, новую лексику и то, о чём она на самом деле.",
    button: "Хочу ещё песню",
  },
  outsidePackageLink: "Хочу говорить живее",
  packageDone: {
    p1: {
      headline: "Ура! Вы прошли весь пакет «Начать говорить»",
      text: "Вы уже можете поддержать разговор. А бывает, что мысль интересная, а слова всё время одни и те же? На уровне B1 поработаете над точным выбором слов, яркой лексикой и связной речью.",
      button: "Хочу на уровень B1",
    },
    p2: {
      headline: "Ура! Вы прошли весь пакет «Времена в деле»",
      text: "Вы уже можете рассказать о прошлом, настоящем и планах. А бывает, что вы хотите сказать «мы знакомы сто лет», и ни одно из этих времён не подходит? На уровне B1 разберёте Present Perfect, условные предложения и косвенную речь.",
      button: "Хочу на уровень B1",
    },
    p3: {
      headline: "Ура! Вы прошли весь пакет «Поездка без стресса»",
      text: "В аэропорту, отеле и ресторане вы теперь справитесь. А бывает, что в поездке завязался интересный разговор, и хочется рассказать больше, чем получается? На уровне B1 поработаете над яркой лексикой и связной речью.",
      button: "Хочу на уровень B1",
    },
    p4: {
      headline: "Ура! Вы прошли весь пакет «Звучать живее»",
      text: "Вы говорите точнее и ярче. А бывает, что на сложной мысли вас подводит грамматика? Разберёте Present Perfect, условные предложения и косвенную речь и отработаете их в разговоре.",
      button: "Хочу подтянуть грамматику",
    },
    p5: {
      headline: "Ура! Вы прошли весь пакет «Грамматика B1 в речи»",
      text: "Сложная грамматика теперь есть и в вашей речи. А бывает, что всё правильно, но звучит как в учебнике? Поработаете над точным выбором слов, яркой лексикой и связками.",
      button: "Хочу звучать живее",
    },
    p6: {
      headline: "Ура! Вы прошли весь пакет «Английский для работы»",
      text: "Для рабочих разговоров у вас теперь есть хорошая база. А когда вы последний раз учили английский просто для удовольствия? Выберите песню, которую давно любите, и разберите её лексику и смысл.",
      button: "Хочу разобрать песню",
    },
  },
  practiceCards: {
    p1: {
      text: "Разговор часто заканчивается на fine? Научитесь рассказывать о себе, реагировать на новости, вести small talk и выкручиваться, если забыли слово. Четыре курса.",
      button: "Попробовать бесплатно",
    },
    p2: {
      text: "Сомневаетесь, какое время выбрать? Разберёте Present Simple и Continuous, Past Simple и Continuous, going to и will. Пять курсов.",
      button: "Попробовать бесплатно",
    },
    p3: {
      text: "Хотите в поездке решать всё сами? Аэропорт, отель, съёмная квартира, ресторан и умение переспросить, если не расслышали. Пять курсов.",
      button: "Попробовать бесплатно",
    },
    p4: {
      text: "Мысль интересная, а слова всё время одни и те же? Поработаете над точным выбором слов, яркой лексикой и связной речью. Три курса.",
      button: "Попробовать бесплатно",
    },
    p5: {
      text: "Правила помните, а в разговоре всё равно сбиваетесь? Разберёте Present Perfect, условные предложения и косвенную речь. Четыре курса.",
      button: "Попробовать бесплатно",
    },
    p6: {
      text: "На созвонах говорите меньше, чем хотелось бы? Научитесь вступать в обсуждение, дипломатично возражать, рассказывать о своей работе и вести small talk. Четыре курса.",
      button: "Попробовать бесплатно",
    },
  },
  practiceLink: (level) => `Хочу ещё потренироваться на ${level}`,
  practiceHeading: "Что хотите потренировать?",
  practiceHeadingOne: (level) => `Вот что ещё есть на ${level}`,
  fullPackage: "Весь пакет",
};

const en: WhatsNextCopy = {
  metaTitle: "What’s next?",
  finished: (title) => `Course finished: ${title}`,
  listen: "Listen to the difference",
  before: "Before",
  after: "After",
  nextCourse: "Next course",
  firstLessonFree: "The first lesson is free",
  alreadyInPackage: "Already in your package",
  packageLabel: (name) => `${name} package`,
  save: (amount) => `Save ${amount}`,
  instead: "instead of",
  getPackage: "Get the full package",
  helpMeChoose: "Help me choose",
  packageFinished: "Package finished",
  nextLevel: "Next level",
  nextPackage: "Next package",
  catalogue: "Catalogue",
  songCourses: "Song courses",
  tryLevel: "The first lesson is free. See if this level is right for you",
  backToCourse: "Back to course",
  packageNames: {
    p1: "Start Talking",
    p2: "Tenses in Action",
    p3: "Stress-Free Trip",
    p4: "Sound More Natural",
    p5: "B1 Grammar for Speaking",
    p6: "English for Work",
  },
  headlines: {
    "no-way": "Hooray! Now you know what to say when people tell you their news",
    "fine-thanks-and-you": "Hooray! Now you can say how you’re really doing",
    "whats-the-word": "Well done! Now a forgotten word won’t stop you",
    "talking-about-nothing": "You did it! Now you can start a conversation yourself",
    "groundhog-day": "Hooray! Now you can talk about your usual day",
    "groundhog-day-2": "You did it! Now you can say what you’re doing right now",
    "what-happened-last-night": "Well done! Now you can talk about what happened yesterday",
    "where-were-you-at-9-p-m": "You did it! Now your stories have details",
    "new-year-new-me": "Hooray! Now you can talk about your plans",
    "your-suitcase-flew-without-you": "Hooray! Now you know what to say at the airport when something goes wrong",
    "one-star": "Well done! Now you know what to say at reception",
    "the-key-is-under-the-mat": "You did it! Now you can sort things out with the owner of a flat",
    "sauce-on-the-side": "Hooray! Now you can order exactly what you want",
    "just-smile-and-wave": "Well done! Now you can ask again when you don’t understand",
    "tricky-pairs": "Hooray! Now you choose between “say” and “tell” with confidence",
    "drama-queen": "Well done! Now you have better words than “very good”",
    "conspiracy-theory": "You did it! Now you can explain an idea from start to finish",
    "never-have-i-ever": "Hooray! Now you can say what you’ve tried and what you haven’t",
    "how-long-have-you-been-seventeen": "Well done! Now you can say how long something has been going on",
    "zombie-apocalypse-plan": "You did it! Now you use conditionals when you speak",
    "how-to-gossip-in-english": "Hooray! Now you can tell people who said what",
    "houston-we-have-a-problem": "Hooray! Now you know what to say on a call",
    "pineapple-on-pizza": "Well done! Now you can disagree without upsetting anyone",
    "explain-your-job-to-grandma": "You did it! Now even your grandma would understand your job",
    "dont-be-like-a-gta-6-npc": "Hooray! Now you can chat with your colleagues",
  },
  pitches: {
    "fine-thanks-and-you": {
      text: "Do you ever answer “How are you?” with “fine”, and the conversation ends there? Learn to say how you’re really doing, ask questions back and keep the conversation going.",
      button: "I want to keep the conversation going",
    },
    "whats-the-word": {
      text: "Do you ever have the idea but lose the word? Learn to explain it another way, find a replacement and carry on with the conversation.",
      button: "I want to speak more freely",
    },
    "talking-about-nothing": {
      text: "Have you ever joined a call early, with just one other person there, and needed something to talk about? Learn to start small talk, find topics in common and keep a light chat going.",
      button: "I want to learn small talk",
    },
    "no-way": {
      text: "Do you ever hear someone’s news and only manage “really” or “wow”? Learn to show surprise, joy and sympathy in English and ask for the details.",
      button: "I want to react naturally",
    },
    "groundhog-day-2": {
      text: "Do you ever hesitate between “I work” and “I’m working”? In this course, you’ll learn the Present Continuous and compare it with the Present Simple. You’ll also find out how Danny’s date went: it’s finally Tuesday.",
      button: "I want to know what happened next",
    },
    "what-happened-last-night": {
      text: "Does someone ask about your weekend, and you have to search for the right verb forms? In this course, you’ll learn the Past Simple with regular and irregular verbs and talk about yesterday or your last holiday.",
      button: "I want to tell stories",
    },
    "where-were-you-at-9-p-m": {
      text: "Do your stories ever turn into a list: went, saw, bought? In this course, you’ll learn the Past Continuous, compare it with the Past Simple and describe what was going on around you.",
      button: "I want to tell better stories",
    },
    "new-year-new-me": {
      text: "Does someone ask about your plans, and you hesitate between “will” and “going to”? In this course, you’ll learn both forms and use them for plans, promises and predictions.",
      button: "I want to talk about my plans",
    },
    "groundhog-day": {
      text: "Do you ever mix up “are” and “do” in questions? In this course, you’ll learn the verb “to be” and the Present Simple, talk about your usual day and ask other people about theirs.",
      button: "I want to sort out “are” and “do”",
    },
    "one-star": {
      text: "Is the shower in your room ever broken, but you’d rather not explain it at reception? Learn to check in, ask about the hotel and sort out problems with your room.",
      button: "I want a decent room",
    },
    "the-key-is-under-the-mat": {
      text: "What if you’ve rented a flat and the key isn’t where it should be? Learn to arrange check-in with the owner, ask about the flat and explain what’s broken.",
      button: "I want to know what happened next",
    },
    "sauce-on-the-side": {
      text: "Do you ever order something simple just to avoid questions? Learn to ask what’s in a dish, mention allergies, ask for changes and deal with the bill.",
      button: "I want to order what I really like",
    },
    "just-smile-and-wave": {
      text: "Do people ever answer fast and with an accent, and you only catch half of it? Learn to ask again, check the details and get used to Scottish, Irish and other accents.",
      button: "I want to understand what people say",
    },
    "your-suitcase-flew-without-you": {
      text: "What if your flight is delayed and your suitcase doesn’t arrive? Learn to ask about delays and connections, report lost luggage and find out what to do next.",
      button: "I want to fly without stress",
    },
    "drama-queen": {
      text: "Do your stories ever rely on “good” and “very good”? In this course, you’ll learn strong adjectives like “hilarious” and “furious”, everyday exaggerations and phrases that make a story worth listening to.",
      button: "I want to sound more colourful",
    },
    "conspiracy-theory": {
      text: "Do you ever have a complex idea that falls apart into separate sentences in English? In this course, you’ll learn linking words and use them to give reasons, build an argument and reach a conclusion.",
      button: "I want to connect my ideas",
    },
    "tricky-pairs": {
      text: "Do you ever know both words and still hesitate: “make” or “do”, “say” or “tell”? In this course, you’ll look at pairs like these, understand the difference and practise it in speech.",
      button: "I want to stop mixing up words",
    },
    "how-long-have-you-been-seventeen": {
      text: "Do you ever want to say how long you’ve been learning English and hesitate over the tense? In this course, you’ll learn the Present Perfect Continuous, how it differs from the Present Perfect, and when to use “for” and “since”.",
      button: "I want to sort out “for” and “since”",
    },
    "zombie-apocalypse-plan": {
      text: "Do you ever remember the rule for “if” but still mix up “will” and “would” in conversation? In this course, you’ll learn the Zero, First and Second Conditional and practise them on a plan to survive the zombies.",
      button: "I want a survival plan",
    },
    "how-to-gossip-in-english": {
      text: "Do you ever retell a conversation and get stuck on tenses and word order? In this course, you’ll learn reported speech and pass on what people said, asked, requested and promised.",
      button: "I want to gossip",
    },
    "never-have-i-ever": {
      text: "Do you ever choose between “I went” and “I’ve been” almost at random? In this course, you’ll learn the Present Perfect, compare it with the Past Simple and talk about your experience.",
      button: "I want to sort out the Present Perfect",
    },
    "pineapple-on-pizza": {
      text: "Do you ever disagree with a colleague but stay quiet so you don’t sound harsh? Learn to give your opinion, disagree diplomatically and support it with arguments.",
      button: "I want to disagree diplomatically",
    },
    "explain-your-job-to-grandma": {
      text: "Do you ever say your job title, and the other person nods politely and changes the subject? Learn to say what you do, explain your tasks in simple words and avoid jargon.",
      button: "I want to explain my job clearly",
    },
    "dont-be-like-a-gta-6-npc": {
      text: "Do your calls ever start with jokes and chat, and all you have ready is “I’m good, thanks”? Learn to make small talk with colleagues, pick up a topic and ask questions back.",
      button: "I want to chat with my colleagues",
    },
    "houston-we-have-a-problem": {
      text: "Does a call ever end before you’ve said what you think? Learn to join the discussion, report problems and explain what went wrong.",
      button: "I want to speak up on calls",
    },
  },
  otherDirection: {
    p1: "I want to tell stories",
    p2: "I want to chat more easily",
    p3: "I want to speak English outside of trips too",
    p4: "I want to improve my grammar",
    p5: "I want to sound more natural",
    p6: "I want to sound more natural outside work too",
  },
  outside: {
    "shine-on": {
      headline: "Hooray! Now you can talk about Pink Floyd in English",
      text: "Is there a song you’ve loved for years without really listening to the words? Browse the catalogue, choose your next one and explore its vocabulary and meaning.",
      button: "I want to choose a song",
    },
    "being-human-is-hard": {
      headline: "Well done! Now you can talk about Last Christmas in English",
      text: "What do you think: can men and women just be friends? With When Harry Met Sally, you’ll learn to talk about relationships, give your opinion and argue your point.",
      button: "I want to join the debate",
    },
    "can-men-and-women-be-friends": {
      headline: "You did it! Now you can debate friendship in English",
      text: "Does a film ever stay with you, but all you can say in English is “I liked it”? With Last Christmas, you’ll learn to discuss the plot, the characters and your impressions.",
      button: "I want to talk about films",
    },
  },
  songCourse: {
    headline: "Hooray! Now you know what this song is about",
    text: "Do you ever know a song by heart but only guess what it means? Choose the next one and explore its lyrics, vocabulary and real meaning.",
    button: "I want another song",
  },
  outsidePackageLink: "I want to sound more natural",
  packageDone: {
    p1: {
      headline: "Hooray! You’ve finished the whole Start Talking package",
      text: "You can already keep a conversation going. But do you ever have an interesting idea and only the same old words for it? At B1, you’ll work on precise words, vivid vocabulary and connected speech.",
      button: "I want to try B1",
    },
    p2: {
      headline: "Hooray! You’ve finished the whole Tenses in Action package",
      text: "You can already talk about the past, the present and your plans. But do you ever want to say “we’ve known each other for ages”, and none of those tenses fit? At B1, you’ll learn the Present Perfect, conditionals and reported speech.",
      button: "I want to try B1",
    },
    p3: {
      headline: "Hooray! You’ve finished the whole Stress-Free Trip package",
      text: "You can now manage at the airport, in a hotel and in a restaurant. But do you ever get into an interesting conversation on a trip and want to say more than you can? At B1, you’ll work on vivid vocabulary and connected speech.",
      button: "I want to try B1",
    },
    p4: {
      headline: "Hooray! You’ve finished the whole Sound More Natural package",
      text: "You speak more precisely and vividly now. But does grammar ever let you down when the idea is complex? Learn the Present Perfect, conditionals and reported speech and practise them in conversation.",
      button: "I want to improve my grammar",
    },
    p5: {
      headline: "Hooray! You’ve finished the whole B1 Grammar for Speaking package",
      text: "You now use complex grammar when you speak. But does your English ever sound correct, yet a bit like a textbook? You’ll work on precise words, vivid vocabulary and linking words.",
      button: "I want to sound more natural",
    },
    p6: {
      headline: "Hooray! You’ve finished the whole English for Work package",
      text: "You now have a solid base for work conversations. But when did you last learn English just for fun? Choose a song you’ve loved for years and explore its vocabulary and meaning.",
      button: "I want to explore a song",
    },
  },
  practiceCards: {
    p1: {
      text: "Do your conversations often end at “fine”? Learn to talk about yourself, react to news, make small talk and manage when you forget a word. Four courses.",
      button: "Try it for free",
    },
    p2: {
      text: "Not sure which tense to choose? Learn the Present Simple and Continuous, the Past Simple and Continuous, “going to” and “will”. Five courses.",
      button: "Try it for free",
    },
    p3: {
      text: "Want to handle everything yourself on a trip? The airport, a hotel, a rented flat, a restaurant and how to ask again when you didn’t catch something. Five courses.",
      button: "Try it for free",
    },
    p4: {
      text: "Interesting ideas, but always the same words? Work on precise words, vivid vocabulary and connected speech. Three courses.",
      button: "Try it for free",
    },
    p5: {
      text: "You know the rules but still slip up in conversation? Learn the Present Perfect, conditionals and reported speech. Four courses.",
      button: "Try it for free",
    },
    p6: {
      text: "Do you say less on calls than you’d like to? Learn to join the discussion, disagree diplomatically, talk about your job and make small talk. Four courses.",
      button: "Try it for free",
    },
  },
  practiceLink: (level) => `I want more practice at ${level}`,
  practiceHeading: "What would you like to practise?",
  practiceHeadingOne: (level) => `Here’s what else we have at ${level}`,
  fullPackage: "Full package",
};

export const whatsNextCopy: Readonly<Record<SurfaceLang, WhatsNextCopy>> = { ru, en };

/** The finished course's own block outside the packages: a song course, Shine On, or a film. */
export function outsideBlock(copy: WhatsNextCopy, slug: string): Block | null {
  if (SONG_SLUGS.includes(slug)) return copy.songCourse;
  return Object.hasOwn(copy.outside, slug) ? copy.outside[slug] : null;
}
