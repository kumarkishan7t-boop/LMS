import { ValidationError } from "./errors";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Parses a calendar date in DD/MM/YYYY (preferred) or ISO YYYY-MM-DD form into
 * a UTC-midnight Date. Returns null for malformed input or non-existent dates
 * such as 30/02/2026.
 */
export function parseDateOnly(value: string): Date | null {
  let year: number;
  let month: number;
  let day: number;
  let iso: string;

  const isoMatch = ISO_DATE_PATTERN.exec(value);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
    iso = value;
  } else {
    const displayMatch = DISPLAY_DATE_PATTERN.exec(value);
    if (!displayMatch) {
      return null;
    }
    day = Number(displayMatch[1]);
    month = Number(displayMatch[2]);
    year = Number(displayMatch[3]);
    iso = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  }

  const date = new Date(`${iso}T00:00:00.000Z`);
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
    throw new ValidationError(
      `${field} must be a valid date in DD/MM/YYYY format`,
    );
  }
  return parsed;
}

/** Formats a Date as a UTC calendar date (DD/MM/YYYY). */
export function formatDateOnly(date: Date): string {
  const iso = date.toISOString().slice(0, 10);
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

/** The current calendar date in UTC as DD/MM/YYYY. */
export function utcToday(): string {
  return formatDateOnly(new Date());
}

/** Inclusive end of a UTC calendar day, for registeredAt upper bounds. */
export function endOfUtcDay(date: Date): Date {
  return new Date(date.getTime() + 24 * 60 * 60 * 1000 - 1);
}
