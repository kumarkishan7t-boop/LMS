import { parseDateOnly } from "../../src/common/dates";
import {
  sampleAssignTestsSchema,
  sampleCreateSchema,
  sampleListQuerySchema,
  sampleUpdateSchema,
} from "../../src/modules/samples/sample.schema";

function dateOffset(days: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  const iso = date.toISOString().slice(0, 10);
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

const baseSample = {
  name: "Oat flakes batch",
  customerId: 1,
  customerSampleRef: "REF-1",
  collectionDate: dateOffset(-1),
  receivedDate: dateOffset(0),
  sampleType: "Food",
  quantity: "12.500",
  unit: "g",
};

describe("date-only helpers", () => {
  it("accepts real calendar dates including leap days", () => {
    expect(parseDateOnly("2024-02-29")?.toISOString()).toBe(
      "2024-02-29T00:00:00.000Z",
    );
    expect(parseDateOnly("2026-12-16")?.toISOString()).toBe(
      "2026-12-16T00:00:00.000Z",
    );
  });

  it("rejects impossible dates and malformed strings", () => {
    expect(parseDateOnly("2026-02-30")).toBeNull();
    expect(parseDateOnly("2026-13-01")).toBeNull();
    expect(parseDateOnly("16-12-2026")).toBeNull();
    expect(parseDateOnly("2026-12-16T00:00:00Z")).toBeNull();
  });
});

describe("sample create schema", () => {
  it("accepts a valid sample and defaults are applied later", () => {
    const parsed = sampleCreateSchema.parse(baseSample);
    expect(parsed.name).toBe("Oat flakes batch");
    expect(parsed.quantity).toBe("12.500");
    expect(parsed.priority).toBeUndefined();
  });

  it("accepts numeric quantities and rejects zero, negatives or 4 decimals", () => {
    expect(sampleCreateSchema.safeParse({ ...baseSample, quantity: 12.5 }).success).toBe(true);
    for (const quantity of [0, "0", "-1", "1.2345", "abc", "1000000000"]) {
      expect(sampleCreateSchema.safeParse({ ...baseSample, quantity }).success).toBe(false);
    }
  });

  it("rejects future dates and an inverted date range", () => {
    const future = sampleCreateSchema.safeParse({
      ...baseSample,
      collectionDate: dateOffset(1),
      receivedDate: dateOffset(1),
    });
    expect(future.success).toBe(false);

    const inverted = sampleCreateSchema.safeParse({
      ...baseSample,
      collectionDate: dateOffset(0),
      receivedDate: dateOffset(-1),
    });
    expect(inverted.success).toBe(false);
    if (!inverted.success) {
      expect(inverted.error.issues.map((issue) => issue.path.join("."))).toContain(
        "receivedDate",
      );
    }
  });

  it("rejects invalid calendar dates, unknown fields and bad priorities", () => {
    expect(
      sampleCreateSchema.safeParse({ ...baseSample, collectionDate: "2026-02-30" }).success,
    ).toBe(false);
    expect(
      sampleCreateSchema.safeParse({ ...baseSample, status: "APPROVED" }).success,
    ).toBe(false);
    expect(
      sampleCreateSchema.safeParse({ ...baseSample, priority: "CRITICAL" }).success,
    ).toBe(false);
    expect(
      sampleCreateSchema.safeParse({ ...baseSample, customerId: "1" }).success,
    ).toBe(false);
  });
});

describe("sample update schema", () => {
  it("requires a version and accepts partial fields including nulls", () => {
    expect(sampleUpdateSchema.safeParse({ name: "Renamed" }).success).toBe(false);
    expect(sampleUpdateSchema.safeParse({ version: 0 }).success).toBe(false);
    expect(
      sampleUpdateSchema.safeParse({ version: 1, description: null, remarks: null })
        .success,
    ).toBe(true);
    expect(
      sampleUpdateSchema.safeParse({ version: 1, collectionDate: dateOffset(1) })
        .success,
    ).toBe(false);
  });
});

describe("sample test assignment schema", () => {
  it("requires at least one test and unique test definitions", () => {
    expect(sampleAssignTestsSchema.safeParse({ version: 1, tests: [] }).success).toBe(false);
    expect(
      sampleAssignTestsSchema.safeParse({
        version: 1,
        tests: [
          { testDefinitionId: 1, analystId: 1 },
          { testDefinitionId: 1, analystId: 2 },
        ],
      }).success,
    ).toBe(false);
    expect(
      sampleAssignTestsSchema.safeParse({
        version: 1,
        tests: [{ testDefinitionId: 1, analystId: 1, status: "APPROVED" }],
      }).success,
    ).toBe(false);
    expect(
      sampleAssignTestsSchema.safeParse({
        version: 1,
        tests: [
          { testDefinitionId: 1, analystId: 1 },
          { testDefinitionId: 2, analystId: 1 },
        ],
      }).success,
    ).toBe(true);
  });
});

describe("sample list query schema", () => {
  it("applies pagination defaults and coerces numeric filters", () => {
    const parsed = sampleListQuerySchema.parse({ customerId: "3" });
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(20);
    expect(parsed.customerId).toBe(3);
  });

  it("rejects oversized pages, bad status values and inverted registered ranges", () => {
    expect(sampleListQuerySchema.safeParse({ pageSize: "101" }).success).toBe(false);
    expect(sampleListQuerySchema.safeParse({ status: "DONE" }).success).toBe(false);
    expect(
      sampleListQuerySchema.safeParse({
        registeredFrom: "2026-12-10",
        registeredTo: "2026-12-09",
      }).success,
    ).toBe(false);
  });
});
