/** Local calendar date helpers. Dates are plain `YYYY-MM-DD` strings. */

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0');
}

function toUtcDayNumber(date: string): number {
  const match = DATE_PATTERN.exec(date);
  if (!match) throw new Error(`Invalid date string: "${date}"`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: "${date}"`);
  }
  return Math.round(utc / MS_PER_DAY);
}

function fromUtcDayNumber(dayNumber: number): string {
  const d = new Date(dayNumber * MS_PER_DAY);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`;
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    toUtcDayNumber(value);
    return true;
  } catch {
    return false;
  }
}

/** Formats a Date as a calendar date in the machine's local timezone. */
export function formatLocalDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

/** Local calendar date for a timestamp (ms since epoch). */
export function localDateFromTimestamp(now: number): string {
  return formatLocalDate(new Date(now));
}

/** All training days run from 04:00 local time to 04:00 the next day. */
export const TRAINING_DAY_START_HOUR = 4;

export function trainingDateFromTimestamp(now: number): string {
  const date = new Date(now);
  const calendarDate = formatLocalDate(date);
  // Compare local wall-clock hours, not now - 4 hours: DST days are not always 24 hours long.
  return date.getHours() < TRAINING_DAY_START_HOUR ? addDays(calendarDate, -1) : calendarDate;
}

/** The real start timestamp of the training day containing `now` (also DST-safe). */
export function trainingDayStart(now: number): number {
  const [year, month, day] = trainingDateFromTimestamp(now).split('-').map(Number);
  return new Date(year!, month! - 1, day!, TRAINING_DAY_START_HOUR).getTime();
}

export function addDays(date: string, days: number): string {
  return fromUtcDayNumber(toUtcDayNumber(date) + days);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: string, to: string): number {
  return toUtcDayNumber(to) - toUtcDayNumber(from);
}

/** Days that do not count in the program: from `from` up to, not including, `until` (absent: still going). */
export interface Break {
  from: string;
  until?: string;
}

export function isBreakDay(breaks: readonly Break[] | undefined, date: string): boolean {
  return (breaks ?? []).some((b) => date >= b.from && (b.until === undefined || date < b.until));
}

/**
 * 1-based program day: `startDate` is day 1 and break days do not count (a break day keeps the number of the last
 * training day). Dates before the start give values <= 0. Breaks must not overlap.
 */
export function dayIndex(startDate: string, date: string, breaks?: readonly Break[]): number {
  let skipped = 0;
  for (const b of breaks ?? []) {
    const first = b.from > startDate ? b.from : startDate;
    const last = b.until !== undefined && addDays(b.until, -1) < date ? addDays(b.until, -1) : date;
    if (first <= last) skipped += diffDays(first, last) + 1;
  }
  return diffDays(startDate, date) + 1 - skipped;
}

/** The training date of program day `index`. A break that is still going has no known end and is not skipped. */
export function dateFromDayIndex(startDate: string, index: number, breaks?: readonly Break[]): string {
  let date = addDays(startDate, index - 1);
  if (index < 1) return date;
  for (const b of [...(breaks ?? [])].sort((x, y) => (x.from < y.from ? -1 : 1))) {
    const first = b.from > startDate ? b.from : startDate;
    if (b.until !== undefined && first < b.until && first <= date) date = addDays(date, diffDays(first, b.until));
  }
  return date;
}

export function compareDates(a: string, b: string): number {
  return diffDays(b, a);
}
