/**
 * The day (YYYY-MM-DD) an expiry falls on, read where the reader lives.
 * `<input type="date">` speaks local days; slicing the ISO string would show
 * the UTC day, which is the wrong one west of UTC.
 */
export function expiryDay(iso: string | null): string {
  if (iso === null) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const date = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${date}`;
}

/** The value saved for a chosen day: its last minute, in the local zone. */
export function expiryIso(day: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (match === null) return null;
  const [year, month, date] = match.slice(1);
  if (year === undefined || month === undefined || date === undefined)
    return null;
  const at = new Date(Number(year), Number(month) - 1, Number(date), 23, 59);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
