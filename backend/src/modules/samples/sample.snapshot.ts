import type { Prisma } from "@prisma/client";
import type { SnapshotParameter } from "./sample.schema";

/**
 * Normalises the JSON parameter snapshot stored on a SampleTest into a typed
 * list. Snapshots are frozen at assignment time and never mutated afterwards.
 */
export function normalizeSnapshot(value: Prisma.JsonValue): SnapshotParameter[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    const parameter = (item ?? {}) as Record<string, unknown>;
    const dataType =
      parameter.dataType === "TEXT"
        ? "TEXT"
        : parameter.dataType === "QUALITATIVE"
          ? "QUALITATIVE"
          : "NUMERIC";
    return {
      name: String(parameter.name ?? ""),
      unit: parameter.unit == null ? null : String(parameter.unit),
      dataType,
      minValue: parameter.minValue == null ? null : String(parameter.minValue),
      maxValue: parameter.maxValue == null ? null : String(parameter.maxValue),
      options: Array.isArray(parameter.options)
        ? parameter.options.map((option) => String(option))
        : null,
      sortOrder:
        typeof parameter.sortOrder === "number"
          ? parameter.sortOrder
          : Number(parameter.sortOrder ?? 0),
    };
  });
}
