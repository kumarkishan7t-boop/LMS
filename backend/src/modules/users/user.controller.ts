import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type {
  UserCreateInput,
  UserListQuery,
  UserUpdateInput,
} from "./user.schema";
import { userService } from "./user.service";

function actorId(req: Request): number {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }
  return req.auth.id;
}

function idParam(req: Request): number {
  return (req.validated?.params as { id: number }).id;
}

export async function listUsers(req: Request, res: Response): Promise<void> {
  const result = await userService.listUsers(req.validated?.query as UserListQuery);
  res.json(result);
}

export async function getUser(req: Request, res: Response): Promise<void> {
  const user = await userService.getUser(idParam(req));
  res.json({ data: user });
}

export async function createUser(req: Request, res: Response): Promise<void> {
  const user = await userService.createUser(
    req.validated?.body as UserCreateInput,
    actorId(req),
  );
  res.status(201).json({ data: user });
}

export async function updateUser(req: Request, res: Response): Promise<void> {
  const user = await userService.updateUser(
    idParam(req),
    req.validated?.body as UserUpdateInput,
    actorId(req),
  );
  res.json({ data: user });
}
