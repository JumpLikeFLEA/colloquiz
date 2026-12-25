import { signupOfferCopyRu } from "@/lib/alliengll/signupOfferCopyRu";
import type { AuthCopy } from "./authCopy";

/**
 * The Russian twin of authCopy.ts (docs/decisions/0365). Formal «вы» throughout, pending the
 * partner's review. SERVER ONLY by use: imported by `floydAuthProps.tsx`, which the login and
 * reset-password pages call (/signup is the login route, rewritten in next.config.ts); they hand
 * it to the screen as a prop on the Floyd entry only, so it travels in the server
 * render and never in a static chunk. The lines the lesson's sign-up offer already words are
 * taken from it (`signupOfferCopyRu`), so the two cannot drift apart.
 */
export const authCopyRu: AuthCopy = {
  loginHeading: "С возвращением",
  loginSub: "Войдите, чтобы продолжить учёбу",
  registerHeading: "Создать аккаунт",
  registerSub: "Начните учиться уже сегодня",
  forgotHeading: "Сброс пароля",
  forgotSub: "Введите email, и мы пришлём ссылку для сброса пароля",
  oauthTelegram: signupOfferCopyRu.oauthTelegram,
  oauthGoogle: "Google",
  oauthConsent:
    "Регистрируясь через Telegram или Google, вы также подтверждаете, что вам есть 13 лет и вы принимаете {terms} и {privacy}.",
  oauthTermsLink: signupOfferCopyRu.termsLink,
  oauthPrivacyLink: signupOfferCopyRu.privacyLink,
  orDivider: signupOfferCopyRu.orDivider,
  nameLabel: "Имя",
  namePlaceholder: "Анна Смирнова",
  emailLabel: "Email",
  emailPlaceholder: "you@example.com",
  cityLabel: "Город",
  cityPlaceholder: "Берлин",
  passwordLabel: "Пароль",
  confirmPasswordLabel: "Повторите пароль",
  // The offer's line has no full stop; the English line here has one.
  consent: `${signupOfferCopyRu.consent}.`,
  termsLink: signupOfferCopyRu.termsLink,
  privacyLink: signupOfferCopyRu.privacyLink,
  forgotLink: "Забыли пароль?",
  loginSubmit: "Войти",
  loginSubmitting: "Входим…",
  registerSubmit: signupOfferCopyRu.submit,
  registerSubmitting: signupOfferCopyRu.submitting,
  forgotSubmit: "Отправить ссылку",
  forgotSubmitting: "Отправляем…",
  noAccount: "Нет аккаунта? ",
  toRegister: "Зарегистрироваться",
  haveAccount: "Уже есть аккаунт? ",
  toLogin: "Войти",
  rememberPassword: "Вспомнили пароль?",
  backToSignIn: "Вернуться ко входу",
  footnote: "Войдите, чтобы сохранить прогресс и продолжить с того же места.",
  checkEmailTitle: signupOfferCopyRu.checkEmailTitle,
  checkEmailForgot: "Мы отправили ссылку для сброса пароля на {email}. Откройте её, чтобы задать новый пароль.",
  checkEmailRegister: "Мы отправили ссылку для подтверждения на {email}. Откройте её, чтобы активировать аккаунт.",
  wrongEmail: "Не тот email?",
  tryAgain: "Попробовать ещё раз",
  errors: {
    passwordsMismatch: "Пароли не совпадают",
    consentRequired: signupOfferCopyRu.consentRequired,
    generic: signupOfferCopyRu.genericError,
    confirm_expired:
      "Ссылка для подтверждения недействительна или устарела. Войдите или зарегистрируйтесь снова, чтобы получить новую.",
    oauth: "Не удалось войти через Telegram или Google. Попробуйте ещё раз.",
    recovery_expired: "Ссылка для сброса пароля недействительна или устарела. Запросите новую через „Забыли пароль?“.",
  },
  supabaseErrors: {
    invalid_credentials: "Неверный email или пароль.",
    email_not_confirmed: "Email ещё не подтверждён. Откройте ссылку из письма.",
    weak_password: "Пароль слишком простой или короткий. Выберите другой.",
    over_email_send_rate_limit: "Слишком много писем за короткое время. Попробуйте позже.",
    over_request_rate_limit: "Слишком много попыток. Подождите немного и попробуйте снова.",
    same_password: "Новый пароль должен отличаться от старого.",
    email_address_invalid: "Проверьте адрес почты.",
  },
  reset: {
    expiredHeading: "Ссылка устарела",
    expiredSub: "Эта ссылка для сброса пароля больше не действует.",
    formHeading: "Задайте новый пароль",
    formSub: "Придумайте новый пароль для аккаунта",
    newPasswordLabel: "Новый пароль",
    confirmPasswordLabel: "Повторите пароль",
    submit: "Сохранить пароль",
    submitting: "Сохраняем…",
  },
};
