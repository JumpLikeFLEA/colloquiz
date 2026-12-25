import type { SurfaceLang } from "@/lib/alliengll/surfaceLang";
import type { PluralForms } from "@/lib/pluralCategory";
import type { CheckoutError, PurchaseState } from "@/lib/payments/checkout";

/**
 * The bundle checkout and return pages' own strings (PAY-011, docs/decisions/0355). The payment
 * panel's strings are the course checkout's (`checkoutCopy`); these are the ones that name a
 * package instead of a course. Both languages, the saved EN/RU choice (0317), with the switch (0363).
 * Imported only by Server Components. New copy, pending owner/partner review.
 */
type State = { title: string; body: string; cta: string };
type BundleStrings = {
  metaTitle: string;
  eyebrow: string;
  /** The summary's meta line: "3 courses · yours to keep". */
  courseForms: PluralForms;
  /** The list's heading: the courses this purchase opens. */
  opens: string;
  /** Beside a course of the package the buyer already owns. */
  owned: string;
  /** The panel's error, where a package needs other words than a course. */
  errors: Partial<Record<CheckoutError, string>>;
  alreadyOpen: State;
  pending: State;
  purchase: { metaTitle: string; states: Record<PurchaseState, State> };
  back: string;
};

export const bundleCopy: Record<SurfaceLang, BundleStrings> = {
  en: {
    metaTitle: "Buy the package",
    eyebrow: "Package",
    courseForms: { one: "course", other: "courses" },
    opens: "This opens",
    owned: "already yours",
    errors: {
      no_offer: "This package can't be bought in that currency right now.",
      other_order_pending:
        "Another payment that opens one of these courses is in progress. Finish it on lava.top, or wait for its result.",
    },
    alreadyOpen: { title: "Every course of this package is open to you", body: "They are all in My learning.", cta: "Go to My learning" },
    pending: {
      title: "A payment for this package is in progress",
      body: "Finish it on lava.top, or wait for its result.",
      cta: "See its status",
    },
    purchase: {
      metaTitle: "Your purchase",
      states: {
        paid: { title: "The package is open", body: "Thank you! Its courses are in My learning.", cta: "Go to My learning" },
        pending: {
          title: "Waiting for confirmation",
          body: "The payment service hasn't confirmed the payment yet. This page checks again every few seconds.",
          cta: "Check now",
        },
        failed: {
          title: "The payment didn't go through",
          body: "It was cancelled or declined. If you were charged anyway, the courses open by themselves once the payment service confirms it.",
          cta: "Try again",
        },
        reversed: { title: "This purchase was refunded", body: "Access to the package's courses is closed.", cta: "All courses" },
      },
    },
    back: "All courses",
  },
  ru: {
    metaTitle: "Покупка пакета",
    eyebrow: "Пакет",
    courseForms: { one: "курс", few: "курса", many: "курсов", other: "курса" },
    opens: "Откроется",
    owned: "уже ваш",
    errors: {
      no_offer: "Сейчас этот пакет нельзя купить в этой валюте.",
      other_order_pending:
        "Уже идёт другая оплата, которая открывает один из этих курсов. Завершите её на lava.top или дождитесь результата.",
    },
    alreadyOpen: { title: "Все курсы этого пакета уже открыты для вас", body: "Они в вашем кабинете.", cta: "В кабинет" },
    pending: {
      title: "Оплата этого пакета уже идёт",
      body: "Завершите её на lava.top или дождитесь результата.",
      cta: "Посмотреть статус",
    },
    purchase: {
      metaTitle: "Ваша покупка",
      states: {
        paid: { title: "Пакет открыт", body: "Спасибо! Его курсы в вашем кабинете.", cta: "В кабинет" },
        pending: {
          title: "Ждём подтверждения",
          body: "Платёжный сервис ещё не подтвердил оплату. Страница проверяет это каждые несколько секунд.",
          cta: "Проверить сейчас",
        },
        failed: {
          title: "Оплата не прошла",
          body: "Её отменили или отклонили. Если деньги всё же списались, курсы откроются сами, как только платёжный сервис подтвердит оплату.",
          cta: "Попробовать снова",
        },
        reversed: { title: "Деньги за покупку вернули", body: "Доступ к курсам пакета закрыт.", cta: "Все курсы" },
      },
    },
    back: "Все курсы",
  },
};
