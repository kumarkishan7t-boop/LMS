import type { RoleName } from "@prisma/client";
import type { RequestHandler } from "express";
import { ForbiddenError, UnauthenticatedError } from "../common/errors";

/** Role checks are always enforced by the API, never only by the UI. */
export function authorize(...roles: RoleName[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthenticatedError());
      return;
    }

    if (!roles.includes(req.auth.role)) {
      next(
        new ForbiddenError(
          "Your role is not permitted to perform this action",
        ),
      );
      return;
    }

    next();
  };
}
