import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";
import { decimalValueSchema } from "../../common/validation";

export const testDataTypeSchema = z.enum(["NUMERIC", "TEXT", "QUALITATIVE"]);

function toMicros(value: string | number): bigint {
  const text = String(value).trim();
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [integerPart = "0", fractionPart = ""] = unsigned.split(".");
  const micros =
    BigInt(integerPart || "0") * 1_000_000n +
    BigInt((fractionPart + "000000").slice(0, 6));
  return negative ? -micros : micros;
}

export const testParameterInputSchema = z
  .strictObject({
    name: z.string().trim().min(1, "Parameter name is required").max(150),
    unit: z.union([z.literal(""), z.string().trim().max(30)]).optional(),
    dataType: testDataTypeSchema,
    minValue: decimalValueSchema.optional(),
    maxValue: decimalValueSchema.optional(),
    options: z
      .array(z.string().trim().min(1, "Options cannot be blank").max(100))
      .max(50, "A parameter cannot have more than 50 options")
      .optional(),
    sortOrder: z.number().int().min(0).max(9999).optional(),
  })
  .superRefine((parameter, ctx) => {
    const hasMin =
      parameter.minValue !== undefined && String(parameter.minValue).trim() !== "";
    const hasMax =
      parameter.maxValue !== undefined && String(parameter.maxValue).trim() !== "";
    const options = parameter.options ?? [];

    if (parameter.dataType === "NUMERIC") {
      if (!hasMin) {
        ctx.addIssue({
          code: "custom",
          path: ["minValue"],
          message: "Numeric parameters require a minimum value",
        });
      }
      if (!hasMax) {
        ctx.addIssue({
          code: "custom",
          path: ["maxValue"],
          message: "Numeric parameters require a maximum value",
        });
      }
      if (
        hasMin &&
        hasMax &&
        toMicros(parameter.minValue as string | number) >
          toMicros(parameter.maxValue as string | number)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["maxValue"],
          message: "Maximum value must be greater than or equal to minimum value",
        });
      }
      if (options.length > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Numeric parameters cannot define options",
        });
      }
      return;
    }

    if (hasMin) {
      ctx.addIssue({
        code: "custom",
        path: ["minValue"],
        message: "Only numeric parameters can define a minimum value",
      });
    }
    if (hasMax) {
      ctx.addIssue({
        code: "custom",
        path: ["maxValue"],
        message: "Only numeric parameters can define a maximum value",
      });
    }

    if (parameter.dataType === "QUALITATIVE") {
      if (options.length < 2) {
        ctx.addIssue({
          code: "custom",
          path: ["options"],
          message: "Qualitative parameters require at least two options",
        });
      }
      const seen = new Set<string>();
      options.forEach((option, index) => {
        const key = option.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: ["options", index],
            message: "Duplicate option",
          });
        }
        seen.add(key);
      });
    } else if (options.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Text parameters cannot define options",
      });
    }
  });

export const parameterListSchema = z
  .array(testParameterInputSchema)
  .min(1, "At least one parameter is required")
  .max(100, "A test definition cannot have more than 100 parameters")
  .superRefine((parameters, ctx) => {
    const seen = new Map<string, number>();
    parameters.forEach((parameter, index) => {
      const key = parameter.name.trim().toLowerCase();
      const firstIndex = seen.get(key);
      if (firstIndex !== undefined) {
        ctx.addIssue({
          code: "custom",
          path: [index, "name"],
          message: `Duplicate parameter name (first defined at index ${firstIndex})`,
        });
      } else {
        seen.set(key, index);
      }
    });
  });

export const testDefinitionListQuerySchema = z.strictObject({
  ...paginationFields,
  search: z.string().trim().max(100).optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export const testDefinitionCreateSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z0-9][A-Z0-9_-]{1,39}$/,
      "Code must be 2-40 characters using letters, numbers, hyphens or underscores",
    ),
  name: z.string().trim().min(1, "Test name is required").max(200),
  description: z.string().trim().max(4000).optional(),
  method: z.string().trim().max(200).optional(),
  parameters: parameterListSchema,
});

export const testDefinitionUpdateSchema = z.strictObject({
  name: z.string().trim().min(1, "Test name is required").max(200).optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  method: z.string().trim().max(200).nullable().optional(),
  isActive: z.boolean().optional(),
  parameters: parameterListSchema.optional(),
});

export const testParameterDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  unit: z.string().nullable(),
  dataType: testDataTypeSchema,
  minValue: z.string().nullable(),
  maxValue: z.string().nullable(),
  options: z.array(z.string()).nullable(),
  sortOrder: z.number().int(),
});

export const testDefinitionDtoSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  method: z.string().nullable(),
  isActive: z.boolean(),
  deactivatedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  parameters: z.array(testParameterDtoSchema),
});

export const testDefinitionListResponseSchema = z.object({
  data: z.array(testDefinitionDtoSchema),
  meta: paginationMetaSchema,
});

export type TestDefinitionListQuery = z.infer<typeof testDefinitionListQuerySchema>;
export type TestDefinitionCreateInput = z.infer<typeof testDefinitionCreateSchema>;
export type TestDefinitionUpdateInput = z.infer<typeof testDefinitionUpdateSchema>;
export type TestParameterInput = z.infer<typeof testParameterInputSchema>;
export type TestDefinitionDto = z.infer<typeof testDefinitionDtoSchema>;
