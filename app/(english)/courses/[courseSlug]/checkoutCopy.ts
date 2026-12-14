import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { CheckoutError, PurchaseState } from "@/lib/payments/checkout";

/**
 * The checkout and return pages' strings (PAY-006, docs/decisions/0317), and the course hero's
 * buy link. Both languages: the two pages follow the saved EN/RU choice with no toggle of their
 * own, the pass and join pages' way (0307, 0148). Imported only by Server Components, so it
 * ships to no client bundle.
 *
 * New copy, pending owner/partner review. The consent line is a DRAFT pending the adviser's
 * wording (OPS-057 closed without recording it, 0317 Decision 1).
 */
type State = { title: string; body: string; cta: string };
type CheckoutStrings = {
  /** The course hero's link, followed by " · " and the lowest-listed price. */
  buyCourse: string;
  buy: {
    metaTitle: string;
    eyebrow: string;
    lead: string;
    currencyLegend: string;
    methods: string;
    russianCards: string;
    emailLabel: string;
    emailHint: string;
    consent: string;
    submit: string;
    provider: string;
    inAppNotice: string;
    errors: Record<CheckoutError, string>;
    alreadyOpen: State;
    pending: State;
  };
  purchase: {
    metaTitle: string;
    eyebrow: string;
    /** Followed by the price. */
    amount: string;
    states: Record<PurchaseState, State>;
  };
  backToCourse: string;
};

export const checkoutCopy: Record<SurfaceLang, CheckoutStrings> = {
  en: {
    buyCourse: "Buy the course",
    buy: {
      metaTitle: "Buy the course",
      eyebrow: "Checkout",
      lead: "One payment opens every lesson of this course, and it stays yours.",
      currencyLegend: "Pay in",
      methods: "Card, PayPal or Apple Pay",
      russianCards: "Cards issued in Russia aren't accepted yet.",
      emailLabel: "Email for the receipt",
      emailHint: "lava.top sends the receipt here.",
      consent:
        "I ask for access to start now, and I understand that I lose the 14-day right of withdrawal once the course is opened.",
      submit: "Go to payment",
      provider: "The payment is taken by lava.top. You come back here after paying.",
      inAppNotice:
        "If the payment page doesn't work inside this app, open this page in your browser: the ⋯ menu, then \"Open in browser\".",
      errors: {
        invalid_currency: "Choose a currency.",
        invalid_email: "Check the email address.",
        no_consent: "Tick the box to go on.",
        no_offer: "This course can't be bought in that currency right now.",
        unavailable: "The payment service didn't answer. Nothing was charged: try again in a minute.",
      },
      alreadyOpen: { title: "This course is already open to you", body: "Every lesson is yours.", cta: "Open the course" },
      pending: {
        title: "A payment for this course is in progress",
        body: "Finish it on lava.top, or wait for its result.",
        cta: "See its status",
      },
    },
    purchase: {
      metaTitle: "Your purchase",
      eyebrow: "Purchase",
      amount: "Amount:",
      states: {
        paid: { title: "The course is open", body: "Thank you! Every lesson is yours.", cta: "Start the course" },
        pending: {
          title: "Waiting for confirmation",
          body: "The payment service hasn't confirmed the payment yet. This page checks again every few seconds.",
          cta: "Check now",
        },
        failed: {
          title: "The payment didn't go through",
          body: "It was cancelled or declined. If you were charged anyway, the course opens by itself once the payment service confirms it.",
          cta: "Try again",
        },
        reversed: { title: "This purchase was refunded", body: "Access to the course is closed.", cta: "Back to the course" },
      },
    },
    backToCourse: "Back to the course",
  },
  ru: {
    buyCourse: "Купить курс",
    buy: {
      metaTitle: "Покупка курса",
      eyebrow: "Оплата",
      lead: "Один платёж открывает все уроки курса, и они остаются вашими.",
      currencyLegend: "Валюта оплаты",
      methods: "Карта, PayPal или Apple Pay",
      russianCards: "Карты российских банков пока не принимаются.",
      emailLabel: "Почта для чека",
      emailHint: "Сюда lava.top пришлёт чек.",
      consent:
        "Я прошу открыть доступ сразу и понимаю, что после открытия курса теряю право отказаться от покупки в течение 14 дней.",
      submit: "Перейти к оплате",
      provider: "Оплату принимает lava.top. После оплаты вы вернётесь сюда.",
      inAppNotice:
        "Если страница оплаты не работает внутри приложения, откройте эту страницу в браузере: меню ⋯, затем «Открыть в браузере».",
      errors: {
        invalid_currency: "Выберите валюту.",
        invalid_email: "Проверьте адрес почты.",
        no_consent: "Отметьте галочку, чтобы продолжить.",
        no_offer: "Сейчас этот курс нельзя купить в этой валюте.",
        unavailable: "Платёжный сервис не ответил. Деньги не списаны: попробуйте через минуту.",
      },
      alreadyOpen: { title: "Этот курс уже открыт для вас", body: "Все уроки ваши.", cta: "Открыть курс" },
      pending: {
        title: "Оплата этого курса уже идёт",
        body: "Завершите её на lava.top или дождитесь результата.",
        cta: "Посмотреть статус",
      },
    },
    purchase: {
      metaTitle: "Ваша покупка",
      eyebrow: "Покупка",
      amount: "Сумма:",
      states: {
        paid: { title: "Курс открыт", body: "Спасибо! Все уроки ваши.", cta: "Начать курс" },
        pending: {
          title: "Ждём подтверждения",
          body: "Платёжный сервис ещё не подтвердил оплату. Страница проверяет это каждые несколько секунд.",
          cta: "Проверить сейчас",
        },
        failed: {
          title: "Оплата не прошла",
          body: "Её отменили или отклонили. Если деньги всё же списались, курс откроется сам, как только платёжный сервис подтвердит оплату.",
          cta: "Попробовать снова",
        },
        reversed: { title: "Деньги за покупку вернули", body: "Доступ к курсу закрыт.", cta: "Назад к курсу" },
      },
    },
    backToCourse: "Назад к курсу",
  },
};
