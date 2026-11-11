/** Build a Monday-first month grid of YYYY-MM-DD keys in the given time zone. */
export function monthGrid(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const offset = (first.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= days; d++) {
    cells.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** The calendar day (YYYY-MM-DD) of an instant, in a time zone. */
export function dayKey(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function parseMonth(value: string | undefined, now: Date, timeZone: string) {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  if (match) {
    const m = Number(match[2]) - 1;
    if (m >= 0 && m < 12) return { year: Number(match[1]), month: m };
  }
  const [y, mo] = dayKey(now.toISOString(), timeZone).split("-").map(Number);
  return { year: y, month: mo - 1 };
}

export function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(Date.UTC(year, month + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
