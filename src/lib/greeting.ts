import type { Lang } from "./i18n";

export type DayPeriod = "morning" | "day" | "evening" | "night";

export function getDayPeriod(date: Date = new Date()): DayPeriod {
  const h = date.getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 18) return "day";
  if (h >= 18 && h < 23) return "evening";
  return "night";
}

const GREETINGS: Record<DayPeriod, { ru: string; ro: string }> = {
  morning: { ru: "Доброе утро", ro: "Bună dimineața" },
  day: { ru: "Добрый день", ro: "Bună ziua" },
  evening: { ru: "Добрый вечер", ro: "Bună seara" },
  night: { ru: "Доброй ночи", ro: "Noapte bună" },
};

export function getGreetingText(
  period: DayPeriod,
  lang: Lang,
  name?: string
): string {
  const base = GREETINGS[period][lang];
  const cleanName = name?.trim();
  return cleanName ? `${base}, ${cleanName}` : base;
}
