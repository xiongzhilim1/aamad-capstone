/** Display formatting. Screens render after the client loads data, so the viewer's locale is used. */

const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export const formatDay = (iso: string) => DAY.format(new Date(iso));
export const formatTime = (iso: string) => TIME.format(new Date(iso));
export const formatDateTime = (iso: string) => `${DAY.format(new Date(iso))}, ${TIME.format(new Date(iso))}`;

export function formatEventWhen(startsAt: string, endsAt: string) {
  const start = new Date(startsAt);
  return `${DATE.format(start)} · ${TIME.format(start)}–${TIME.format(new Date(endsAt))}`;
}

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long" });
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const MONTH_SHORT = new Intl.DateTimeFormat("en-GB", { month: "short" });
const DAY_NUMBER = new Intl.DateTimeFormat("en-GB", { day: "numeric" });

export const formatWeekday = (iso: string) => WEEKDAY.format(new Date(iso));
export const formatMonthShort = (iso: string) => MONTH_SHORT.format(new Date(iso));
export const formatDayNumber = (iso: string) => DAY_NUMBER.format(new Date(iso));
export const formatTimeRange = (startsAt: string, endsAt: string) => `${formatTime(startsAt)} – ${formatTime(endsAt)}`;
/** "1 December"; the year is added when it is not the current one. */
export function formatLongDay(iso: string, now: number) {
  const d = new Date(iso);
  return (d.getFullYear() === new Date(now).getFullYear() ? DAY_MONTH : DAY_MONTH_YEAR).format(d);
}
const DAY_MONTH_SHORT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
/** "4 Nov"; the year is added when it is not the current one. */
export function formatShortDay(iso: string, now: number) {
  const d = new Date(iso);
  return (d.getFullYear() === new Date(now).getFullYear() ? DAY_MONTH_SHORT : DAY).format(d);
}
/** A calendar day from the API ("2026-11-15") as a moment on that day, in the viewer's time zone. */
export const atLocalDay = (day: string) => `${day}T00:00:00`;
/** The viewer's calendar day as "2026-11-15". */
export const localToday = (now: number) => toLocalInput(new Date(now).toISOString()).slice(0, 10);
/** Whole calendar days between two moments, in the viewer's time zone. */
export function daysBetween(from: string, to: number) {
  const day = (t: string | number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((day(to) - day(from)) / 86_400_000);
}
export function relativeDay(iso: string, now: number) {
  const day = (t: string | number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const diff = (day(iso) - day(now)) / 86_400_000;
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : null;
}

export function formatPrice(amount?: string | null, currency?: string | null) {
  if (amount === null || amount === undefined || amount === "") return "Free";
  const value = Number(amount);
  if (!value) return "Free";
  return `${currency ?? ""} ${Number.isInteger(value) ? value : value.toFixed(2)}`.trim();
}

/** "Unknown" for venue fields with no data (AC-012). */
export const orUnknown = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === "" ? "Unknown" : String(value);

/** ISO timestamp → value for <input type="datetime-local">, in the viewer's time zone. */
export function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : "");

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
