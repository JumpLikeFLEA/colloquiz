import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { PluralForms } from "@/lib/pluralCategory";
import type { CheckoutError, PurchaseState } from "@/lib/payments/checkout";

/**
 * The checkout and return pages' strings (PAY-006, docs/decisions/0317), and the course hero's
 * buy link. Both languages: the two pages follow the saved EN/RU choice, with the top bar's
 * switch (0363), the pass and join pages' way (0307, 0148). Imported only by Server Components, so it
 * ships to no client bundle.
 *
 * New copy, pending owner/partner review. The consent line is a DRAFT pending the adviser's
 * wording (OPS-057 closed without recording it, 0317 Decision 1); VIS-008 (docs/decisions/0327)
 * shortened it, still a draft, and it carries no link until the terms have a withdrawal section.
 * VIS-008 also removed the Russian-cards note, the receipt-email hint and the lead line; the
 * trust line under the button now names lava.top.
 */
type State = { title: string; body: string; cta: string };
type CheckoutStrings = {
  /** The course hero's link, followed by " · " and the lowest-listed price. */
  buyCourse: string;
  buy: {
    metaTitle: string;
    eyebrow: string;
    /** The summary's meta line: "5 lessons · audio · yours to keep". */
    lessonForms: PluralForms;
    audio: string;
    yoursToKeep: string;
    /** Under the price. */
    priceNote: string;
    /** The currency switch's visually hidden legend. */
    currencyLegend: string;
    emailLabel: string;
    consent: string;
    /** The button: followed by the checked offer's price ("Pay €5"). */
    payPrefix: string;
    /** Under the button while the consent box is unticked. */
    tickHint: string;
    methodChips: readonly string[];
    trust: string;
    inAppNotice: string;
    errors: Record<CheckoutError, string>;
    alreadyOpen: State;
    pending: State;
    /** PAY-013: the route's `user_not_found`. The cta is a sign-out button, not a link. */
    accountDeleted: State;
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
      lessonForms: { one: "lesson", other: "lessons" },
      audio: "audio",
      yoursToKeep: "yours to keep",
      priceNote: "One payment, no subscription",
      currencyLegend: "Currency",
      emailLabel: "Email for the receipt",
      consent: "Open the course right away. I understand this ends my 14-day right to withdraw.",
      payPrefix: "Pay ",
      tickHint: "Tick the box above to continue",
      methodChips: ["Card", "PayPal", "Apple Pay"],
      trust: "Secure payment by lava.top. You come back here after paying.",
      inAppNotice:
        "If the payment page doesn't work inside this app, open this page in your browser: the ⋯ menu, then \"Open in browser\".",
      errors: {
        account_deleted: "This account was deleted, so it can't buy courses. Nothing was charged.",
        invalid_currency: "Choose a currency.",
        invalid_email: "Check the email address.",
        no_consent: "Tick the box to go on.",
        no_offer: "This course can't be bought in that currency right now.",
        other_order_pending:
          "Another payment that opens this course is in progress. Finish it on lava.top, or wait for its result.",
        unavailable: "The payment service didn't answer. Nothing was charged: try again in a minute.",
      },
      alreadyOpen: { title: "This course is already open to you", body: "Every lesson is yours.", cta: "Open the course" },
      pending: {
        title: "A payment for this course is in progress",
        body: "Finish it on lava.top, or wait for its result.",
        cta: "See its status",
      },
      accountDeleted: {
        title: "This account was deleted",
        body: "A deleted account can't buy courses, so nothing was charged. Sign out, then sign in with another account to buy.",
        cta: "Sign out",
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
      lessonForms: { one: "урок", few: "урока", many: "уроков", other: "урока" },
      audio: "аудио",
      yoursToKeep: "навсегда ваш",
      priceNote: "Один платёж, без подписки",
      currencyLegend: "Валюта",
      emailLabel: "Почта для чека",
      consent: "Открыть курс сразу. Я понимаю, что так теряю право отказаться от покупки в течение 14 дней.",
      payPrefix: "Оплатить ",
      tickHint: "Отметьте галочку выше, чтобы продолжить",
      methodChips: ["Карта", "PayPal", "Apple Pay"],
      trust: "Безопасная оплата через lava.top. После оплаты вы вернётесь сюда.",
      inAppNotice:
        "Если страница оплаты не работает внутри приложения, откройте эту страницу в браузере: меню ⋯, затем «Открыть в браузере».",
      errors: {
        account_deleted: "Этот аккаунт удалён, поэтому с него нельзя купить курс. Деньги не списаны.",
        invalid_currency: "Выберите валюту.",
        invalid_email: "Проверьте адрес почты.",
        no_consent: "Отметьте галочку, чтобы продолжить.",
        no_offer: "Сейчас этот курс нельзя купить в этой валюте.",
        other_order_pending:
          "Уже идёт другая оплата, которая открывает этот курс. Завершите её на lava.top или дождитесь результата.",
        unavailable: "Платёжный сервис не ответил. Деньги не списаны: попробуйте через минуту.",
      },
      alreadyOpen: { title: "Этот курс уже открыт для вас", body: "Все уроки ваши.", cta: "Открыть курс" },
      pending: {
        title: "Оплата этого курса уже идёт",
        body: "Завершите её на lava.top или дождитесь результата.",
        cta: "Посмотреть статус",
      },
      accountDeleted: {
        title: "Этот аккаунт удалён",
        body: "С удалённого аккаунта нельзя купить курс, деньги не списаны. Выйдите и войдите в другой аккаунт, чтобы купить.",
        cta: "Выйти",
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
