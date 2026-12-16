import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./activity-log.controller";
import { activityLogListQuerySchema } from "./activity-log.schema";

export const activityLogRouter = Router();

// Audit history is administrative and read-only.
activityLogRouter.use(authenticate, authorize(RoleName.ADMIN));

activityLogRouter.get(
  "/",
  validate({ query: activityLogListQuerySchema }),
  asyncHandler(controller.listActivityLogs),
);
