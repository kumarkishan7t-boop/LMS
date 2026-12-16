import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";

// Validation helpers moved to service; schema just does basic presence/range checks
export const attachmentUploadSchema = z
  .strictObject({
    originalName: z.string().trim().min(1, "Original name is required").max(255),
    mimeType: z.string().trim().min(1, "MIME type is required").max(100),
    sizeBytes: z.coerce.number().int().positive("Size must be positive"),
    // buffer is provided by multer middleware, not validated via Zod here
  })
  .refine(
    (data) => data.sizeBytes <= 10 * 1024 * 1024,
    {
      message: "File size must not exceed 10 MB",
      path: ["sizeBytes"],
    }
  );

export const attachmentListQuerySchema = z
  .strictObject({
    ...paginationFields,
    search: z.string().trim().max(100).optional(),
  });
