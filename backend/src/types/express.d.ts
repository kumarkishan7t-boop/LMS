import type { RoleName } from "@prisma/client";

export type AuthUser = {
  id: number;
  email: string;
  fullName: string;
  role: RoleName;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthUser;
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}

export {};
