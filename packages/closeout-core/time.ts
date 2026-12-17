import type { LocalTime } from "./model.ts";

const localTimePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const minutesPerDay = 24 * 60;

export function isLocalTime(value: string): value is LocalTime {
  return localTimePattern.test(value);
}

// "HH:MM" → minutes after midnight. Throws on anything else so bad data never matches silently.
export function toMinutes(value: LocalTime): number {
  const match = localTimePattern.exec(value);
  if (!match) throw new Error(`Expected a time like "09:30", got "${value}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

// Minutes from `from` forward to `to`, wrapping past midnight (0 … 1439).
export function minutesForward(from: number, to: number): number {
  return (((to - from) % minutesPerDay) + minutesPerDay) % minutesPerDay;
}
