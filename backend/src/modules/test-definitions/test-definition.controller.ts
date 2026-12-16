import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type {
  TestDefinitionCreateInput,
  TestDefinitionListQuery,
  TestDefinitionUpdateInput,
} from "./test-definition.schema";
import { testDefinitionService } from "./test-definition.service";

function actorId(req: Request): number {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  return req.auth.id;
}

function idParam(req: Request): number {
  return (req.validated?.params as { id: number }).id;
}

export async function listTestDefinitions(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await testDefinitionService.listTestDefinitions(
    req.validated?.query as TestDefinitionListQuery,
  );
  res.json(result);
}

export async function getTestDefinition(
  req: Request,
  res: Response,
): Promise<void> {
  const definition = await testDefinitionService.getTestDefinition(idParam(req));
  res.json({ data: definition });
}

export async function createTestDefinition(
  req: Request,
  res: Response,
): Promise<void> {
  const definition = await testDefinitionService.createTestDefinition(
    req.validated?.body as TestDefinitionCreateInput,
    actorId(req),
  );
  res.status(201).json({ data: definition });
}

export async function updateTestDefinition(
  req: Request,
  res: Response,
): Promise<void> {
  const definition = await testDefinitionService.updateTestDefinition(
    idParam(req),
    req.validated?.body as TestDefinitionUpdateInput,
    actorId(req),
  );
  res.json({ data: definition });
}
