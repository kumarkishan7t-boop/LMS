import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type {
  SampleAssignTestsInput,
  SampleAssignmentInput,
  SampleBulkAssignmentInput,
  SampleCreateInput,
  SampleListQuery,
  SampleUpdateInput,
} from "./sample.schema";
import { sampleService, type SampleViewer } from "./sample.service";

function viewer(req: Request): SampleViewer {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  return { id: req.auth.id, role: req.auth.role };
}

function idParam(req: Request): number {
  return (req.validated?.params as { id: number }).id;
}

export async function listSamples(req: Request, res: Response): Promise<void> {
  const result = await sampleService.listSamples(
    req.validated?.query as SampleListQuery,
    viewer(req),
  );
  res.json(result);
}

export async function getSample(req: Request, res: Response): Promise<void> {
  const sample = await sampleService.getSample(idParam(req), viewer(req));
  res.json({ data: sample });
}

export async function getSampleByCode(
  req: Request,
  res: Response,
): Promise<void> {
  const { code } = req.validated?.params as { code: string };
  const sample = await sampleService.getSampleByCode(code, viewer(req));
  res.json({ data: sample });
}

export async function createSample(req: Request, res: Response): Promise<void> {
  const sample = await sampleService.createSample(
    req.validated?.body as SampleCreateInput,
    viewer(req),
  );
  res.status(201).json({ data: sample });
}

export async function updateSample(req: Request, res: Response): Promise<void> {
  const sample = await sampleService.updateSample(
    idParam(req),
    req.validated?.body as SampleUpdateInput,
    viewer(req).id,
  );
  res.json({ data: sample });
}

export async function assignTests(req: Request, res: Response): Promise<void> {
  const sample = await sampleService.assignTests(
    idParam(req),
    req.validated?.body as SampleAssignTestsInput,
    viewer(req).id,
  );
  res.json({ data: sample });
}

export async function assignSample(req: Request, res: Response): Promise<void> {
  const sample = await sampleService.assignSample(
    idParam(req),
    req.validated?.body as SampleAssignmentInput,
    viewer(req).id,
  );
  res.json({ data: sample });
}

export async function bulkAssignSamples(
  req: Request,
  res: Response,
): Promise<void> {
  const result = await sampleService.bulkAssignSamples(
    req.validated?.body as SampleBulkAssignmentInput,
    viewer(req).id,
  );
  res.json({ data: result });
}
