/**
 * Shared numeric and Grand Prix alignment formatting helpers.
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

/**
 * Normalizes a race round's event name + location to a stable circuit/event key
 * so "Align by Grand Prix" pairs identical venues across seasons even when event titles shift
 * (e.g. 2025 "Spanish Grand Prix" at Barcelona vs 2026 "Barcelona Grand Prix" at Barcelona,
 * separate from 2026 "Spanish Grand Prix" at Madrid).
 */
export function normalizeGrandPrixKey(
  raceName: string,
  location?: string | null
): { key: string; label: string } {
  const nameLow = (raceName || "").toLowerCase().trim();
  const locLow = (location || "").toLowerCase().trim();

  if (locLow.includes("barcelona") || nameLow.includes("barcelona")) {
    return { key: "barcelona", label: "Barcelona (Catalunya)" };
  }
  if (locLow.includes("madrid")) {
    return { key: "madrid", label: "Madrid" };
  }
  if (nameLow.includes("emilia romagna") || locLow.includes("imola")) {
    return { key: "imola", label: "Emilia Romagna GP (Imola)" };
  }
  if (nameLow.includes("bahrain") || locLow.includes("sakhir")) {
    return { key: "bahrain", label: "Bahrain GP" };
  }
  if (nameLow.includes("saudi") || locLow.includes("jeddah")) {
    return { key: "saudi_arabia", label: "Saudi Arabian GP" };
  }
  if (nameLow.includes("monaco") || locLow.includes("monte carlo")) {
    return { key: "monaco", label: "Monaco GP" };
  }
  if (nameLow.includes("abu dhabi") || locLow.includes("yas")) {
    return { key: "abu_dhabi", label: "Abu Dhabi GP" };
  }
  if (nameLow.includes("são paulo") || nameLow.includes("sao paulo") || locLow.includes("interlagos")) {
    return { key: "sao_paulo", label: "São Paulo GP" };
  }

  const cleanKey = nameLow
    .replace(/\bgrand prix\b/g, "")
    .replace(/\bf1\b/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return {
    key: cleanKey || locLow || "unknown",
    label: raceName || location || "Grand Prix",
  };
}
