import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type {
  ResultListQuery,
  ResultSaveInput,
  ResultSubmitInput,
} from "./result.schema";
import { resultService, type ResultViewer } from "./result.service";

function viewer(req: Request): ResultViewer {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  return { id: req.auth.id, role: req.auth.role };
}

function idParam(req: Request): number {
  return (req.validated?.params as { id: number }).id;
}

export async function listTests(req: Request, res: Response): Promise<void> {
  const result = await resultService.listTests(
    req.validated?.query as ResultListQuery,
    viewer(req),
  );
  res.json(result);
}

export async function getTest(req: Request, res: Response): Promise<void> {
  const test = await resultService.getTest(idParam(req), viewer(req));
  res.json({ data: test });
}

export async function saveDraft(req: Request, res: Response): Promise<void> {
  const test = await resultService.saveDraft(
    idParam(req),
    req.validated?.body as ResultSaveInput,
    viewer(req).id,
  );
  res.json({ data: test });
}

export async function submitResult(req: Request, res: Response): Promise<void> {
  const test = await resultService.submitResult(
    idParam(req),
    req.validated?.body as ResultSubmitInput,
    viewer(req).id,
  );
  res.json({ data: test });
}
