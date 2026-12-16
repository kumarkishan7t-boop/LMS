import { rateLimit } from "express-rate-limit";
import type { ErrorResponse } from "../common/errors";
import { env } from "../config/env";

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  // Automated test runs perform many deliberate failed logins.
  skip: () => env.NODE_ENV === "test",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, res) => {
    const body: ErrorResponse = {
      statusCode: 429,
      code: "RATE_LIMITED",
      message: "Too many login attempts. Please try again in 15 minutes.",
    };
    res.status(429).json(body);
  },
});
