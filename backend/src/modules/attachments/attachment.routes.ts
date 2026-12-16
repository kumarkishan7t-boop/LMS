import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { z } from "zod";
import { idParamSchema } from "../../common/pagination";
import { RoleName } from "@prisma/client";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { attachmentUploadSchema } from "./attachment.schema";
import * as controller from "./attachment.controller";

// Attachment params schema
const sampleTestIdParamSchema = z.object({ sampleTestId: z.coerce.number().int().positive() });
const attachmentIdParamSchema = z.object({ attachmentId: z.coerce.number().int().positive() });
const storedNameParamSchema = z.object({ storedName: z.string() });

// Attachments are scoped to a sample test: POST /api/sample-tests/{sampleTestId}/attachments
// and GET /api/sample-tests/{sampleTestId}/attachments, DELETE /api/attachments/{attachmentId}

export const attachmentRouter = Router();

// Require authentication for all attachment operations
attachmentRouter.use(authenticate);

// Any signed-in user can list attachments for a sample test they can read
attachmentRouter.get(
  "/:sampleTestId",
  validate({ params: sampleTestIdParamSchema, query: z.object({ search: z.string().trim().max(100).optional() }) }),
  asyncHandler(controller.listAttachments),
);

// Only the uploader, LAB_STAFF, REVIEWER, or ADMIN can upload
attachmentRouter.post(
  "/:sampleTestId",
  authorize(RoleName.ANALYST, RoleName.LAB_STAFF, RoleName.REVIEWER, RoleName.ADMIN),
  validate({ params: sampleTestIdParamSchema, body: attachmentUploadSchema }),
  asyncHandler(controller.uploadAttachment),
);

// Only the uploader, LAB_STAFF, REVIEWER, or ADMIN can delete
attachmentRouter.delete(
  "/:attachmentId",
  authorize(RoleName.ANALYST, RoleName.LAB_STAFF, RoleName.REVIEWER, RoleName.ADMIN),
  validate({ params: attachmentIdParamSchema }),
  asyncHandler(controller.removeAttachment),
);

// Download is open to any authenticated user who can read the test
attachmentRouter.get(
  "/download/:storedName",
  authenticate,
  validate({ params: storedNameParamSchema }),
  asyncHandler(controller.downloadAttachment),
);
