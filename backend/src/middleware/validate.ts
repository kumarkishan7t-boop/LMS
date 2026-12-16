import type { RequestHandler } from "express";
import type { ZodType } from "zod";

type ValidateSchemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

/**
 * Parses body/query/params with strict Zod schemas and stores the parsed values
 * on req.validated. Unknown fields are rejected by the schemas themselves.
 */
export function validate(schemas: ValidateSchemas): RequestHandler {
  return (req, _res, next) => {
    const validated: NonNullable<typeof req.validated> = {};

    if (schemas.body) {
      validated.body = schemas.body.parse(req.body);
    }
    if (schemas.query) {
      validated.query = schemas.query.parse({ ...req.query });
    }
    if (schemas.params) {
      validated.params = schemas.params.parse({ ...req.params });
    }

    req.validated = validated;
    next();
  };
}
