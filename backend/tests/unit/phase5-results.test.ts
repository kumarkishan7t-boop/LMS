import { SampleStatus, SampleTestStatus } from "@prisma/client";
import { ValidationError } from "../../src/common/errors";
import {
  buildResultValues,
  decimalToMicros,
  deriveSampleStatus,
  isNumericOutOfSpec,
} from "../../src/modules/results/result.rules";
import {
  resultListQuerySchema,
  resultSaveSchema,
  resultSubmitSchema,
} from "../../src/modules/results/result.schema";
import type { SnapshotParameter } from "../../src/modules/samples/sample.schema";

const snapshot: SnapshotParameter[] = [
  {
    name: "Moisture",
    unit: "%",
    dataType: "NUMERIC",
    minValue: "0",
    maxValue: "10",
    options: null,
    sortOrder: 1,
  },
  {
    name: "pH",
    unit: null,
    dataType: "NUMERIC",
    minValue: "6.5",
    maxValue: "8.5",
    options: null,
    sortOrder: 2,
  },
  {
    name: "Appearance",
    unit: null,
    dataType: "TEXT",
    minValue: null,
    maxValue: null,
    options: null,
    sortOrder: 3,
  },
];

function expectValidationError(fn: () => unknown): ValidationError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ValidationError);
    return error as ValidationError;
  }
  throw new Error("Expected a ValidationError");
}

describe("decimalToMicros", () => {
  it("scales decimals exactly to 6 places", () => {
    expect(decimalToMicros("7.1")).toBe(7_100_000n);
    expect(decimalToMicros("10")).toBe(10_000_000n);
    expect(decimalToMicros("0.000001")).toBe(1n);
    expect(decimalToMicros("-0.000001")).toBe(-1n);
    expect(decimalToMicros("-12.345678")).toBe(-12_345_678n);
    expect(decimalToMicros("0")).toBe(0n);
  });
});

describe("isNumericOutOfSpec", () => {
  it("treats limits as inclusive", () => {
    expect(isNumericOutOfSpec("0", "0", "10")).toBe(false);
    expect(isNumericOutOfSpec("10.000000", "0", "10")).toBe(false);
    expect(isNumericOutOfSpec("10.000001", "0", "10")).toBe(true);
    expect(isNumericOutOfSpec("-0.000001", "0", "10")).toBe(true);
  });

  it("handles missing limits and fractional boundaries exactly", () => {
    expect(isNumericOutOfSpec("100", null, null)).toBe(false);
    expect(isNumericOutOfSpec("6.499999", "6.5", "8.5")).toBe(true);
    expect(isNumericOutOfSpec("6.5", "6.5", "8.5")).toBe(false);
    expect(isNumericOutOfSpec("8.500001", "6.5", "8.5")).toBe(true);
  });
});

