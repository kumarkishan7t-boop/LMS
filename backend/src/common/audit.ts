import type { Prisma } from "@prisma/client";

export type AuditEntry = {
  actorId: number | null;
  action: string;
  entityType: string;
  entityId: string | number;
  before?: unknown;
  after?: unknown;
};

/**
 * Writes an immutable audit record inside the caller's transaction so the
 * business change and its history always commit or roll back together.
 * Callers must pass plain JSON values (dates as ISO strings, decimals as
 * strings).
 */
export async function recordAudit(
  tx: Prisma.TransactionClient,
  entry: AuditEntry,
): Promise<void> {
  await tx.activityLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: String(entry.entityId),
      before:
        entry.before === undefined
          ? undefined
          : (entry.before as Prisma.InputJsonValue),
      after:
        entry.after === undefined
          ? undefined
          : (entry.after as Prisma.InputJsonValue),
    },
  });
}
