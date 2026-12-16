import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./review.controller";
import { reviewSubmitSchema } from "./review.schema";

export const reviewRouter = Router();

reviewRouter.use(authenticate);

// Only REVIEWER decides on submitted results; never their own submission.
reviewRouter.post(
  "/:id/review",
  authorize(RoleName.REVIEWER),
  validate({ params: idParamSchema, body: reviewSubmitSchema }),
  asyncHandler(controller.reviewTest),
);
