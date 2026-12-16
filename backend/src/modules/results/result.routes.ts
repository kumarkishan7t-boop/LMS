import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./result.controller";
import {
  resultListQuerySchema,
  resultSaveSchema,
  resultSubmitSchema,
} from "./result.schema";

export const resultRouter = Router();

resultRouter.use(authenticate);

// Reads are role-scoped inside the service: analysts only see their own
// assigned tests; ADMIN, LAB_STAFF and REVIEWER can read all tests.
resultRouter.get(
  "/",
  validate({ query: resultListQuerySchema }),
  asyncHandler(controller.listTests),
);

resultRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getTest),
);

// Only the assigned ANALYST enters drafts and submits results.
resultRouter.put(
  "/:id/result",
  authorize(RoleName.ANALYST),
  validate({ params: idParamSchema, body: resultSaveSchema }),
  asyncHandler(controller.saveDraft),
);

resultRouter.post(
  "/:id/submit",
  authorize(RoleName.ANALYST),
  validate({ params: idParamSchema, body: resultSubmitSchema }),
  asyncHandler(controller.submitResult),
);
