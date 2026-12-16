import { ValidationError } from "./errors";

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a calendar date (YYYY-MM-DD) into a UTC-midnight Date. Returns null
 * for malformed input or non-existent dates such as 2026-02-30.
 */
export function parseDateOnly(value: string): Date | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function requireDateOnly(value: string, field = "date"): Date {
  const parsed = parseDateOnly(value);
  if (!parsed) {
    throw new ValidationError(`${field} must be a valid date in YYYY-MM-DD format`);
  }
  return parsed;
}

/** Formats a Date as a UTC calendar date (YYYY-MM-DD). */
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The current calendar date in UTC as YYYY-MM-DD. */
export function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Inclusive end of a UTC calendar day, for registeredAt upper bounds. */
export function endOfUtcDay(date: Date): Date {
  return new Date(date.getTime() + 24 * 60 * 60 * 1000 - 1);
}
