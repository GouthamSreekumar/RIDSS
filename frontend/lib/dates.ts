const PLAIN_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a plain `YYYY-MM-DD` calendar date into a local Date at 00:00:00.000
 * without ever calling `new Date("YYYY-MM-DD")` (which parses as UTC midnight).
 * Returns `null` if the string is malformed or represents an invalid calendar date.
 */
export function parsePlainDate(yyyyMmDd: string): Date | null {
  const match = PLAIN_DATE_RE.exec(yyyyMmDd.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const dt = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

/**
 * Converts a local plain date (`YYYY-MM-DD`) into explicit UTC ISO-8601 bounds
 * covering local `00:00:00.000` through `23:59:59.999`.
 */
export function localDayBoundsISO(yyyyMmDd: string): {
  startIso: string;
  endIso: string;
} {
  const localMidnight = parsePlainDate(yyyyMmDd);
  if (!localMidnight) {
    throw new Error(`Invalid plain date '${yyyyMmDd}'`);
  }
  const localEnd = new Date(
    localMidnight.getFullYear(),
    localMidnight.getMonth(),
    localMidnight.getDate(),
    23,
    59,
    59,
    999
  );
  return {
    startIso: localMidnight.toISOString(),
    endIso: localEnd.toISOString(),
  };
}

/**
 * Formats a Date into a plain local calendar string `YYYY-MM-DD`.
 */
export function todayLocalDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date into local `YYYY-MM-DDTHH:MM` for `<input type="datetime-local">`.
 */
export function formatLocalDatetimeInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}`;
}
