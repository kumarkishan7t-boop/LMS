import { RoleName } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError, z } from "zod";
import { authorize } from "../../src/middleware/authorize";
import { validate } from "../../src/middleware/validate";

function request(overrides: Partial<Request> = {}): Request {
  return {
    body: {},
    query: {},
    params: {},
    headers: {},
    ...overrides,
  } as Request;
}

describe("validate middleware", () => {
  const schema = z.strictObject({
    email: z.string().email(),
    password: z.string().min(1),
  });

  it("stores parsed body values", () => {
    const req = request({
      body: { email: "user@example.com", password: "secret" },
    });
    const next = jest.fn() as NextFunction;

    validate({ body: schema })(req, {} as Response, next);

    expect(req.validated?.body).toEqual({
      email: "user@example.com",
      password: "secret",
    });
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects unknown fields", () => {
    const req = request({
      body: {
        email: "user@example.com",
        password: "secret",
        role: "ADMIN",
      },
    });
    const next = jest.fn() as NextFunction;

    expect(() => validate({ body: schema })(req, {} as Response, next)).toThrow(
      ZodError,
    );
  });
});

describe("authorize middleware", () => {
  it("rejects an unauthenticated request", () => {
    const next = jest.fn() as NextFunction;

    authorize(RoleName.REVIEWER)(request(), {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: "UNAUTHENTICATED" }),
    );
  });

  it("rejects a role that is not allowed", () => {
    const req = request({
      auth: {
        id: 4,
        email: "analyst@lims.demo",
        fullName: "Ari Analyst",
        role: RoleName.ANALYST,
      },
    });
    const next = jest.fn() as NextFunction;

    authorize(RoleName.REVIEWER)(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 403, code: "FORBIDDEN" }),
    );
  });

  it("allows an authorised role", () => {
    const req = request({
      auth: {
        id: 5,
        email: "reviewer@lims.demo",
        fullName: "Riley Reviewer",
        role: RoleName.REVIEWER,
      },
    });
    const next = jest.fn() as NextFunction;

    authorize(RoleName.REVIEWER)(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith();
  });
});
