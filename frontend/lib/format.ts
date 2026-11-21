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
