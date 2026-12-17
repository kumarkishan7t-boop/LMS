import {
  SampleStatus,
  SampleTestStatus,
  TestDataType,
} from "@prisma/client";
import { ValidationError } from "../../common/errors";
import type { SnapshotParameter } from "../samples/sample.schema";

const DECIMAL_PATTERN = /^-?\d{1,12}(?:\.\d{1,6})?$/;
const MAX_TEXT_LENGTH = 1000;

export type ResultValueEntry = {
  parameterName: string;
  value: string | number;
};

export type PreparedResultValue = {
  parameterName: string;
  unit: string | null;
  dataType: TestDataType;
  minValue: string | null;
  maxValue: string | null;
  valueText: string;
  valueNumeric: string | null;
  isOutOfSpec: boolean;
  sortOrder: number;
};

/**
 * Converts a validated decimal string (up to 6 decimal places) into an exact
 * integer scaled by 1,000,000 so limit comparisons are never affected by
 * floating-point rounding.
 */
export function decimalToMicros(text: string): bigint {
  const normalized = text.trim();
  const negative = normalized.startsWith("-");
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [whole = "0", fraction = ""] = unsigned.split(".");
  const micros =
    BigInt(whole || "0") * 1_000_000n +
    BigInt(`${fraction}000000`.slice(0, 6));
  return negative ? -micros : micros;
}

/** True when a numeric value is outside the frozen [minValue, maxValue] limits. */
export function isNumericOutOfSpec(
  valueText: string,
  minValue: string | null,
  maxValue: string | null,
): boolean {
  const value = decimalToMicros(valueText);
  if (minValue !== null && value < decimalToMicros(minValue)) {
    return true;
  }
  if (maxValue !== null && value > decimalToMicros(maxValue)) {
    return true;
  }
  return false;
}

/**
 * Validates result entries against the test's frozen parameter snapshot and
 * returns the values in snapshot order. Numeric values outside the snapshot
 * limits are allowed but flagged `isOutOfSpec` for the reviewer; malformed
 * numbers are rejected. `requireAll` enforces completeness on submission.
 */
export function buildResultValues(
  snapshot: SnapshotParameter[],
  entries: ResultValueEntry[],
  options: { requireAll?: boolean } = {},
): PreparedResultValue[] {
  const parametersByName = new Map(
    snapshot.map((parameter) => [
      parameter.name.trim().toLowerCase(),
      parameter,
    ]),
  );
  const prepared = new Map<string, PreparedResultValue>();

  for (const entry of entries) {
    const key = entry.parameterName.trim().toLowerCase();
    const parameter = parametersByName.get(key);
    if (!parameter) {
      throw new ValidationError(
        `Unknown parameter for this test: ${entry.parameterName}`,
        { parameterName: entry.parameterName },
      );
    }
    if (prepared.has(key)) {
      throw new ValidationError(
        `Duplicate value for parameter: ${parameter.name}`,
        { parameterName: parameter.name },
      );
    }

    const valueText = String(entry.value).trim();
    if (valueText === "") {
      throw new ValidationError(`Value is required for ${parameter.name}`, {
        parameterName: parameter.name,
      });
    }

    if (parameter.dataType === "NUMERIC") {
      if (!DECIMAL_PATTERN.test(valueText)) {
        throw new ValidationError(
          `Value for ${parameter.name} must be a decimal number with up to 6 decimal places`,
          { parameterName: parameter.name },
        );
      }
      prepared.set(key, {
        parameterName: parameter.name,
        unit: parameter.unit,
        dataType: TestDataType.NUMERIC,
        minValue: parameter.minValue,
        maxValue: parameter.maxValue,
        valueText,
        valueNumeric: valueText,
        isOutOfSpec: isNumericOutOfSpec(
          valueText,
          parameter.minValue,
          parameter.maxValue,
        ),
        sortOrder: parameter.sortOrder,
      });
    } else if (parameter.dataType === "QUALITATIVE") {
      const options = parameter.options ?? [];
      const selected = options.find(
        (option) => option.trim().toLowerCase() === valueText.toLowerCase(),
      );
      if (!selected) {
        throw new ValidationError(
          `Value for ${parameter.name} must be one of: ${options.join(", ")}`,
          { parameterName: parameter.name },
        );
      }
      prepared.set(key, {
        parameterName: parameter.name,
        unit: parameter.unit,
        dataType: TestDataType.QUALITATIVE,
        minValue: null,
        maxValue: null,
        valueText: selected.trim(),
        valueNumeric: null,
        isOutOfSpec: false,
        sortOrder: parameter.sortOrder,
      });
    } else {
      if (valueText.length > MAX_TEXT_LENGTH) {
        throw new ValidationError(
          `Value for ${parameter.name} must be at most ${MAX_TEXT_LENGTH} characters`,
          { parameterName: parameter.name },
        );
      }
      prepared.set(key, {
        parameterName: parameter.name,
        unit: parameter.unit,
        dataType: TestDataType.TEXT,
        minValue: null,
        maxValue: null,
        valueText,
        valueNumeric: null,
        isOutOfSpec: false,
        sortOrder: parameter.sortOrder,
      });
    }
  }

  if (options.requireAll) {
    const missing = snapshot
      .filter(
        (parameter) => !prepared.has(parameter.name.trim().toLowerCase()),
      )
      .map((parameter) => parameter.name);
    if (missing.length > 0) {
      throw new ValidationError(
        `Values are required for all parameters before submission: ${missing.join(", ")}`,
        { missing },
      );
    }
  }

  return [...prepared.values()].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder || a.parameterName.localeCompare(b.parameterName),
  );
}

/**
 * Pure workflow rule deriving the sample status from the statuses of all of
 * its tests.
 */
export function deriveSampleStatus(
  testStatuses: SampleTestStatus[],
): SampleStatus {
  if (testStatuses.length === 0) {
    return SampleStatus.REGISTERED;
  }
  if (testStatuses.every((status) => status === SampleTestStatus.APPROVED)) {
    return SampleStatus.APPROVED;
  }
  if (
    testStatuses.every(
      (status) =>
        status === SampleTestStatus.SUBMITTED ||
        status === SampleTestStatus.APPROVED,
    )
  ) {
    return SampleStatus.UNDER_REVIEW;
  }
  if (
    testStatuses.some(
      (status) =>
        status === SampleTestStatus.DRAFT ||
        status === SampleTestStatus.SUBMITTED ||
        status === SampleTestStatus.CORRECTION_REQUESTED ||
        status === SampleTestStatus.APPROVED,
    )
  ) {
    return SampleStatus.IN_TESTING;
  }
  return SampleStatus.TESTS_ASSIGNED;
}

/**
 * Derives the sample status from its test rows, ignoring tests that have been
 * superseded by a retest.
 */
export function deriveSampleStatusFromTests(
  tests: Array<{
    status: SampleTestStatus;
    supersededAt: Date | null;
  }>,
): SampleStatus {
  return deriveSampleStatus(
    tests
      .filter((test) => test.supersededAt === null)
      .map((test) => test.status),
  );
}
