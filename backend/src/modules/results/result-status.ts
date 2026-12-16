import type { Prisma } from "@prisma/client";
import { recordAudit } from "../../common/audit";
import { deriveSampleStatusFromTests } from "./result.rules";

async function lockSample(
  tx: Prisma.TransactionClient,
  sampleId: number,
): Promise<void> {
  // Serialises status-changing operations per sample so the derived sample
  // status cannot be computed from a stale set of test statuses.
  await tx.$queryRaw`SELECT id FROM samples WHERE id = ${sampleId} FOR UPDATE`;
}

/**
 * Recomputes the sample's derived status from its active (non-superseded)
 * tests. Increments the sample version and records an audit entry only when
 * the status actually changes. Must be called while holding the sample lock.
 */
async function recomputeSampleStatus(
  tx: Prisma.TransactionClient,
  sampleId: number,
  actorId: number,
): Promise<void> {
  const sample = await tx.sample.findUnique({
    where: { id: sampleId },
    select: { id: true, status: true, version: true },
  });
  if (!sample) {
    return;
  }
  const tests = await tx.sampleTest.findMany({
    where: { sampleId },
    select: { status: true, supersededAt: true },
  });
  const derived = deriveSampleStatusFromTests(tests);
  if (derived === sample.status) {
    return;
  }

  await tx.sample.update({
    where: { id: sampleId },
    data: { status: derived, version: { increment: 1 } },
  });
  await recordAudit(tx, {
    actorId,
    action: "SAMPLE_STATUS_CHANGED",
    entityType: "SAMPLE",
    entityId: String(sampleId),
    before: { status: sample.status, version: sample.version },
    after: { status: derived, version: sample.version + 1 },
  });
}

export const resultStatus = {
  lockSample,
  recomputeSampleStatus,
};
