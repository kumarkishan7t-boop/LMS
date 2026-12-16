import { z } from "zod";

const DECIMAL_PATTERN = /^-?\d{1,12}(\.\d{1,6})?$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Decimal values for scientific parameters. Accepts a JSON number or a numeric
 * string and keeps up to 6 decimal places (matching Decimal(18, 6)).
 */
export const decimalValueSchema = z
  .union([z.string(), z.number().finite()])
  .refine((value) => DECIMAL_PATTERN.test(String(value).trim()), {
    message: "Use a decimal number with up to 6 decimal places",
  });

const emailValueSchema = z.union([
  z.literal(""),
  z
    .string()
    .trim()
    .toLowerCase()
    .max(191)
    .regex(EMAIL_PATTERN, "Enter a valid email address"),
]);

/** Optional email that also accepts an empty string (stored as null). */
export const optionalEmailSchema = emailValueSchema.optional();

/** Nullable email that also accepts an empty string (stored as null). */
export const nullableEmailSchema = emailValueSchema.nullable().optional();

/** True for null, undefined or an empty string after trimming. */
export function isBlank(value: string | null | undefined): boolean {
  return value === undefined || value === null || value.trim() === "";
}

/** Normalises an optional text field: blank strings become null. */
export function optionalText(value: string | null | undefined): string | null {
  return isBlank(value) ? null : (value as string).trim();
}

/** Normalises an optional decimal: returns a trimmed string or null. */
export function optionalDecimal(
  value: string | number | null | undefined,
): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const text = String(value).trim();
  return text === "" ? null : text;
}

/** Case-insensitive equality used for duplicate-name checks. */
export function sameText(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) {
    return false;
  }
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
