import type { Prisma } from "@prisma/client";
import { normalizeSnapshot } from "../samples/sample.snapshot";
import type { SampleTestDto } from "../samples/sample.schema";
import type {
  SampleTestDetailDto,
  SampleTestListItemDto,
  TestResultDto,
} from "./result.schema";

export const sampleTestInclude = {
  sample: {
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      staffId: true,
      reviewerId: true,
    },
  },
  analyst: { select: { id: true, fullName: true, email: true } },
  assignedBy: { select: { id: true, fullName: true } },
  result: {
    include: {
      enteredBy: { select: { id: true, fullName: true } },
      values: {
        orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }],
      },
    },
  },
  revisions: {
    orderBy: { revisionNumber: "asc" as const },
    include: {
      submittedBy: { select: { id: true, fullName: true } },
      reviewer: { select: { id: true, fullName: true } },
    },
  },
} satisfies Prisma.SampleTestInclude;

export type SampleTestRow = Prisma.SampleTestGetPayload<{
  include: typeof sampleTestInclude;
}>;

type TestResultRow = NonNullable<SampleTestRow["result"]>;

export function toSampleTestDto(test: SampleTestRow): SampleTestDto {
  return {
    id: test.id,
    status: test.status,
    version: test.version,
    testDefinitionId: test.testDefinitionId,
    snapshotCode: test.snapshotCode,
    snapshotName: test.snapshotName,
    snapshotMethod: test.snapshotMethod,
    parameterSnapshot: normalizeSnapshot(test.parameterSnapshot),
    analyst: test.analyst,
    assignedBy: test.assignedBy,
    assignedAt: test.assignedAt.toISOString(),
    submittedAt: test.submittedAt?.toISOString() ?? null,
    decidedAt: test.decidedAt?.toISOString() ?? null,
    supersedesId: test.supersedesId,
    supersededAt: test.supersededAt?.toISOString() ?? null,
    createdAt: test.createdAt.toISOString(),
    updatedAt: test.updatedAt.toISOString(),
  };
}

function toResultDto(result: TestResultRow): TestResultDto {
  return {
    id: result.id,
    sampleTestId: result.sampleTestId,
    observations: result.observations,
    version: result.version,
    enteredBy: result.enteredBy,
    values: result.values.map((value) => ({
      id: value.id,
      parameterName: value.parameterName,
      unit: value.unit,
      dataType: value.dataType,
      minValue: value.minValue === null ? null : value.minValue.toFixed(),
      maxValue: value.maxValue === null ? null : value.maxValue.toFixed(),
      valueText: value.valueText,
      valueNumeric:
        value.valueNumeric === null ? null : value.valueNumeric.toFixed(),
      isOutOfSpec: value.isOutOfSpec,
      sortOrder: value.sortOrder,
    })),
    createdAt: result.createdAt.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
  };
}

export function toDetailDto(test: SampleTestRow): SampleTestDetailDto {
  return {
    ...toSampleTestDto(test),
    sample: test.sample,
    result: test.result ? toResultDto(test.result) : null,
    revisions: test.revisions.map((revision) => ({
      id: revision.id,
      revisionNumber: revision.revisionNumber,
      decision: revision.decision,
      comment: revision.comment,
      submittedBy: revision.submittedBy,
      submittedAt: revision.submittedAt.toISOString(),
      reviewer: revision.reviewer,
      decidedAt: revision.decidedAt?.toISOString() ?? null,
      snapshot: revision.snapshot,
    })),
  };
}

export function toListItemDto(test: SampleTestRow): SampleTestListItemDto {
  return {
    ...toSampleTestDto(test),
    sample: test.sample,
    hasResult: test.result !== null,
    outOfSpecCount:
      test.result?.values.filter((value) => value.isOutOfSpec).length ?? 0,
  };
}
