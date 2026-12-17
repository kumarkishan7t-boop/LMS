import { z } from "zod";
import { parseDateOnly, utcToday } from "../../common/dates";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";

export const sampleStatusSchema = z.enum([
  "REGISTERED",
  "TESTS_ASSIGNED",
  "IN_TESTING",
  "UNDER_REVIEW",
  "APPROVED",
  "REPORT_GENERATED",
]);

export const samplePrioritySchema = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);

export const sampleTestStatusSchema = z.enum([
  "ASSIGNED",
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "CORRECTION_REQUESTED",
]);

export const dateOnlySchema = z
  .string()
  .trim()
  .refine((value) => parseDateOnly(value) !== null, {
    message: "Use DD/MM/YYYY (for example 17/12/2026)",
  });

export const notFutureDateOnlySchema = dateOnlySchema.superRefine((value, ctx) => {
  const parsed = parseDateOnly(value);
  const today = parseDateOnly(utcToday());
  if (parsed && today && parsed.getTime() > today.getTime()) {
    ctx.addIssue({
      code: "custom",
      message: "Date cannot be in the future (UTC)",
    });
  }
});

/** Positive quantity with up to 3 decimal places, as a string or number. */
export const quantitySchema = z
  .union([z.string(), z.number().finite()])
  .refine(
    (value) => {
      const text = String(value).trim();
      return (
        /^\d{1,9}(\.\d{1,3})?$/.test(text) && Number(text) > 0
      );
    },
    {
      message:
        "Quantity must be a positive number with up to 3 decimal places",
    },
  );

export const sampleCreateSchema = z
  .strictObject({
    name: z.string().trim().min(1, "Sample name is required").max(200),
    description: z.string().trim().max(4000).optional(),
    customerId: z.number().int().positive("Select a customer"),
    customerSampleRef: z.string().trim().max(100).optional(),
    collectionDate: notFutureDateOnlySchema,
    receivedDate: notFutureDateOnlySchema,
    sampleType: z.string().trim().min(1, "Sample type is required").max(100),
    quantity: quantitySchema,
    unit: z.string().trim().min(1, "Unit is required").max(30),
    condition: z.string().trim().max(100).optional(),
    priority: samplePrioritySchema.optional(),
    remarks: z.string().trim().max(4000).optional(),
  })
  .refine(
    (sample) => {
      const collection = parseDateOnly(sample.collectionDate);
      const received = parseDateOnly(sample.receivedDate);
      return !collection || !received || collection.getTime() <= received.getTime();
    },
    {
      path: ["receivedDate"],
      message: "Received date must be on or after collection date",
    },
  );

export const sampleUpdateSchema = z
  .strictObject({
    version: z.number().int().positive(),
    name: z.string().trim().min(1, "Sample name is required").max(200).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    customerId: z.number().int().positive().optional(),
    customerSampleRef: z.string().trim().max(100).nullable().optional(),
    collectionDate: notFutureDateOnlySchema.optional(),
    receivedDate: notFutureDateOnlySchema.optional(),
    sampleType: z.string().trim().min(1, "Sample type is required").max(100).optional(),
    quantity: quantitySchema.optional(),
    unit: z.string().trim().min(1, "Unit is required").max(30).optional(),
    condition: z.string().trim().max(100).nullable().optional(),
    priority: samplePrioritySchema.optional(),
    remarks: z.string().trim().max(4000).nullable().optional(),
  })
  .refine(
    (sample) => {
      if (!sample.collectionDate || !sample.receivedDate) return true;
      const collection = parseDateOnly(sample.collectionDate);
      const received = parseDateOnly(sample.receivedDate);
      return !collection || !received || collection.getTime() <= received.getTime();
    },
    {
      path: ["receivedDate"],
      message: "Received date must be on or after collection date",
    },
  );

export const sampleTestAssignmentSchema = z.strictObject({
  testDefinitionId: z.number().int().positive(),
  analystId: z.number().int().positive(),
});

export const sampleAssignTestsSchema = z.strictObject({
  version: z.number().int().positive(),
  tests: z
    .array(sampleTestAssignmentSchema)
    .min(1, "At least one test must be assigned")
    .max(50, "At most 50 tests can be assigned at once")
    .superRefine((tests, ctx) => {
      const seen = new Map<number, number>();
      tests.forEach((test, index) => {
        const firstIndex = seen.get(test.testDefinitionId);
        if (firstIndex !== undefined) {
          ctx.addIssue({
            code: "custom",
            path: [index, "testDefinitionId"],
            message: `Duplicate test definition (first listed at index ${firstIndex})`,
          });
        } else {
          seen.set(test.testDefinitionId, index);
        }
      });
    }),
});

