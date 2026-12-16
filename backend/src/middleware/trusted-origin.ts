import type { RequestHandler } from "express";
import { env } from "../config/env";
import { ForbiddenError } from "../common/errors";

/**
 * Cookie-authenticated endpoints are also protected against cross-site
 * requests. Requests without an Origin header (curl, server-to-server) pass.
 */
export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (origin && origin !== env.WEB_ORIGIN) {
    next(new ForbiddenError("The request origin is not allowed"));
    return;
  }
  next();
};
