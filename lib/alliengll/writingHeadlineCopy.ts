import type { HeadlineKind, WritingHeadline } from "../writing/analysis/headline";
import type { SurfaceLang } from "./surfaceLang";
import type { HeadlineParts } from "../writing/analysis/view";

/**
 * The fixed headlines a finished AI check on writing opens with (WRITE-012, check-v3; owner's
 * English wording, 2026-12-22, docs/decisions/0313), three variants per kind; which kind and which
 * variant is lib/writing/analysis/headline.ts.
 *
 * SERVER ONLY by use: the lesson page, the status route and the Studio page put the chosen line in
 * the view (lib/writing/analysis/headlineText.ts), and the card renders that string. Never import
 * this from a client component: the writing card ships in every lesson page's first load, and the
 * lesson routes had no budget left for thirty lines (`npm run budget:local` before the change:
 * applied-practice 304,129 B of 304,128).
 *
 * The Russian (a result checked at A2, as the rest of its box, 0313 Decision 17) is a draft for the
 * partner's review. No gendered form about the learner. At A2 the check leaves small errors out on
 * purpose (articles, prepositions), so the "no errors" lines never say there are no mistakes.
 */
type Lines = Record<HeadlineKind, readonly [string, string, string]>;

const EN: Lines = {
  noErrors: [
    "Excellent work! Everything's covered, and there's nothing to fix.",
    "Spot on! Clear, complete and correct.",
    "Brilliant! That's exactly what the task asked for, without a single mistake.",
  ],
  oneError: [
    "Great job! There's just one small thing to fix.",
    "So close to perfect! Just one detail to correct.",
    "Really well done! Fix one little thing and it's flawless.",
  ],
  hasErrors: [
    "Well done, you've covered everything! Now let's polish the language.",
    "Good job! Your ideas are all there. Here's what to fix.",
    "Nice work on the task! Let's look at a few details.",
  ],
  partly: [
    "Good work so far! Here's what's still missing.",
    "You're on the right track! There's a bit more to add.",
    "Nice, this part works well! Now let's add the rest.",
  ],
  offTask: [
    "Thanks for your answer! Let's go back to the task, though. Here's what it asks for.",
    "Thank you for sharing this! It's a little off topic, so let's take another look at the task.",
    "Thanks for writing! This went in a different direction, so let's try the task once more.",
  ],
};

const RU: Lines = {
  noErrors: [
    "Отличная работа! Всё, что нужно, в тексте есть.",
    "В точку! Всё понятно, и всё задание раскрыто.",
    "Блестяще! Именно это и нужно было в задании.",
  ],
  oneError: [
    "Отлично! Осталось исправить одну мелочь.",
    "Почти идеально! Осталось поправить одну деталь.",
    "Очень хорошо! Исправь одну мелочь, и будет идеально.",
  ],
  hasErrors: [
    "Здорово, в тексте есть всё, что нужно! Теперь поработаем над языком.",
    "Хорошая работа! Все мысли на месте. Вот что исправить.",
    "Задание получилось! Давай посмотрим на детали.",
  ],
  partly: [
    "Хорошо получается! Вот чего ещё не хватает.",
    "Ты на верном пути! Осталось кое-что добавить.",
    "Эта часть получилась! Теперь добавим остальное.",
  ],
  offTask: [
    "Спасибо за ответ! Но давай вернёмся к заданию. Вот что в нём нужно.",
    "Спасибо, что делишься! Это немного не по теме, поэтому давай ещё раз посмотрим на задание.",
    "Спасибо за текст! Он ушёл в другую сторону, поэтому давай попробуем задание ещё раз.",
  ],
};

/** Russian for a result checked at A2, or for a page in Russian (docs/decisions/0364); English
 * otherwise (as checkResultCopy). */
export function headlineLines(level: string | null, lang?: SurfaceLang): Lines {
  return level === "A2" || lang === "ru" ? RU : EN;
}

export function headlineLine(level: string | null, h: WritingHeadline, lang?: SurfaceLang): string {
  return headlineLines(level, lang)[h.kind][h.variant];
}

/**
 * A line in two parts, as the card draws it (owner, 2026-12-22): the first sentence, then the rest.
 * Split here, on the server, never in the browser. `lead + " " + rest` is the line (tested for
 * every line); a line of one sentence would have an empty `rest`.
 */
export function splitHeadline(line: string): HeadlineParts {
  const m = /^(.+?[.!?])\s+(\S[\s\S]*)$/.exec(line);
  return m ? { lead: m[1], rest: m[2] } : { lead: line, rest: "" };
}

export function headlineParts(level: string | null, h: WritingHeadline, lang?: SurfaceLang): HeadlineParts {
  return splitHeadline(headlineLine(level, h, lang));
}
