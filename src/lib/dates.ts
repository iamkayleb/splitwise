/**
 * Calendar dates, written `YYYY-MM-DD` as a `type="date"` input gives them.
 *
 * A date here is a day, not a moment: it has no time and no timezone, so the
 * taxi taken on 22 December stays on 22 December wherever the phone is.
 */

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const CALENDAR_MONTH = /^(\d{4})-(\d{2})$/;

function parts(value: string): [number, number, number] | null {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;
  if (day > daysInMonth) return null;
  return [year, month, day];
}

/** Whether `value` is a real day written `YYYY-MM-DD`: "2026-02-30" is not. */
export function isCalendarDate(value: unknown): value is string {
  return typeof value === "string" && parts(value) !== null;
}

/** The day `now` falls on where the person is, as `YYYY-MM-DD`. */
export function calendarDate(now: Date): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** "2026-12-22" → "22 Dec 2026". Anything that is not a calendar date comes back as it was. */
export function formatCalendarDate(value: string): string {
  const day = parts(value);
  if (!day) return value;
  return `${day[2]} ${MONTHS[day[1] - 1]} ${day[0]}`;
}

/**
 * "2026-12" → "December 2026". Read from the text, not through `Date`, so the
 * month never shifts with the browser's time zone. Anything that is not a
 * month written `YYYY-MM` comes back as it was.
 */
export function formatMonth(month: string): string {
  const match = CALENDAR_MONTH.exec(month);
  if (!match) return month;
  const index = Number(match[2]) - 1;
  const name = MONTH_NAMES[index];
  if (name === undefined) return month;
  return `${name} ${match[1]}`;
}
