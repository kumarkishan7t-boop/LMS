import { RoleName } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./sample.controller";
import {
  sampleAssignTestsSchema,
  sampleAssignmentSchema,
  sampleBulkAssignmentSchema,
  sampleCreateSchema,
  sampleListQuerySchema,
  sampleUpdateSchema,
} from "./sample.schema";

export const sampleRouter = Router();

sampleRouter.use(authenticate);

// Reads are available to every role, scoped per role inside the service
// (staff see their assigned samples, analysts their tests, reviewers their
// assigned samples plus the unassigned pool).
sampleRouter.get(
  "/",
  validate({ query: sampleListQuerySchema }),
  asyncHandler(controller.listSamples),
);

// Human-friendly lookup: /api/samples/by-code/LAB-2026-000001
sampleRouter.get(
  "/by-code/:code",
  validate({
    params: z.object({
      code: z.string().trim().min(1).max(40),
    }),
  }),
  asyncHandler(controller.getSampleByCode),
);

sampleRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getSample),
);

// Only LAB_STAFF registers samples and edits them (while REGISTERED).
sampleRouter.post(
  "/",
  authorize(RoleName.LAB_STAFF),
  validate({ body: sampleCreateSchema }),
  asyncHandler(controller.createSample),
);

sampleRouter.patch(
  "/:id",
  authorize(RoleName.LAB_STAFF),
  validate({ params: idParamSchema, body: sampleUpdateSchema }),
  asyncHandler(controller.updateSample),
);

// Only ADMIN assigns staff, reviewers and tests/analysts.
sampleRouter.post(
  "/bulk-assignment",
  authorize(RoleName.ADMIN),
  validate({ body: sampleBulkAssignmentSchema }),
  asyncHandler(controller.bulkAssignSamples),
);

sampleRouter.patch(
  "/:id/assignment",
  authorize(RoleName.ADMIN),
  validate({ params: idParamSchema, body: sampleAssignmentSchema }),
  asyncHandler(controller.assignSample),
);

sampleRouter.post(
  "/:id/tests",
  authorize(RoleName.ADMIN),
  validate({ params: idParamSchema, body: sampleAssignTestsSchema }),
  asyncHandler(controller.assignTests),
);
