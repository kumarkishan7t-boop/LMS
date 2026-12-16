import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./sample.controller";
import {
  sampleAssignTestsSchema,
  sampleCreateSchema,
  sampleListQuerySchema,
  sampleUpdateSchema,
} from "./sample.schema";

export const sampleRouter = Router();

sampleRouter.use(authenticate);

// Reads are available to every role, scoped per role inside the service
// (analysts only see samples that have tests assigned to them).
sampleRouter.get(
  "/",
  validate({ query: sampleListQuerySchema }),
  asyncHandler(controller.listSamples),
);

sampleRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getSample),
);

// Only LAB_STAFF registers samples, edits them (while REGISTERED) and assigns tests.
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

sampleRouter.post(
  "/:id/tests",
  authorize(RoleName.LAB_STAFF),
  validate({ params: idParamSchema, body: sampleAssignTestsSchema }),
  asyncHandler(controller.assignTests),
);
