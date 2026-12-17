import type { RoleName } from "@prisma/client";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../../common/prisma";
import { UnauthenticatedError } from "../../common/errors";
import type { AuthUserDto, LoginInput } from "./auth.schema";
import {
  generateRefreshToken,
  hashRefreshToken,
  issueAccessToken,
  refreshTokenExpiry,
} from "./auth.tokens";

type SessionMeta = {
  ipAddress?: string;
  userAgent?: string;
};

type DatabaseUser = {
  id: number;
  email: string;
  fullName: string;
  isActive: boolean;
  roleName: RoleName;
};

export type LoginResult = {
  accessToken: string;
  expiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: AuthUserDto;
};

function toAuthUser(user: DatabaseUser): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.roleName,
  };
}

async function revokeFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

async function createSession(
  userId: number,
  meta: SessionMeta,
  familyId = randomUUID(),
): Promise<{ rawToken: string; expiresAt: Date; familyId: string }> {
  const rawToken = generateRefreshToken();
  const expiresAt = refreshTokenExpiry();

  await prisma.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: hashRefreshToken(rawToken),
      expiresAt,
      ipAddress: meta.ipAddress?.slice(0, 45),
      userAgent: meta.userAgent?.slice(0, 255),
    },
  });

  return { rawToken, expiresAt, familyId };
}

async function login(
  input: LoginInput,
  meta: SessionMeta,
): Promise<LoginResult> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      email: true,
      fullName: true,
      passwordHash: true,
      isActive: true,
      roleName: true,
    },
  });

  if (!user || !user.isActive) {
    throw new UnauthenticatedError("Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(
    input.password,
    user.passwordHash,
  );

  if (!passwordMatches) {
    throw new UnauthenticatedError("Invalid email or password");
  }

  const access = issueAccessToken({ id: user.id, role: user.roleName });
  const session = await createSession(user.id, meta);

  return {
    accessToken: access.token,
    expiresAt: access.expiresAt,
    refreshToken: session.rawToken,
    refreshExpiresAt: session.expiresAt,
    user: toAuthUser(user),
  };
}

async function refresh(
  rawRefreshToken: string | undefined,
  meta: SessionMeta,
): Promise<LoginResult> {
  if (!rawRefreshToken) {
    throw new UnauthenticatedError("Refresh token is missing");
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashRefreshToken(rawRefreshToken) },
    include: { user: true },
  });

  if (!stored) {
    throw new UnauthenticatedError("Refresh token is invalid");
  }

  if (stored.revokedAt) {
    await revokeFamily(stored.familyId);
    throw new UnauthenticatedError("Refresh token has already been used");
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    await revokeFamily(stored.familyId);
    throw new UnauthenticatedError("Refresh token has expired");
  }

  if (!stored.user.isActive) {
    await revokeFamily(stored.familyId);
    throw new UnauthenticatedError("This user account is not active");
  }

  const nextRawToken = generateRefreshToken();
  const nextExpiresAt = refreshTokenExpiry();

  try {
    await prisma.$transaction(async (transaction) => {
      const claimed = await transaction.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (claimed.count !== 1) {
        throw new UnauthenticatedError(
          "Refresh token has already been used",
        );
      }

      const next = await transaction.refreshToken.create({
        data: {
          userId: stored.userId,
          familyId: stored.familyId,
          tokenHash: hashRefreshToken(nextRawToken),
          expiresAt: nextExpiresAt,
          ipAddress: meta.ipAddress?.slice(0, 45),
          userAgent: meta.userAgent?.slice(0, 255),
        },
      });

      await transaction.refreshToken.update({
        where: { id: stored.id },
        data: { replacedByTokenId: next.id },
      });
    });
  } catch (error) {
    // Re-use of a rotated token is treated as compromise.
    await revokeFamily(stored.familyId);
    throw error;
  }

  const access = issueAccessToken({
    id: stored.user.id,
    role: stored.user.roleName,
  });

  return {
    accessToken: access.token,
    expiresAt: access.expiresAt,
    refreshToken: nextRawToken,
    refreshExpiresAt: nextExpiresAt,
    user: toAuthUser(stored.user),
  };
}

async function logout(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) {
    return;
  }

  await prisma.refreshToken.updateMany({
    where: {
      tokenHash: hashRefreshToken(rawRefreshToken),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

export const authService = {
  login,
  refresh,
  logout,
};
