import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";
import { nullableEmailSchema, optionalEmailSchema } from "../../common/validation";

export const customerListQuerySchema = z.strictObject({
  ...paginationFields,
  search: z.string().trim().max(100).optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export const customerCreateSchema = z.strictObject({
  name: z.string().trim().min(1, "Customer name is required").max(200),
  contactName: z.string().trim().max(150).optional(),
  email: optionalEmailSchema,
  phone: z.string().trim().max(50).optional(),
  address: z.string().trim().max(2000).optional(),
  isActive: z.boolean().optional(),
});

export const customerUpdateSchema = z.strictObject({
  name: z.string().trim().min(1, "Customer name is required").max(200).optional(),
  contactName: z.string().trim().max(150).nullable().optional(),
  email: nullableEmailSchema,
  phone: z.string().trim().max(50).nullable().optional(),
  address: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const customerDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  contactName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const customerListResponseSchema = z.object({
  data: z.array(customerDtoSchema),
  meta: paginationMetaSchema,
});

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;
export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;
export type CustomerDto = z.infer<typeof customerDtoSchema>;
