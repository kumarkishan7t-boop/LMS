import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import type { LoginInput } from "./auth.schema";
import { authService } from "./auth.service";
import {
  clearRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
} from "./auth.tokens";

function sessionMeta(req: Request) {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

function refreshCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === "string" ? value : undefined;
}

function sendSession(
  res: Response,
  result: Awaited<ReturnType<typeof authService.login>>,
) {
  res.cookie(
    REFRESH_COOKIE_NAME,
    result.refreshToken,
    refreshCookieOptions(),
  );
  res.json({
    accessToken: result.accessToken,
    expiresAt: result.expiresAt.toISOString(),
    user: result.user,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = req.validated?.body as LoginInput;
  const result = await authService.login(input, sessionMeta(req));
  sendSession(res, result);
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const token = refreshCookie(req);
  if (!token) {
    throw new UnauthenticatedError("Refresh token is missing");
  }

  const result = await authService.refresh(token, sessionMeta(req));
  sendSession(res, result);
}

export async function logout(req: Request, res: Response): Promise<void> {
  await authService.logout(refreshCookie(req));
  res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions());
  res.status(204).send();
}

export async function me(req: Request, res: Response): Promise<void> {
  res.json({ user: req.auth });
}