describe("buildResultValues", () => {
  it("normalises values in snapshot order and flags out-of-spec numerics", () => {
    const values = buildResultValues(snapshot, [
      { parameterName: "appearance", value: "  Clear  " },
      { parameterName: "pH", value: 7.1 },
      { parameterName: "MOISTURE", value: "10.000001" },
    ]);

    expect(values).toEqual([
      {
        parameterName: "Moisture",
        unit: "%",
        dataType: "NUMERIC",
        minValue: "0",
        maxValue: "10",
        valueText: "10.000001",
        valueNumeric: "10.000001",
        isOutOfSpec: true,
        sortOrder: 1,
      },
      {
        parameterName: "pH",
        unit: null,
        dataType: "NUMERIC",
        minValue: "6.5",
        maxValue: "8.5",
        valueText: "7.1",
        valueNumeric: "7.1",
        isOutOfSpec: false,
        sortOrder: 2,
      },
      {
        parameterName: "Appearance",
        unit: null,
        dataType: "TEXT",
        minValue: null,
        maxValue: null,
        valueText: "Clear",
        valueNumeric: null,
        isOutOfSpec: false,
        sortOrder: 3,
      },
    ]);
  });

  it("accepts only configured options for qualitative parameters", () => {
    const qualitativeSnapshot: SnapshotParameter[] = [
      {
        name: "Salmonella",
        unit: null,
        dataType: "QUALITATIVE",
        minValue: null,
        maxValue: null,
        options: ["Negative", "Positive", "Undefined"],
        sortOrder: 1,
      },
    ];
    const selected = buildResultValues(qualitativeSnapshot, [
      { parameterName: "Salmonella", value: "positive" },
    ]);
    expect(selected).toEqual([
      {
        parameterName: "Salmonella",
        unit: null,
        dataType: "QUALITATIVE",
        minValue: null,
        maxValue: null,
        valueText: "Positive",
        valueNumeric: null,
        isOutOfSpec: false,
        sortOrder: 1,
      },
    ]);
    expectValidationError(() =>
      buildResultValues(qualitativeSnapshot, [
        { parameterName: "Salmonella", value: "Maybe" },
      ]),
    );
    expectValidationError(() =>
      buildResultValues(qualitativeSnapshot, [], { requireAll: true }),
    );
  });

  it("accepts partial drafts when completeness is not required", () => {
    expect(buildResultValues(snapshot, [])).toEqual([]);
    const partial = buildResultValues(snapshot, [
      { parameterName: "pH", value: "6.499999" },
    ]);
    expect(partial).toHaveLength(1);
    expect(partial[0]).toMatchObject({ valueText: "6.499999", isOutOfSpec: true });
  });

  it("rejects unknown, duplicate and blank parameters", () => {
    const unknown = expectValidationError(() =>
      buildResultValues(snapshot, [{ parameterName: "Colour", value: "Red" }]),
    );
    expect(unknown.message).toContain("Unknown parameter");

    const duplicate = expectValidationError(() =>
      buildResultValues(snapshot, [
        { parameterName: "pH", value: "7" },
        { parameterName: "PH", value: "7.2" },
      ]),
    );
    expect(duplicate.message).toContain("Duplicate value");

    expectValidationError(() =>
      buildResultValues(snapshot, [{ parameterName: "Appearance", value: "   " }]),
    );
  });

  it("rejects malformed numeric values", () => {
    for (const value of ["abc", "1e3", "1.1234567", "1,5", "0x10", "+5", "--1"]) {
      expectValidationError(() =>
        buildResultValues(snapshot, [{ parameterName: "pH", value }]),
      );
    }
    expect(
      buildResultValues(snapshot, [{ parameterName: "pH", value: "-6.000001" }])[0],
    ).toMatchObject({ valueText: "-6.000001", isOutOfSpec: true });
    expect(
      buildResultValues(snapshot, [{ parameterName: "pH", value: "6.123456" }])[0],
    ).toMatchObject({ valueText: "6.123456", isOutOfSpec: true });
  });

  it("caps text values at 1000 characters", () => {
    expect(
      buildResultValues(snapshot, [
        { parameterName: "Appearance", value: "x".repeat(1000) },
      ])[0]?.valueText,
    ).toHaveLength(1000);
    expectValidationError(() =>
      buildResultValues(snapshot, [
        { parameterName: "Appearance", value: "x".repeat(1001) },
      ]),
    );
  });

  it("enforces completeness on submission", () => {
    const error = expectValidationError(() =>
      buildResultValues(
        snapshot,
        [{ parameterName: "pH", value: "7" }],
        { requireAll: true },
      ),
    );
    expect(error.details).toEqual({ missing: ["Moisture", "Appearance"] });

    const complete = buildResultValues(
      snapshot,
      [
        { parameterName: "pH", value: "7" },
        { parameterName: "Moisture", value: "5" },
        { parameterName: "Appearance", value: "Clear" },
      ],
      { requireAll: true },
    );
    expect(complete.map((value) => value.parameterName)).toEqual([
      "Moisture",
      "pH",
      "Appearance",
    ]);
  });
});

