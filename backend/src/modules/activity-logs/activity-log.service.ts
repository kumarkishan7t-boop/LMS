import type { Prisma } from "@prisma/client";
import { ValidationError } from "../../common/errors";
import {
  paginationArgs,
  paginationMeta,
  type PaginationInput,
} from "../../common/pagination";
import { prisma } from "../../common/prisma";
import type { ActivityLogDto, ActivityLogListQuery } from "./activity-log.schema";

const actorSelect = {
  select: { id: true, email: true, fullName: true },
} satisfies Prisma.ActivityLog$actorArgs;

async function listActivityLogs(query: ActivityLogListQuery) {
  const where: Prisma.ActivityLogWhereInput = {};

  if (query.entityType?.trim()) {
    where.entityType = query.entityType.trim();
  }
  if (query.entityId?.trim()) {
    where.entityId = query.entityId.trim();
  }
  if (query.action?.trim()) {
    where.action = query.action.trim();
  }
  if (query.actorId !== undefined) {
    where.actorId = query.actorId;
  }

  if (query.from || query.to) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from.getTime() > to.getTime()) {
      throw new ValidationError("'from' must not be later than 'to'");
    }
    where.createdAt = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  const pagination: PaginationInput = {
    page: query.page,
    pageSize: query.pageSize,
  };

  const [rows, total] = await prisma.$transaction([
    prisma.activityLog.findMany({
      where,
      include: { actor: actorSelect },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...paginationArgs(pagination),
    }),
    prisma.activityLog.count({ where }),
  ]);

  const data: ActivityLogDto[] = rows.map((row) => ({
    id: row.id,
    actorId: row.actorId,
    actor: row.actor,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    before: row.before ?? null,
    after: row.after ?? null,
    createdAt: row.createdAt.toISOString(),
  }));

  return { data, meta: paginationMeta(total, pagination) };
}

export const activityLogService = {
  listActivityLogs,
};
