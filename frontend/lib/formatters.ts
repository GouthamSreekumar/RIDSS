/**
 * Shared numeric formatting helpers.
 * Never produces "+-" double signs.
 */

export function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0";
  }
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatSignedDelta(
  current: number,
  baseline: number,
  suffix = ""
): string {
  const diff = Math.round((current - baseline) * 10) / 10;
  if (Object.is(diff, -0) || diff === 0) {
    return `0${suffix}`;
  }
  const sign = diff > 0 ? "+" : "-";
  const absVal = Math.abs(diff);
  const formatted = Number.isInteger(absVal) ? String(absVal) : absVal.toFixed(1);
  return `${sign}${formatted}${suffix}`;
}
