import type { BadgeProps } from "@/components/ui/badge";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

export function statusVariant(status: string): BadgeVariant {
  switch (status) {
    case "APPROVED":
    case "REPORT_GENERATED":
      return "success";
    case "REJECTED":
    case "URGENT":
      return "destructive";
    case "CORRECTION_REQUESTED":
    case "HIGH":
      return "warning";
    case "SUBMITTED":
    case "UNDER_REVIEW":
    case "IN_TESTING":
    case "DRAFT":
      return "info";
    case "REGISTERED":
    case "TESTS_ASSIGNED":
    case "ASSIGNED":
      return "secondary";
    default:
      return "muted";
  }
}

export function priorityVariant(priority: string): BadgeVariant {
  switch (priority) {
    case "URGENT":
      return "destructive";
    case "HIGH":
      return "warning";
    case "NORMAL":
      return "info";
    default:
      return "muted";
  }
}

export function formatLabel(value: string): string {
  return value
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatRoleLabel(role: string): string {
  if (role === "LAB_STAFF") return "Staff";
  return formatLabel(role);
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats an ISO timestamp as DD/MM/YYYY HH:mm in the viewer's local time. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const datePart = `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
  return `${datePart} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

const DISPLAY_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formats a date-only value as DD/MM/YYYY without timezone drift. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (DISPLAY_DATE.test(value)) return value;
  const isoMatch = ISO_DATE.exec(value);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const datePart = `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()}`;
  return `${datePart} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** Converts DD/MM/YYYY or ISO YYYY-MM-DD to YYYY-MM-DD for comparisons. */
export function dateOnlyKey(value: string): string | null {
  const display = DISPLAY_DATE.exec(value.trim());
  if (display) return `${display[3]}-${display[2]}-${display[1]}`;
  if (ISO_DATE.test(value.trim())) return value.trim();
  return null;
}

/** Auto-inserts slashes while typing a DD/MM/YYYY date. */
export function maskDateInput(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