describe("deriveSampleStatus", () => {
  it("derives the sample status from all test statuses", () => {
    expect(deriveSampleStatus([])).toBe(SampleStatus.REGISTERED);
    expect(deriveSampleStatus([SampleTestStatus.ASSIGNED])).toBe(
      SampleStatus.TESTS_ASSIGNED,
    );
    expect(
      deriveSampleStatus([
        SampleTestStatus.ASSIGNED,
        SampleTestStatus.ASSIGNED,
      ]),
    ).toBe(SampleStatus.TESTS_ASSIGNED);
    expect(
      deriveSampleStatus([SampleTestStatus.DRAFT, SampleTestStatus.ASSIGNED]),
    ).toBe(SampleStatus.IN_TESTING);
    expect(deriveSampleStatus([SampleTestStatus.DRAFT])).toBe(
      SampleStatus.IN_TESTING,
    );
    expect(deriveSampleStatus([SampleTestStatus.SUBMITTED])).toBe(
      SampleStatus.UNDER_REVIEW,
    );
    expect(
      deriveSampleStatus([
        SampleTestStatus.SUBMITTED,
        SampleTestStatus.APPROVED,
      ]),
    ).toBe(SampleStatus.UNDER_REVIEW);
    expect(
      deriveSampleStatus([
        SampleTestStatus.APPROVED,
        SampleTestStatus.APPROVED,
      ]),
    ).toBe(SampleStatus.APPROVED);
    expect(
      deriveSampleStatus([
        SampleTestStatus.APPROVED,
        SampleTestStatus.ASSIGNED,
      ]),
    ).toBe(SampleStatus.IN_TESTING);
    expect(
      deriveSampleStatus([
        SampleTestStatus.SUBMITTED,
        SampleTestStatus.REJECTED,
      ]),
    ).toBe(SampleStatus.IN_TESTING);
    expect(
      deriveSampleStatus([
        SampleTestStatus.REJECTED,
        SampleTestStatus.ASSIGNED,
      ]),
    ).toBe(SampleStatus.TESTS_ASSIGNED);
    expect(
      deriveSampleStatus([SampleTestStatus.CORRECTION_REQUESTED]),
    ).toBe(SampleStatus.IN_TESTING);
  });
});

describe("result schemas", () => {
  it("validates draft payloads strictly", () => {
    expect(
      resultSaveSchema.safeParse({ version: 1, values: [] }).success,
    ).toBe(true);
    expect(
      resultSaveSchema.safeParse({
        version: 1,
        observations: null,
        values: [{ parameterName: "pH", value: 7.1 }],
      }).success,
    ).toBe(true);
    expect(resultSaveSchema.safeParse({ values: [] }).success).toBe(false);
    expect(resultSaveSchema.safeParse({ version: 0, values: [] }).success).toBe(
      false,
    );
    expect(
      resultSaveSchema.safeParse({
        version: 1,
        values: [],
        status: "SUBMITTED",
      }).success,
    ).toBe(false);
    expect(
      resultSaveSchema.safeParse({
        version: 1,
        values: [{ parameterName: "pH", value: "7", extra: true }],
      }).success,
    ).toBe(false);
    expect(
      resultSaveSchema.safeParse({
        version: 1,
        values: [
          { parameterName: "pH", value: "7" },
          { parameterName: "PH", value: "7.1" },
        ],
      }).success,
    ).toBe(false);
    expect(
      resultSaveSchema.safeParse({
        version: 1,
        values: [{ parameterName: "pH", value: "x".repeat(1001) }],
      }).success,
    ).toBe(false);
  });

  it("validates submit payloads and list queries", () => {
    expect(resultSubmitSchema.safeParse({ version: 2 }).success).toBe(true);
    expect(resultSubmitSchema.safeParse({}).success).toBe(false);
    expect(
      resultSubmitSchema.safeParse({ version: 2, values: [] }).success,
    ).toBe(false);

    const parsed = resultListQuerySchema.parse({});
    expect(parsed).toMatchObject({ page: 1, pageSize: 20 });
    expect(
      resultListQuerySchema.safeParse({ status: "DONE" }).success,
    ).toBe(false);
    expect(resultListQuerySchema.safeParse({ pageSize: 101 }).success).toBe(
      false,
    );
    expect(
      resultListQuerySchema.parse({ sampleId: "4" }).sampleId,
    ).toBe(4);
  });
});
