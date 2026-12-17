import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";
import {
  sampleStatusSchema,
  sampleTestDtoSchema,
  sampleTestStatusSchema,
  userReferenceSchema,
} from "../samples/sample.schema";

export const resultValueInputSchema = z.strictObject({
  parameterName: z
    .string()
    .trim()
    .min(1, "Parameter name is required")
    .max(150),
  value: z.union([z.string().max(1000), z.number().finite()]),
});

export const resultSaveSchema = z.strictObject({
  version: z.number().int().positive(),
  observations: z.string().trim().max(4000).nullable().optional(),
  values: z
    .array(resultValueInputSchema)
    .max(100, "At most 100 values can be saved at once")
    .superRefine((values, ctx) => {
      const seen = new Set<string>();
      values.forEach((entry, index) => {
        const key = entry.parameterName.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "parameterName"],
            message: `Duplicate parameter: ${entry.parameterName}`,
          });
        } else {
          seen.add(key);
        }
      });
    }),
});

export const resultSubmitSchema = z.strictObject({
  version: z.number().int().positive(),
});

export const resultListQuerySchema = z.strictObject({
  ...paginationFields,
  status: sampleTestStatusSchema.optional(),
  sampleId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
});

export const resultValueDtoSchema = z.object({
  id: z.number().int(),
  parameterName: z.string(),
  unit: z.string().nullable(),
  dataType: z.enum(["NUMERIC", "TEXT", "QUALITATIVE"]),
  minValue: z.string().nullable(),
  maxValue: z.string().nullable(),
  valueText: z.string(),
  valueNumeric: z.string().nullable(),
  isOutOfSpec: z.boolean(),
  sortOrder: z.number().int(),
});

export const testResultDtoSchema = z.object({
  id: z.number().int(),
  sampleTestId: z.number().int(),
  observations: z.string().nullable(),
  version: z.number().int(),
  enteredBy: userReferenceSchema,
  values: z.array(resultValueDtoSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const reviewDecisionSchema = z.enum([
  "APPROVED",
  "REJECTED",
  "CORRECTION_REQUESTED",
]);

export const resultRevisionDtoSchema = z.object({
  id: z.number().int(),
  revisionNumber: z.number().int(),
  decision: reviewDecisionSchema.nullable(),
  comment: z.string().nullable(),
  submittedBy: userReferenceSchema,
  submittedAt: z.string(),
  reviewer: userReferenceSchema.nullable(),
  decidedAt: z.string().nullable(),
  snapshot: z.unknown(),
});

export const sampleReferenceSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  status: sampleStatusSchema,
});

export const sampleTestDetailDtoSchema = sampleTestDtoSchema.extend({
  sample: sampleReferenceSchema,
  result: testResultDtoSchema.nullable(),
  revisions: z.array(resultRevisionDtoSchema),
});

export const sampleTestListItemDtoSchema = sampleTestDtoSchema.extend({
  sample: sampleReferenceSchema,
  hasResult: z.boolean(),
  outOfSpecCount: z.number().int(),
});

export const sampleTestListResponseSchema = z.object({
  data: z.array(sampleTestListItemDtoSchema),
  meta: paginationMetaSchema,
});

export type ResultSaveInput = z.infer<typeof resultSaveSchema>;
export type ResultSubmitInput = z.infer<typeof resultSubmitSchema>;
export type ResultListQuery = z.infer<typeof resultListQuerySchema>;
export type TestResultDto = z.infer<typeof testResultDtoSchema>;
export type SampleTestDetailDto = z.infer<typeof sampleTestDetailDtoSchema>;
export type SampleTestListItemDto = z.infer<
  typeof sampleTestListItemDtoSchema
>;
