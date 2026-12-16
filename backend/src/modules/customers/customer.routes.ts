import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./customer.controller";
import {
  customerCreateSchema,
  customerListQuerySchema,
  customerUpdateSchema,
} from "./customer.schema";

export const customerRouter = Router();

customerRouter.use(authenticate);

// Any signed-in role can read customers; only ADMIN and LAB_STAFF maintain them.
customerRouter.get(
  "/",
  validate({ query: customerListQuerySchema }),
  asyncHandler(controller.listCustomers),
);

customerRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getCustomer),
);

customerRouter.post(
  "/",
  authorize(RoleName.ADMIN, RoleName.LAB_STAFF),
  validate({ body: customerCreateSchema }),
  asyncHandler(controller.createCustomer),
);

customerRouter.patch(
  "/:id",
  authorize(RoleName.ADMIN, RoleName.LAB_STAFF),
  validate({ params: idParamSchema, body: customerUpdateSchema }),
  asyncHandler(controller.updateCustomer),
);
