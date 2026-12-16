import { z } from "zod";

export const loginSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required")
    .max(191)
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(200, "Password is too long"),
});

export const roleSchema = z.enum([
  "ADMIN",
  "LAB_STAFF",
  "ANALYST",
  "REVIEWER",
]);

export const authUserSchema = z.object({
  id: z.number().int().positive(),
  email: z.string().email(),
  fullName: z.string(),
  role: roleSchema,
});

export const authResponseSchema = z.object({
  accessToken: z.string(),
  expiresAt: z.string(),
  user: authUserSchema,
});

export const meResponseSchema = z.object({
  user: authUserSchema,
});

export type LoginInput = z.infer<typeof loginSchema>;
export type AuthUserDto = z.infer<typeof authUserSchema>;
