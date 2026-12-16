import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./user.controller";
import { userCreateSchema, userListQuerySchema, userUpdateSchema } from "./user.schema";

export const userRouter = Router();

// User administration is strictly limited to ADMIN.
userRouter.use(authenticate, authorize(RoleName.ADMIN));

userRouter.get(
  "/",
  validate({ query: userListQuerySchema }),
  asyncHandler(controller.listUsers),
);

userRouter.post(
  "/",
  validate({ body: userCreateSchema }),
  asyncHandler(controller.createUser),
);

userRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getUser),
);

userRouter.patch(
  "/:id",
  validate({ params: idParamSchema, body: userUpdateSchema }),
  asyncHandler(controller.updateUser),
);
