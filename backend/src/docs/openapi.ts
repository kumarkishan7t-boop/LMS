import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import { env } from "../config/env";
import {
  authResponseSchema,
  loginSchema,
  meResponseSchema,
} from "../modules/auth/auth.schema";
import { activityLogListQuerySchema, activityLogListResponseSchema } from "../modules/activity-logs/activity-log.schema";
import {
  customerCreateSchema,
  customerDtoSchema,
  customerListQuerySchema,
  customerListResponseSchema,
  customerUpdateSchema,
} from "../modules/customers/customer.schema";
import { reviewSubmitSchema } from "../modules/reviews/review.schema";
import {
  resultListQuerySchema,
  resultSaveSchema,
  resultSubmitSchema,
  sampleTestDetailDtoSchema,
  sampleTestListResponseSchema,
} from "../modules/results/result.schema";
import {
  sampleAssignTestsSchema,
  sampleCreateSchema,
  sampleDetailDtoSchema,
  sampleListQuerySchema,
  sampleListResponseSchema,
  sampleUpdateSchema,
} from "../modules/samples/sample.schema";
import {
  testDefinitionCreateSchema,
  testDefinitionDtoSchema,
  testDefinitionListQuerySchema,
  testDefinitionListResponseSchema,
  testDefinitionUpdateSchema,
} from "../modules/test-definitions/test-definition.schema";
import {
  userCreateSchema,
  userDtoSchema,
  userListQuerySchema,
  userListResponseSchema,
  userUpdateSchema,
} from "../modules/users/user.schema";

const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

const errorSchema = z.object({
  statusCode: z.number().int(),
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

const healthSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("lims-api"),
  time: z.string().datetime(),
});

const errorResponses = {
  400: {
    description: "Validation or malformed request",
    content: { "application/json": { schema: errorSchema } },
  },
  401: {
    description: "Authentication required or credentials invalid",
    content: { "application/json": { schema: errorSchema } },
  },
  403: {
    description: "Role is not permitted",
    content: { "application/json": { schema: errorSchema } },
  },
  429: {
    description: "Login rate limit exceeded",
    content: { "application/json": { schema: errorSchema } },
  },
};

registry.registerPath({
  method: "get",
  path: "/api/health",
  tags: ["Health"],
  summary: "Service health check",
  responses: {
    200: {
      description: "API is running",
      content: { "application/json": { schema: healthSchema } },
    },
  },
});

registry.registerPath({
  method: "post",
  path: "/api/auth/login",
  tags: ["Auth"],
  summary: "Log in with email and password",
  description:
    "Returns a short-lived access token and sets a rotating refresh token in an httpOnly cookie.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: loginSchema } },
    },
  },
  responses: {
    200: {
      description: "Authenticated session",
      content: { "application/json": { schema: authResponseSchema } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate the refresh cookie and issue a new access token",
  responses: {
    200: {
      description: "Rotated session",
      content: { "application/json": { schema: authResponseSchema } },
    },
    ...errorResponses,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/auth/logout",
  tags: ["Auth"],
  summary: "Revoke the current refresh token and clear the cookie",
  responses: {
    204: { description: "Session revoked" },
  },
});

registry.registerPath({
  method: "get",
  path: "/api/auth/me",
  tags: ["Auth"],
  summary: "Return the authenticated user",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Current user",
      content: { "application/json": { schema: meResponseSchema } },
    },
    ...errorResponses,
  },
});

const idParamsSchema = z.object({ id: z.string().regex(/^[1-9]\d*$/) });

function json(schema: z.ZodType) {
  return { content: { "application/json": { schema } } };
}

function ok(description: string, schema: z.ZodType) {
  return { description, ...json(schema) };
}

function requestBody(schema: z.ZodType) {
  return { required: true, ...json(schema) };
}

const crudErrors = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
  404: {
    description: "Resource not found",
    content: { "application/json": { schema: errorSchema } },
  },
  409: {
    description: "Conflict with existing data or business rule",
    content: { "application/json": { schema: errorSchema } },
  },
};

const listErrors = {
  400: errorResponses[400],
  401: errorResponses[401],
  403: errorResponses[403],
};

const bearer = [{ bearerAuth: [] }];

