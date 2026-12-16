import type { RequestHandler } from "express";
import { prisma } from "../common/prisma";
import { UnauthenticatedError } from "../common/errors";
import { verifyAccessToken } from "../modules/auth/auth.tokens";

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      throw new UnauthenticatedError("A Bearer access token is required");
    }

    const token = header.slice("Bearer ".length).trim();
    if (!token) {
      throw new UnauthenticatedError("A Bearer access token is required");
    }

    let payload: ReturnType<typeof verifyAccessToken>;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new UnauthenticatedError("The access token is invalid or expired");
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(payload.sub) },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        role: { select: { name: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthenticatedError("This user account is not active");
    }

    req.auth = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role.name,
    };

    next();
  } catch (error) {
    next(error);
  }
};
