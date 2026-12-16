import { Router } from "express";
import { asyncHandler } from "../../common/async-handler";
import { authenticate } from "../../middleware/authenticate";
import { loginRateLimiter } from "../../middleware/rate-limit";
import { requireTrustedOrigin } from "../../middleware/trusted-origin";
import { validate } from "../../middleware/validate";
import * as controller from "./auth.controller";
import { loginSchema } from "./auth.schema";

export const authRouter = Router();

authRouter.post(
  "/login",
  requireTrustedOrigin,
  loginRateLimiter,
  validate({ body: loginSchema }),
  asyncHandler(controller.login),
);

authRouter.post(
  "/refresh",
  requireTrustedOrigin,
  asyncHandler(controller.refresh),
);

authRouter.post(
  "/logout",
  requireTrustedOrigin,
  asyncHandler(controller.logout),
);

authRouter.get("/me", authenticate, asyncHandler(controller.me));
