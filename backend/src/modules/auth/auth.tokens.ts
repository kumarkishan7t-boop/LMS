import type { RoleName } from "@prisma/client";
import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions } from "express";
import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env";

const ISSUER = "lims-api";
const AUDIENCE = "lims-web";

export const REFRESH_COOKIE_NAME = "lims_refresh";

export type AccessTokenUser = {
  id: number;
  role: RoleName;
};

export type AccessTokenClaims = JwtPayload & {
  type: "access";
  role: RoleName;
  sub: string;
};

export function issueAccessToken(user: AccessTokenUser): {
  token: string;
  expiresAt: Date;
} {
  const token = jwt.sign(
    { role: user.role, type: "access" },
    env.JWT_ACCESS_SECRET,
    {
      subject: String(user.id),
      expiresIn: env.ACCESS_TOKEN_TTL as SignOptions["expiresIn"],
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithm: "HS256",
    },
  );

  const decoded = jwt.decode(token) as JwtPayload | null;
  if (!decoded?.exp) {
    throw new Error("Access token was issued without an expiry");
  }

  return { token, expiresAt: new Date(decoded.exp * 1000) };
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithms: ["HS256"],
  });

  if (
    typeof decoded === "string" ||
    decoded.type !== "access" ||
    typeof decoded.sub !== "string" ||
    !decoded.sub
  ) {
    throw new Error("Invalid access token claims");
  }

  return decoded as AccessTokenClaims;
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function refreshTokenExpiry(now = new Date()): Date {
  return new Date(
    now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );
}

export function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function clearRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
  };
}
