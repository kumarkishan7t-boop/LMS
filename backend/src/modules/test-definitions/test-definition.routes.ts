import { RoleName } from "@prisma/client";
import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { idParamSchema } from "../../common/pagination";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import * as controller from "./test-definition.controller";
import {
  testDefinitionCreateSchema,
  testDefinitionListQuerySchema,
  testDefinitionUpdateSchema,
} from "./test-definition.schema";

export const testDefinitionRouter = Router();

testDefinitionRouter.use(authenticate);

// Definitions drive test assignment, so any signed-in role can read them.
// Only ADMIN can create or change them (definitions are never deleted).
testDefinitionRouter.get(
  "/",
  validate({ query: testDefinitionListQuerySchema }),
  asyncHandler(controller.listTestDefinitions),
);

testDefinitionRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  asyncHandler(controller.getTestDefinition),
);

testDefinitionRouter.post(
  "/",
  authorize(RoleName.ADMIN),
  validate({ body: testDefinitionCreateSchema }),
  asyncHandler(controller.createTestDefinition),
);

testDefinitionRouter.patch(
  "/:id",
  authorize(RoleName.ADMIN),
  validate({ params: idParamSchema, body: testDefinitionUpdateSchema }),
  asyncHandler(controller.updateTestDefinition),
);
