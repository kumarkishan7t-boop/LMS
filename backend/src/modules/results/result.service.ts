import { Prisma, RoleName, SampleTestStatus } from "@prisma/client";
import { recordAudit } from "../../common/audit";
import {
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
  VersionConflictError,
} from "../../common/errors";
import {
  paginationArgs,
  paginationMeta,
  type PaginationInput,
} from "../../common/pagination";
import { prisma } from "../../common/prisma";
import { optionalText } from "../../common/validation";
import { normalizeSnapshot } from "../samples/sample.snapshot";
import {
  sampleTestInclude,
  toDetailDto,
  toListItemDto,
} from "./result.mapper";
import { buildResultValues } from "./result.rules";
import type {
  ResultListQuery,
  ResultSaveInput,
  ResultSubmitInput,
  SampleTestDetailDto,
} from "./result.schema";
import { resultStatus } from "./result-status";

export type ResultViewer = {
  id: number;
  role: RoleName;
};

function resultAuditSnapshot(result: {
  observations: string | null;
  values: Array<{
    parameterName: string;
    valueText: string;
    isOutOfSpec: boolean;
  }>;
}) {
  return {
    observations: result.observations,
    values: result.values.map((value) => ({
      parameterName: value.parameterName,
      valueText: value.valueText,
      isOutOfSpec: value.isOutOfSpec,
    })),
  };
}

function assertVersion(
  test: { version: number },
  providedVersion: number,
): void {
  if (test.version !== providedVersion) {
    throw new VersionConflictError(
      "The test was modified by another user. Reload and try again.",
      { currentVersion: test.version, providedVersion },
    );
  }
}

async function listTests(query: ResultListQuery, viewer: ResultViewer) {
  const and: Prisma.SampleTestWhereInput[] = [];

  if (viewer.role === RoleName.ANALYST) {
    and.push({ analystId: viewer.id });
  } else if (viewer.role === RoleName.LAB_STAFF) {
    and.push({ sample: { staffId: viewer.id } });
  } else if (viewer.role === RoleName.REVIEWER) {
    and.push({
      sample: { OR: [{ reviewerId: viewer.id }, { reviewerId: null }] },
    });
  }

  const search = query.search?.trim();
  if (search) {
    and.push({
      OR: [
        { snapshotCode: { contains: search } },
        { snapshotName: { contains: search } },
        { sample: { code: { contains: search } } },
        { sample: { name: { contains: search } } },
      ],
    });
  }
  if (query.status) {
    and.push({ status: query.status });
  }
  if (query.sampleId !== undefined) {
    and.push({ sampleId: query.sampleId });
  }

  const where: Prisma.SampleTestWhereInput = and.length > 0 ? { AND: and } : {};
  const pagination: PaginationInput = {
    page: query.page,
    pageSize: query.pageSize,
  };

  const [rows, total] = await prisma.$transaction([
    prisma.sampleTest.findMany({
      where,
      include: sampleTestInclude,
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      ...paginationArgs(pagination),
    }),
    prisma.sampleTest.count({ where }),
  ]);

  return {
    data: rows.map(toListItemDto),
    meta: paginationMeta(total, pagination),
  };
}

async function getTest(
  id: number,
  viewer: ResultViewer,
): Promise<SampleTestDetailDto> {
  const test = await prisma.sampleTest.findUnique({
    where: { id },
    include: sampleTestInclude,
  });

  if (!test) {
    throw new NotFoundError("Test assignment not found");
  }

  // Do not reveal tests outside the viewer's queue.
  if (viewer.role === RoleName.ANALYST && test.analystId !== viewer.id) {
    throw new NotFoundError("Test assignment not found");
  }
  if (viewer.role === RoleName.LAB_STAFF && test.sample.staffId !== viewer.id) {
    throw new NotFoundError("Test assignment not found");
  }
  if (
    viewer.role === RoleName.REVIEWER &&
    test.sample.reviewerId !== null &&
    test.sample.reviewerId !== viewer.id
  ) {
    throw new NotFoundError("Test assignment not found");
  }

  return toDetailDto(test);
}

