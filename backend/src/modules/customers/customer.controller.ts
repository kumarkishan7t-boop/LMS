import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type {
  CustomerCreateInput,
  CustomerListQuery,
  CustomerUpdateInput,
} from "./customer.schema";
import { customerService } from "./customer.service";

function actorId(req: Request): number {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  return req.auth.id;
}

function idParam(req: Request): number {
  return (req.validated?.params as { id: number }).id;
}

export async function listCustomers(req: Request, res: Response): Promise<void> {
  const result = await customerService.listCustomers(
    req.validated?.query as CustomerListQuery,
  );
  res.json(result);
}

export async function getCustomer(req: Request, res: Response): Promise<void> {
  const customer = await customerService.getCustomer(idParam(req));
  res.json({ data: customer });
}

export async function createCustomer(req: Request, res: Response): Promise<void> {
  const customer = await customerService.createCustomer(
    req.validated?.body as CustomerCreateInput,
    actorId(req),
  );
  res.status(201).json({ data: customer });
}

export async function updateCustomer(req: Request, res: Response): Promise<void> {
  const customer = await customerService.updateCustomer(
    idParam(req),
    req.validated?.body as CustomerUpdateInput,
    actorId(req),
  );
  res.json({ data: customer });
}
