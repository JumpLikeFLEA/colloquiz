import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { parseSurfaceLang, SURFACE_LANG_COOKIE } from "@/lib/alliengll/surfaceLang";
import { getSignedInAccount } from "@/lib/signedInAccount";
import { createClient } from "@/lib/supabase/server";
import { paymentsOn } from "@/lib/payments/checkoutServer";
import { withGoals, parseAnswers, GOALS_PARAM, LEVEL_PARAM } from "@/lib/onboarding/url";
import { PREV_GOALS_PARAM, SUBMIT_PARAM, VIEW_PARAM, startHref, viewedStep } from "@/lib/onboarding/nav";
import { MAX_GOALS, GOALS, inListOrder, isGoalKey, type GoalKey } from "@/lib/onboarding/routes";
import { resolveQuiz } from "@/lib/onboarding/resolve";
import { showResult } from "@/lib/onboarding/playable";
import { readQuizLiveState } from "@/lib/onboarding/liveRead";
// Direct path, not the lesson-player barrel (docs/decisions/0059).
import { LESSON_HEADER_COLUMN_CLASS } from "@/app/components/lesson-player/columnLayout";
import { AccountPill } from "../AccountPill";
import { BandTopBar } from "../BandTopBar";
import { LanguageToggle } from "../LanguageToggle";
import { LANGUAGE_LABEL } from "../languageLabel";
import { BranchStep, GoalsStep, LevelStep, type Q1Carry } from "./StartSteps";
import { StartResult } from "./StartResult";
import { startCopy } from "./startCopy";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  // The quiz is a tool, not a page to land on from search: every state is noindex.
  return { title: startCopy[lang].metaTitle, robots: { index: false } };
}

function toParams(raw: SearchParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) params.append(key, v);
  }
  return params;
}

/**
 * ONB-002 (docs/decisions/0257; spec docs/onboarding-quiz.md) — the onboarding
 * quiz behind the landing's "Start for free". One URL, `/start`, whose search
 * params are the whole state (lib/onboarding/url.ts); nothing is stored and
 * nothing is written. Server Components only, so there is no client JS: Q1 is
 * a GET form, Q2 and every Q3 are links that carry the next URL.
 *
 *   incomplete answers → the step to resume from (or the one `q` asks for)
 *   complete answers   → the result, read against the live catalogue
 *
 * A Q1 submission (`s=1`) is validated here: zero or three picks re-render Q1
 * with the picks kept and the error; a good one redirects to the canonical URL
 * with the Q3 answers that still apply (`withGoals`). The language is the saved
 * landing choice, switched from the top bar's EN/RU toggle (docs/decisions/0363). Its Server
 * Action re-renders this page in place: the URL keeps every answer, and Q1's checkboxes are
 * uncontrolled with unchanged keys, so a tick not yet submitted survives the switch.
 *
 * Proxy: `proxy.ts` gates only /app, /studio and /my (`isProtectedRoute`); /start
 * is none of them, so it passes through signed in or out.
 */
export default async function StartPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = toParams(await searchParams);
  const lang = parseSurfaceLang((await cookies()).get(SURFACE_LANG_COOKIE)?.value);
  const copy = startCopy[lang];

  // Q1 form submission: validate, then redirect to the canonical URL.
  const submitted = params.has(SUBMIT_PARAM);
  const rawGoals = [...new Set(params.getAll(GOALS_PARAM))].filter(isGoalKey);
  let goalsError: "none" | "tooMany" | null = null;
  if (submitted) {
    if (rawGoals.length === 0) goalsError = "none";
    else if (rawGoals.length > MAX_GOALS) goalsError = "tooMany";
    else {
      const before = new URLSearchParams();
      for (const g of params.getAll(PREV_GOALS_PARAM)) before.append(GOALS_PARAM, g);
      for (const key of [LEVEL_PARAM, ...GOALS]) for (const v of params.getAll(key)) before.append(key, v);
      redirect(startHref(withGoals(parseAnswers(before).answers, rawGoals)));
    }
  }

  const { answers } = parseAnswers(params);
  // A failed Q1 submission must show Q1 whatever else is in the URL.
  const position = goalsError ? { step: { kind: "goals" as const }, number: 1, total: 3 } : viewedStep(answers, params.get(VIEW_PARAM));
  const signedIn = await getSignedInAccount();

  let body;
  if (position.step.kind === "done") {
    const result = resolveQuiz(answers);
    // `done` means complete answers, so this is never null; the guard keeps the type honest.
    if (!result) redirect(startHref({}));
    // PAY-012 (docs/decisions/0358): the course rows' prices are read only while payments are on;
    // being signed in picks the buy links' href, as on the course hero.
    const { live, catalogue } = await readQuizLiveState(await createClient(), result, { payments: paymentsOn() });
    body = <StartResult shown={showResult(result, live, catalogue, signedIn !== null)} copy={copy} lang={lang} />;
  } else if (position.step.kind === "goals") {
    // After an error the picks are what was just submitted; otherwise the saved goals.
    const picks: GoalKey[] = inListOrder(submitted ? rawGoals : (answers.goals ?? []));
    const ogs = params.has(PREV_GOALS_PARAM) ? params.getAll(PREV_GOALS_PARAM) : answers.goals ?? [];
    const carry: Q1Carry = {
      previousGoals: ogs.filter(isGoalKey),
      passthrough: [LEVEL_PARAM, ...GOALS].flatMap((key) => params.getAll(key).map((v) => [key, v] as const)),
    };
    body = <GoalsStep copy={copy} position={position} picks={picks} error={goalsError} carry={carry} />;
  } else if (position.step.kind === "level") {
    // A level param that did not parse: the step is asked again with the error line.
    body = <LevelStep copy={copy} position={position} answers={answers} error={answers.level === undefined && params.has(LEVEL_PARAM)} />;
  } else {
    const { goal, branch } = position.step;
    body = (
      <BranchStep
        copy={copy}
        lang={lang}
        position={position}
        answers={answers}
        goal={goal}
        branch={branch}
        error={answers.branch?.[goal] === undefined && params.has(goal)}
      />
    );
  }

  return (
    <main className="grid-paper flex-1">
      <section>
        <div className={`${LESSON_HEADER_COLUMN_CLASS} relative flex flex-col gap-8 pb-10 pt-5 lg:pt-6`}>
          <BandTopBar
            back={{ href: "/", label: copy.backHome }}
            toggle={<LanguageToggle lang={lang} label={LANGUAGE_LABEL[lang]} tall />}
            backIconOnPhone
            account={signedIn ? <AccountPill account={signedIn} lang={lang} /> : undefined}
          />
          <div className={`w-full ${position.step.kind === "done" ? "max-w-4xl" : "max-w-2xl"}`}>{body}</div>
        </div>
      </section>
    </main>
  );
}
