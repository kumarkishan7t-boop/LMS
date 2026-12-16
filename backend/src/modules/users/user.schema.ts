import { z } from "zod";
import { paginationFields, paginationMetaSchema } from "../../common/pagination";
import { roleSchema } from "../auth/auth.schema";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(200, "Password is too long")
  .regex(/[A-Za-z]/, "Password must contain at least one letter")
  .regex(/\d/, "Password must contain at least one number");

export const userListQuerySchema = z.strictObject({
  ...paginationFields,
  search: z.string().trim().max(100).optional(),
  role: roleSchema.optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export const userCreateSchema = z.strictObject({
  email: z.string().trim().toLowerCase().min(1).max(191).email("Enter a valid email address"),
  fullName: z.string().trim().min(1, "Full name is required").max(150),
  password: passwordSchema,
  role: roleSchema,
  isActive: z.boolean().optional(),
});

export const userUpdateSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(191)
    .email("Enter a valid email address")
    .optional(),
  fullName: z.string().trim().min(1).max(150).optional(),
  password: passwordSchema.optional(),
  role: roleSchema.optional(),
  isActive: z.boolean().optional(),
});

export const userDtoSchema = z.object({
  id: z.number().int(),
  email: z.string(),
  fullName: z.string(),
  role: roleSchema,
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const userListResponseSchema = z.object({
  data: z.array(userDtoSchema),
  meta: paginationMetaSchema,
});

export type UserListQuery = z.infer<typeof userListQuerySchema>;
export type UserCreateInput = z.infer<typeof userCreateSchema>;
export type UserUpdateInput = z.infer<typeof userUpdateSchema>;
export type UserDto = z.infer<typeof userDtoSchema>;
