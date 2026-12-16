import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { openApiDocument } from "./docs/openapi";
import { activityLogRouter } from "./modules/activity-logs/activity-log.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { customerRouter } from "./modules/customers/customer.routes";
import { resultRouter } from "./modules/results/result.routes";
import { reviewRouter } from "./modules/reviews/review.routes";
import { sampleRouter } from "./modules/samples/sample.routes";
import { testDefinitionRouter } from "./modules/test-definitions/test-definition.routes";
import { userRouter } from "./modules/users/user.routes";
import { attachmentRouter } from "./modules/attachments/attachment.routes";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (env.TRUST_PROXY > 0) {
    app.set("trust proxy", env.TRUST_PROXY);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:"],
          connectSrc: ["'self'"],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "lims-api",
      time: new Date().toISOString(),
    });
  });

  app.get("/api/docs.json", (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: "LIMS API Docs",
      swaggerOptions: { persistAuthorization: true },
    }),
  );

  app.use("/api/auth", authRouter);
  app.use("/api/users", userRouter);
  app.use("/api/customers", customerRouter);
  app.use("/api/test-definitions", testDefinitionRouter);
  app.use("/api/activity-logs", activityLogRouter);
  app.use("/api/samples", sampleRouter);
  app.use("/api/sample-tests", resultRouter);
  app.use("/api/sample-tests", reviewRouter);
  app.use("/api/sample-tests", attachmentRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