registry.registerPath({
  method: "get",
  path: "/api/users",
  tags: ["Users"],
  summary: "List users (ADMIN)",
  security: bearer,
  request: { query: userListQuerySchema },
  responses: {
    200: ok("Paginated users", userListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/users",
  tags: ["Users"],
  summary: "Create a user (ADMIN)",
  security: bearer,
  request: { body: requestBody(userCreateSchema) },
  responses: {
    201: ok("User created", z.object({ data: userDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/users/{id}",
  tags: ["Users"],
  summary: "Get a user (ADMIN)",
  security: bearer,
  request: { params: idParamsSchema },
  responses: {
    200: ok("User", z.object({ data: userDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/users/{id}",
  tags: ["Users"],
  summary: "Update a user (ADMIN)",
  description:
    "Change email, name, role, active state or reset the password. Deactivating a user or changing the password revokes their refresh tokens. You cannot deactivate or change the role of your own account, or remove the last active administrator.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(userUpdateSchema) },
  responses: {
    200: ok("User updated", z.object({ data: userDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/customers",
  tags: ["Customers"],
  summary: "List customers",
  security: bearer,
  request: { query: customerListQuerySchema },
  responses: {
    200: ok("Paginated customers", customerListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/customers",
  tags: ["Customers"],
  summary: "Create a customer (ADMIN or LAB_STAFF)",
  security: bearer,
  request: { body: requestBody(customerCreateSchema) },
  responses: {
    201: ok("Customer created", z.object({ data: customerDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/customers/{id}",
  tags: ["Customers"],
  summary: "Get a customer",
  security: bearer,
  request: { params: idParamsSchema },
  responses: {
    200: ok("Customer", z.object({ data: customerDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/customers/{id}",
  tags: ["Customers"],
  summary: "Update or deactivate a customer (ADMIN or LAB_STAFF)",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(customerUpdateSchema) },
  responses: {
    200: ok("Customer updated", z.object({ data: customerDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/test-definitions",
  tags: ["Test definitions"],
  summary: "List test definitions with parameters",
  security: bearer,
  request: { query: testDefinitionListQuerySchema },
  responses: {
    200: ok("Paginated test definitions", testDefinitionListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/test-definitions",
  tags: ["Test definitions"],
  summary: "Create a test definition (ADMIN)",
  description:
    "Numeric parameters require minValue and maxValue (min <= max) with up to 6 decimal places. Text parameters cannot define min/max. Parameter names must be unique within the definition.",
  security: bearer,
  request: { body: requestBody(testDefinitionCreateSchema) },
  responses: {
    201: ok("Test definition created", z.object({ data: testDefinitionDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/test-definitions/{id}",
  tags: ["Test definitions"],
  summary: "Get a test definition",
  security: bearer,
  request: { params: idParamsSchema },
  responses: {
    200: ok("Test definition", z.object({ data: testDefinitionDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/test-definitions/{id}",
  tags: ["Test definitions"],
  summary: "Update, deactivate or reactivate a test definition (ADMIN)",
  description:
    "Changing name, method, description or parameters never alters existing assignments because each SampleTest stores its own parameter snapshot. The code is immutable. Definitions are deactivated, never deleted.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(testDefinitionUpdateSchema) },
  responses: {
    200: ok("Test definition updated", z.object({ data: testDefinitionDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/activity-logs",
  tags: ["Activity logs"],
  summary: "List audit history (ADMIN)",
  security: bearer,
  request: { query: activityLogListQuerySchema },
  responses: {
    200: ok("Paginated audit records", activityLogListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/samples",
  tags: ["Samples"],
  summary: "List samples (role-scoped)",
  description:
    "ADMIN, LAB_STAFF and REVIEWER see all samples. ANALYST sees only samples with at least one test assigned to them. Newest registered first.",
  security: bearer,
  request: { query: sampleListQuerySchema },
  responses: {
    200: ok("Paginated samples", sampleListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/samples",
  tags: ["Samples"],
  summary: "Register a sample (LAB_STAFF)",
  description:
    "Allocates the next LAB-YYYY-000001 code, stores date-only values as UTC midnight and rejects future dates, inactive customers and duplicate customer references.",
  security: bearer,
  request: { body: requestBody(sampleCreateSchema) },
  responses: {
    201: ok("Sample registered", z.object({ data: sampleDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/samples/{id}",
  tags: ["Samples"],
  summary: "Get a sample with its tests (role-scoped)",
  security: bearer,
  request: { params: idParamsSchema },
  responses: {
    200: ok("Sample detail", z.object({ data: sampleDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/samples/by-code/{code}",
  tags: ["Samples"],
  summary: "Get a sample by its LAB code (role-scoped)",
  description:
    "Human-friendly lookup used by the web UI, e.g. /api/samples/by-code/LAB-2026-000001. Accepts the code case-insensitively.",
  security: bearer,
  request: {
    params: z.object({ code: z.string().trim().min(1).max(40) }),
  },
  responses: {
    200: ok("Sample detail", z.object({ data: sampleDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "patch",
  path: "/api/samples/{id}",
  tags: ["Samples"],
  summary: "Edit a sample while REGISTERED (LAB_STAFF)",
  description:
    "Requires the current version. Returns 409 VERSION_CONFLICT when the sample changed, and 409 INVALID_TRANSITION once tests are assigned.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(sampleUpdateSchema) },
  responses: {
    200: ok("Sample updated", z.object({ data: sampleDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/samples/{id}/tests",
  tags: ["Samples"],
  summary: "Assign tests and analysts (LAB_STAFF)",
  description:
    "Allowed only while REGISTERED or TESTS_ASSIGNED. Definitions and analysts must be active; analysts must hold the ANALYST role. Each assignment freezes the definition's parameters into parameterSnapshot. Requires the current sample version.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(sampleAssignTestsSchema) },
  responses: {
    200: ok(
      "Tests assigned; sample status becomes TESTS_ASSIGNED",
      z.object({ data: sampleDetailDtoSchema }),
    ),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sample-tests",
  tags: ["Results"],
  summary: "List test assignments and result state (role-scoped)",
  description:
    "ANALYST sees only tests assigned to them. ADMIN, LAB_STAFF and REVIEWER see all tests. Most recently updated first.",
  security: bearer,
  request: { query: resultListQuerySchema },
  responses: {
    200: ok("Paginated test assignments", sampleTestListResponseSchema),
    ...listErrors,
  },
});

registry.registerPath({
  method: "get",
  path: "/api/sample-tests/{id}",
  tags: ["Results"],
  summary: "Get a test assignment with its working result and revision history",
  description:
    "Returns the frozen parameter snapshot, the working result values and submitted revisions. ANALYST can only read tests assigned to them; ADMIN, LAB_STAFF and REVIEWER can read all.",
  security: bearer,
  request: { params: idParamsSchema },
  responses: {
    200: ok("Test detail", z.object({ data: sampleTestDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "put",
  path: "/api/sample-tests/{id}/result",
  tags: ["Results"],
  summary: "Save a draft result (assigned ANALYST)",
  description:
    "Allowed while ASSIGNED, DRAFT or CORRECTION_REQUESTED. Numeric values are validated against the frozen parameter snapshot; values outside min/max are stored and flagged isOutOfSpec for the reviewer. Unknown, duplicate or malformed values are rejected. Requires the current test version; the first save moves the test to DRAFT and the sample to IN_TESTING.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(resultSaveSchema) },
  responses: {
    200: ok("Draft saved", z.object({ data: sampleTestDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/sample-tests/{id}/submit",
  tags: ["Results"],
  summary: "Submit a DRAFT result for review (assigned ANALYST)",
  description:
    "Requires a saved value for every snapshot parameter and the current test version. Freezes the working values into a new ResultRevision, moves the test to SUBMITTED, and moves the sample to UNDER_REVIEW once all tests are submitted or approved.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(resultSubmitSchema) },
  responses: {
    200: ok("Result submitted", z.object({ data: sampleTestDetailDtoSchema })),
    ...crudErrors,
  },
});

registry.registerPath({
  method: "post",
  path: "/api/sample-tests/{id}/review",
  tags: ["Reviews"],
  summary:
    "Approve, reject or request correction of a SUBMITTED result (REVIEWER)",
  description:
    "Decides the latest submitted revision and moves the test to APPROVED, REJECTED or CORRECTION_REQUESTED. A comment is required for REJECTED and CORRECTION_REQUESTED. Each revision is decided at most once and never by its submitter. REJECTED leaves the rejected test active so LAB_STAFF can assign a retest; CORRECTION_REQUESTED lets the assigned analyst edit and resubmit as a new revision. Requires the current test version; stale versions return 409 VERSION_CONFLICT.",
  security: bearer,
  request: { params: idParamsSchema, body: requestBody(reviewSubmitSchema) },
  responses: {
    200: ok("Review recorded", z.object({ data: sampleTestDetailDtoSchema })),
    ...crudErrors,
  },
});

export const openApiDocument = new OpenApiGeneratorV31(
  registry.definitions,
).generateDocument({
  openapi: "3.1.0",
  info: {
    title: "LIMS API",
    version: "1.0.0",
    description:
      "Laboratory sample management API. Generated from the same Zod schemas used at runtime.",
  },
  servers: [{ url: `http://localhost:${env.PORT}` }],
  tags: [
    { name: "Health", description: "Operational health checks" },
    { name: "Auth", description: "Login, refresh rotation and session state" },
    { name: "Users", description: "User administration (ADMIN only)" },
    { name: "Customers", description: "Customer directory" },
    { name: "Test definitions", description: "Catalogue of tests and parameters" },
    { name: "Activity logs", description: "Read-only audit history" },
    { name: "Samples", description: "Sample registration and test assignment" },
    { name: "Results", description: "Result entry and submission (ANALYST)" },
    { name: "Reviews", description: "Technical review decisions (REVIEWER)" },
  ],
});
