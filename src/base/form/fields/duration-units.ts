/**
 * Unit handling for the `duration` field: which units to offer and how a value
 * in seconds is shown as a number and a unit.
 */

/** Unit sizes in seconds: seconds, minutes, hours, days, weeks. */
export const DURATION_UNITS = [1, 60, 3600, 86400, 604800] as const;

const PREFERRED_EMPTY_UNIT = 60;

/**
 * Keeps the known unit sizes only, once each, in ascending order. An absent or
 * empty result falls back to every known unit.
 */
export function normalizeDurationUnits(units: unknown): number[] {
  if (!Array.isArray(units)) return [...DURATION_UNITS];
  const known = DURATION_UNITS.filter((size) => units.includes(size));
  return known.length > 0 ? known : [...DURATION_UNITS];
}

/** Reads a stored value as seconds; null when it is empty or not a number. */
export function durationSeconds(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** The unit an empty (or zero) value is shown in. */
export function emptyDurationUnit(units: number[], defaultUnit: unknown): number {
  if (typeof defaultUnit === "number" && units.includes(defaultUnit)) return defaultUnit;
  if (units.includes(PREFERRED_EMPTY_UNIT)) return PREFERRED_EMPTY_UNIT;
  return units[0];
}

/**
 * Splits seconds into the number and unit shown: the largest unit that divides
 * the value exactly, or the smallest unit with a decimal number.
 */
export function splitDuration(
  value: unknown,
  units: number[],
  defaultUnit: unknown,
): { amount: string; unit: number } {
  const seconds = durationSeconds(value);
  if (seconds === null) return { amount: "", unit: emptyDurationUnit(units, defaultUnit) };
  if (seconds === 0) return { amount: "0", unit: emptyDurationUnit(units, defaultUnit) };

  for (let i = units.length - 1; i >= 0; i--) {
    if (seconds % units[i] === 0) return { amount: String(seconds / units[i]), unit: units[i] };
  }
  const smallest = units[0];
  return { amount: String(Number((seconds / smallest).toFixed(4))), unit: smallest };
}
