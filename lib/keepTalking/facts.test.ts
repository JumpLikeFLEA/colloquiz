import { describe, expect, it } from "vitest";
import { keepTalkingCopy } from "./copy";
import { countText, fillN } from "./facts";

describe("the facts line", () => {
  it("agrees seconds and long pauses with 0, 1, 2, 5 and 21 in English", () => {
    const c = keepTalkingCopy.en;
    expect([0, 1, 2, 5, 21].map((n) => countText(c.seconds, "en", n))).toEqual(["0 seconds", "1 second", "2 seconds", "5 seconds", "21 seconds"]);
    expect([0, 1, 2, 5, 21].map((n) => countText(c.pauses, "en", n))).toEqual([
      "0 long pauses",
      "1 long pause",
      "2 long pauses",
      "5 long pauses",
      "21 long pauses",
    ]);
  });

  it("agrees seconds and long pauses with 0, 1, 2, 5 and 21 in Russian", () => {
    const c = keepTalkingCopy.ru;
    expect([0, 1, 2, 5, 21].map((n) => countText(c.seconds, "ru", n))).toEqual(["0 секунд", "1 секунда", "2 секунды", "5 секунд", "21 секунда"]);
    expect([0, 1, 2, 5, 21].map((n) => countText(c.pauses, "ru", n))).toEqual([
      "0 долгих пауз",
      "1 долгая пауза",
      "2 долгие паузы",
      "5 долгих пауз",
      "21 долгая пауза",
    ]);
  });

  it("fills the take number", () => {
    expect(fillN(keepTalkingCopy.en.take, 2)).toBe("Take 2");
    expect(fillN(keepTalkingCopy.ru.take, 1)).toBe("Попытка 1");
    expect(fillN(keepTalkingCopy.ru.think, 15)).toBe("Время подумать: 15");
  });
});
