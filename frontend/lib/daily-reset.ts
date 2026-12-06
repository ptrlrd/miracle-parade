export const RESET_HOUR_UTC = 11;

const DAY = 86_400;

export function secondsUntilReset(nowMs: number): number {
  const now = Math.floor(nowMs / 1000);
  const sinceMidnight = ((now % DAY) + DAY) % DAY;
  const left = (RESET_HOUR_UTC * 3600 - sinceMidnight + DAY) % DAY;
  return left === 0 ? DAY : left;
}

export function nextReset(nowMs: number): Date {
  return new Date((Math.floor(nowMs / 1000) + secondsUntilReset(nowMs)) * 1000);
}

export function countdown(seconds: number): string {
  const part = (value: number) => String(value).padStart(2, "0");
  return `${part(Math.floor(seconds / 3600))}:${part(Math.floor((seconds % 3600) / 60))}:${part(seconds % 60)}`;
}
