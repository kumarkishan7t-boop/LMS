import {
  Prisma,
  ReviewDecision,
  SampleTestStatus,
} from "@prisma/client";
import { recordAudit } from "../../common/audit";
import {
  ConflictError,
  ForbiddenError,
  InvalidTransitionError,
  NotFoundError,
  VersionConflictError,
} from "../../common/errors";
import { prisma } from "../../common/prisma";
import { optionalText } from "../../common/validation";
import { sampleTestInclude, toDetailDto } from "../results/result.mapper";
import type { SampleTestDetailDto } from "../results/result.schema";
import { resultStatus } from "../results/result-status";
import type { ReviewSubmitInput } from "./review.schema";

const reviewAuditActions: Record<ReviewDecision, string> = {
  APPROVED: "RESULT_APPROVED",
  REJECTED: "RESULT_REJECTED",
  CORRECTION_REQUESTED: "CORRECTION_REQUESTED",
};

async function reviewTest(
  testId: number,
  input: ReviewSubmitInput,
  actorId: number,
): Promise<SampleTestDetailDto> {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.sampleTest.findUnique({
        where: { id: testId },
        include: sampleTestInclude,
      });
      if (!existing) {
        throw new NotFoundError("Test assignment not found");
      }

      assertVersion(existing, input.version);
      if (existing.status !== SampleTestStatus.SUBMITTED) {
        throw new InvalidTransitionError(
          "Only SUBMITTED results can be reviewed",
          { status: existing.status },
        );
      }

      const latest = existing.revisions[existing.revisions.length - 1];
      if (!latest) {
        throw new InvalidTransitionError(
          "No submitted revision is available to review",
          { status: existing.status },
        );
      }
      if (latest.decision !== null) {
        throw new ConflictError("This revision has already been decided", {
          revisionId: latest.id,
          revisionNumber: latest.revisionNumber,
          decision: latest.decision,
        });
      }
      if (latest.submittedById === actorId) {
        throw new ForbiddenError("You cannot review your own submitted result");
      }
      // When a reviewer is assigned to the sample, only that reviewer may
      // decide on its tests. Unassigned samples stay in the shared pool.
      if (
        existing.sample.reviewerId !== null &&
        existing.sample.reviewerId !== actorId
      ) {
        throw new ForbiddenError(
          "Only the reviewer assigned to this sample can review its results",
        );
      }

      const comment = optionalText(input.comment);
      const decidedAt = new Date();

      await resultStatus.lockSample(tx, existing.sampleId);

      // Claim the test atomically, then mark the revision exactly once.
      const claimed = await tx.sampleTest.updateMany({
        where: {
          id: testId,
          version: input.version,
          status: SampleTestStatus.SUBMITTED,
        },
        data: {
          status: input.decision,
          decidedAt,
          version: { increment: 1 },
        },
      });
      if (claimed.count !== 1) {
        throw new VersionConflictError(
          "The test was modified by another user. Reload and try again.",
          { providedVersion: input.version },
        );
      }

      const decided = await tx.resultRevision.updateMany({
        where: { id: latest.id, decision: null },
        data: {
          decision: input.decision,
          reviewerId: actorId,
          comment,
          decidedAt,
        },
      });
      if (decided.count !== 1) {
        throw new ConflictError("This revision has already been decided", {
          revisionId: latest.id,
          revisionNumber: latest.revisionNumber,
        });
      }

      await recordAudit(tx, {
        actorId,
        action: reviewAuditActions[input.decision],
        entityType: "SAMPLE_TEST",
        entityId: String(testId),
        before: {
          status: SampleTestStatus.SUBMITTED,
          version: existing.version,
          revisionId: latest.id,
          revisionNumber: latest.revisionNumber,
          decision: null,
        },
        after: {
          status: input.decision,
          version: existing.version + 1,
          revisionId: latest.id,
          revisionNumber: latest.revisionNumber,
          decision: input.decision,
          comment,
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

export const reviewService = {
  reviewTest,
};
