import type { ErrorRequestHandler, RequestHandler } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import {
  AppError,
  type ErrorResponse,
  zodDetails,
} from "../common/errors";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", `Route not found: ${req.method} ${req.path}`));
};

function prismaError(error: Prisma.PrismaClientKnownRequestError): ErrorResponse {
  if (error.code === "P2002") {
    const target = Array.isArray(error.meta?.target)
      ? (error.meta?.target as string[]).join(", ")
      : "unique field";
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: `A record with the same ${target} already exists`,
      details: error.meta,
    };
  }
  if (error.code === "P2025") {
    return {
      statusCode: 404,
      code: "NOT_FOUND",
      message: "The requested record was not found",
    };
  }
  if (error.code === "P2003") {
    return {
      statusCode: 409,
      code: "CONFLICT",
      message: "The operation is blocked because the record is referenced by other data",
      details: error.meta,
    };
  }
  return {
    statusCode: 400,
    code: "DATABASE_ERROR",
    message: "The database rejected the request",
    details: error.meta,
  };
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let response: ErrorResponse;

  if (error instanceof AppError) {
    response = {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  } else if (error instanceof ZodError) {
    response = {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
      details: zodDetails(error),
    };
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    response = prismaError(error);
  } else if (error instanceof Prisma.PrismaClientValidationError) {
    response = {
      statusCode: 400,
      code: "DATABASE_ERROR",
      message: "Invalid database query",
    };
  } else if (error instanceof SyntaxError && "status" in error) {
    response = {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Malformed JSON body",
    };
  } else {
    console.error("Unhandled error", error);
    response = {
      statusCode: 500,
      code: "INTERNAL_ERROR",
      message: "An unexpected error occurred",
    };
  }

  res.status(response.statusCode).json(response);
};
