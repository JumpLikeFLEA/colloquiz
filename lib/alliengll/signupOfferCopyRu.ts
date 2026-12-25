import type { LessonCopy } from "@/app/components/lesson-player/lessonCopy";

/**
 * The Russian twin of signupOfferCopy.ts (docs/decisions/0364). Formal «вы»; the consent line is
 * gender-neutral and carries the English line's meaning, pending the owner's review (run 3 should
 * reuse it). SERVER ONLY by use: sent to a visitor (lessonCopyPayload.ts).
 */
export const signupOfferCopyRu: LessonCopy["signupOffer"] = {
  title: "Сохраните свой прогресс",
  body: "Зарегистрируйтесь, чтобы результаты не потерялись.",
  cta: "Зарегистрироваться",
  signIn: "Уже есть аккаунт? Войти",
  dismiss: "Не сейчас",
  emailLabel: "Email",
  passwordLabel: "Пароль",
  submit: "Создать аккаунт",
  submitting: "Создаём аккаунт…",
  orDivider: "или",
  oauthGoogle: "Google",
  oauthTelegram: "Продолжить через Telegram",
  inAppBrowserNotice:
    "Вход через Telegram и Google недоступен во встроенном браузере Instagram и Telegram. Зарегистрируйтесь по email или откройте эту страницу в обычном браузере.",
  consent: "Мне есть 13 лет, и я принимаю {terms} и {privacy}",
  termsLink: "Условия использования",
  privacyLink: "Политику конфиденциальности",
  consentRequired: "Подтвердите, что вам есть 13 лет и вы принимаете условия.",
  checkEmailTitle: "Проверьте почту",
  checkEmailBody: "Мы отправили ссылку для подтверждения. Откройте её, чтобы завершить регистрацию.",
  genericError: "Что-то пошло не так. Попробуйте ещё раз.",
};