export const sampleAssignmentSchema = z
  .strictObject({
    version: z.number().int().positive(),
    staffId: z.number().int().positive().nullable().optional(),
    reviewerId: z.number().int().positive().nullable().optional(),
  })
  .refine(
    (input) => input.staffId !== undefined || input.reviewerId !== undefined,
    { message: "Provide a staff member and/or a reviewer to assign" },
  );

export const sampleBulkAssignmentSchema = z
  .strictObject({
    sampleIds: z
      .array(z.number().int().positive())
      .min(1, "Select at least one sample")
      .max(200, "At most 200 samples can be assigned at once"),
    staffId: z.number().int().positive().nullable().optional(),
    reviewerId: z.number().int().positive().nullable().optional(),
  })
  .refine(
    (input) => input.staffId !== undefined || input.reviewerId !== undefined,
    { message: "Provide a staff member and/or a reviewer to assign" },
  )
  .refine(
    (input) => new Set(input.sampleIds).size === input.sampleIds.length,
    { path: ["sampleIds"], message: "Duplicate sample ids are not allowed" },
  );

export const sampleListQuerySchema = z
  .strictObject({
    ...paginationFields,
    search: z.string().trim().max(100).optional(),
    status: sampleStatusSchema.optional(),
    priority: samplePrioritySchema.optional(),
    customerId: z.coerce.number().int().positive().optional(),
    staffId: z.coerce.number().int().positive().optional(),
    reviewerId: z.coerce.number().int().positive().optional(),
    registeredFrom: dateOnlySchema.optional(),
    registeredTo: dateOnlySchema.optional(),
  })
  .refine(
    (query) => {
      if (!query.registeredFrom || !query.registeredTo) return true;
      const from = parseDateOnly(query.registeredFrom);
      const to = parseDateOnly(query.registeredTo);
      return !from || !to || from.getTime() <= to.getTime();
    },
    {
      path: ["registeredTo"],
      message: "registeredTo must be on or after registeredFrom",
    },
  );

export const snapshotParameterSchema = z.object({
  name: z.string(),
  unit: z.string().nullable(),
  dataType: z.enum(["NUMERIC", "TEXT", "QUALITATIVE"]),
  minValue: z.string().nullable(),
  maxValue: z.string().nullable(),
  options: z.array(z.string()).nullable(),
  sortOrder: z.number().int(),
});

export const userReferenceSchema = z.object({
  id: z.number().int(),
  fullName: z.string(),
});

export const customerReferenceSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});

export const sampleTestDtoSchema = z.object({
  id: z.number().int(),
  status: sampleTestStatusSchema,
  version: z.number().int(),
  testDefinitionId: z.number().int(),
  snapshotCode: z.string(),
  snapshotName: z.string(),
  snapshotMethod: z.string().nullable(),
  parameterSnapshot: z.array(snapshotParameterSchema),
  analyst: z.object({
    id: z.number().int(),
    fullName: z.string(),
    email: z.string(),
  }),
  assignedBy: userReferenceSchema,
  assignedAt: z.string(),
  submittedAt: z.string().nullable(),
  decidedAt: z.string().nullable(),
  supersedesId: z.number().int().nullable(),
  supersededAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const sampleDtoSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  customer: customerReferenceSchema,
  customerSampleRef: z.string().nullable(),
  collectionDate: z.string(),
  receivedDate: z.string(),
  sampleType: z.string(),
  quantity: z.string(),
  unit: z.string(),
  condition: z.string().nullable(),
  priority: samplePrioritySchema,
  remarks: z.string().nullable(),
  status: sampleStatusSchema,
  version: z.number().int(),
  registeredAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  createdBy: userReferenceSchema,
  staff: userReferenceSchema.nullable(),
  reviewer: userReferenceSchema.nullable(),
});

export const sampleDetailDtoSchema = sampleDtoSchema.extend({
  tests: z.array(sampleTestDtoSchema),
});

export const sampleListResponseSchema = z.object({
  data: z.array(sampleDtoSchema),
  meta: paginationMetaSchema,
});

export type SampleCreateInput = z.infer<typeof sampleCreateSchema>;
export type SampleUpdateInput = z.infer<typeof sampleUpdateSchema>;
export type SampleAssignTestsInput = z.infer<typeof sampleAssignTestsSchema>;
export type SampleAssignmentInput = z.infer<typeof sampleAssignmentSchema>;
export type SampleBulkAssignmentInput = z.infer<typeof sampleBulkAssignmentSchema>;
export type SampleListQuery = z.infer<typeof sampleListQuerySchema>;
export type SnapshotParameter = z.infer<typeof snapshotParameterSchema>;
export type SampleDto = z.infer<typeof sampleDtoSchema>;
export type SampleTestDto = z.infer<typeof sampleTestDtoSchema>;
export type SampleDetailDto = z.infer<typeof sampleDetailDtoSchema>;