async function saveDraft(
  testId: number,
  input: ResultSaveInput,
  actorId: number,
): Promise<SampleTestDetailDto> {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.sampleTest.findUnique({
        where: { id: testId },
        include: sampleTestInclude,
      });
      // Only the assigned analyst can enter results; hide other tests.
      if (!existing || existing.analystId !== actorId) {
        throw new NotFoundError("Test assignment not found");
      }

      assertVersion(existing, input.version);
      if (
        existing.status !== SampleTestStatus.ASSIGNED &&
        existing.status !== SampleTestStatus.DRAFT &&
        existing.status !== SampleTestStatus.CORRECTION_REQUESTED
      ) {
        throw new InvalidTransitionError(
          "Results can only be edited while ASSIGNED, DRAFT or CORRECTION_REQUESTED",
          { status: existing.status },
        );
      }

      const snapshot = normalizeSnapshot(existing.parameterSnapshot);
      const values = buildResultValues(snapshot, input.values);
      const observations =
        input.observations === undefined
          ? (existing.result?.observations ?? null)
          : optionalText(input.observations);

      await resultStatus.lockSample(tx, existing.sampleId);

      const claimed = await tx.sampleTest.updateMany({
        where: {
          id: testId,
          version: input.version,
          analystId: actorId,
          status: {
            in: [
              SampleTestStatus.ASSIGNED,
              SampleTestStatus.DRAFT,
              SampleTestStatus.CORRECTION_REQUESTED,
            ],
          },
        },
        data: { status: SampleTestStatus.DRAFT, version: { increment: 1 } },
      });
      if (claimed.count !== 1) {
        throw new VersionConflictError(
          "The test was modified by another user. Reload and try again.",
          { providedVersion: input.version },
        );
      }

      if (existing.result) {
        // Draft values are the working copy: replace them atomically. History
        // is preserved only in submitted ResultRevisions.
        await tx.resultValue.deleteMany({
          where: { testResultId: existing.result.id },
        });
        await tx.testResult.update({
          where: { id: existing.result.id },
          data: {
            observations,
            version: { increment: 1 },
            values: { create: values },
          },
        });
      } else {
        await tx.testResult.create({
          data: {
            sampleTestId: testId,
            enteredById: actorId,
            observations,
            values: { create: values },
          },
        });
      }

      await recordAudit(tx, {
        actorId,
        action: "RESULT_DRAFT_SAVED",
        entityType: "SAMPLE_TEST",
        entityId: String(testId),
        before: existing.result ? resultAuditSnapshot(existing.result) : null,
        after: resultAuditSnapshot({ observations, values }),
      });

      await resultStatus.recomputeSampleStatus(tx, existing.sampleId, actorId);

      const updated = await tx.sampleTest.findUniqueOrThrow({
        where: { id: testId },
        include: sampleTestInclude,
      });
      return toDetailDto(updated);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

async function submitResult(
  testId: number,
  input: ResultSubmitInput,
  actorId: number,
): Promise<SampleTestDetailDto> {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.sampleTest.findUnique({
        where: { id: testId },
        include: sampleTestInclude,
      });
      if (!existing || existing.analystId !== actorId) {
        throw new NotFoundError("Test assignment not found");
      }

      assertVersion(existing, input.version);
      if (existing.status !== SampleTestStatus.DRAFT) {
        throw new InvalidTransitionError(
          "Only DRAFT results can be submitted",
          { status: existing.status },
        );
      }
      if (!existing.result) {
        throw new ValidationError("Save the result before submitting it");
      }

      const snapshot = normalizeSnapshot(existing.parameterSnapshot);
      const values = buildResultValues(
        snapshot,
        existing.result.values.map((value) => ({
          parameterName: value.parameterName,
          value: value.valueText,
        })),
        { requireAll: true },
      );

      await resultStatus.lockSample(tx, existing.sampleId);

      const submittedAt = new Date();
      const claimed = await tx.sampleTest.updateMany({
        where: {
          id: testId,
          version: input.version,
          analystId: actorId,
          status: SampleTestStatus.DRAFT,
        },
        data: {
          status: SampleTestStatus.SUBMITTED,
          submittedAt,
          version: { increment: 1 },
        },
      });
      if (claimed.count !== 1) {
        throw new VersionConflictError(
          "The test was modified by another user. Reload and try again.",
          { providedVersion: input.version },
        );
      }

      const lastRevision = await tx.resultRevision.findFirst({
        where: { sampleTestId: testId },
        orderBy: { revisionNumber: "desc" },
        select: { revisionNumber: true },
      });
      const revisionNumber = (lastRevision?.revisionNumber ?? 0) + 1;
      const revisionSnapshot = {
        observations: existing.result.observations,
        values: values.map((value) => ({
          parameterName: value.parameterName,
          unit: value.unit,
          dataType: value.dataType,
          minValue: value.minValue,
          maxValue: value.maxValue,
          valueText: value.valueText,
          valueNumeric: value.valueNumeric,
          isOutOfSpec: value.isOutOfSpec,
          sortOrder: value.sortOrder,
        })),
      };
      const revision = await tx.resultRevision.create({
        data: {
          sampleTestId: testId,
          revisionNumber,
          submittedById: actorId,
          submittedAt,
          snapshot: revisionSnapshot as unknown as Prisma.InputJsonValue,
        },
        select: { id: true, revisionNumber: true },
      });

      await recordAudit(tx, {
        actorId,
        action: "RESULT_SUBMITTED",
        entityType: "SAMPLE_TEST",
        entityId: String(testId),
        before: {
          status: existing.status,
          version: existing.version,
          ...resultAuditSnapshot(existing.result),
        },
        after: {
          status: SampleTestStatus.SUBMITTED,
          version: existing.version + 1,
          revisionId: revision.id,
          revisionNumber: revision.revisionNumber,
          ...resultAuditSnapshot({
            observations: existing.result.observations,
            values,
          }),
        },
      });

      await resultStatus.recomputeSampleStatus(tx, existing.sampleId, actorId);

      const updated = await tx.sampleTest.findUniqueOrThrow({
        where: { id: testId },
        include: sampleTestInclude,
      });
      return toDetailDto(updated);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
}

export const resultService = {
  listTests,
  getTest,
  saveDraft,
  submitResult,
};
