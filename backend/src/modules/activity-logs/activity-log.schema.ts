import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";

export const activityLogListQuerySchema = z.strictObject({
  ...paginationFields,
  entityType: z.string().trim().max(40).optional(),
  entityId: z.string().trim().max(64).optional(),
  action: z.string().trim().max(80).optional(),
  actorId: z.coerce.number().int().positive().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const activityLogActorSchema = z.object({
  id: z.number().int(),
  email: z.string(),
  fullName: z.string(),
});

export const activityLogDtoSchema = z.object({
  id: z.number().int(),
  actorId: z.number().int().nullable(),
  actor: activityLogActorSchema.nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  createdAt: z.string(),
});

export const activityLogListResponseSchema = z.object({
  data: z.array(activityLogDtoSchema),
  meta: paginationMetaSchema,
});

export type ActivityLogListQuery = z.infer<typeof activityLogListQuerySchema>;
export type ActivityLogDto = z.infer<typeof activityLogDtoSchema>;
