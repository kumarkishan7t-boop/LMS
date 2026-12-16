import { RoleName } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../../src/config/env";
import {
  generateRefreshToken,
  hashRefreshToken,
  issueAccessToken,
  REFRESH_COOKIE_NAME,
  refreshCookieOptions,
  verifyAccessToken,
} from "../../src/modules/auth/auth.tokens";

describe("auth tokens", () => {
  it("issues and verifies a short-lived access token", () => {
    const before = Date.now();
    const { token, expiresAt } = issueAccessToken({
      id: 42,
      role: RoleName.ANALYST,
    });

    const claims = verifyAccessToken(token);

    expect(claims.sub).toBe("42");
    expect(claims.role).toBe(RoleName.ANALYST);
    expect(claims.type).toBe("access");
    expect(claims.iss).toBe("lims-api");
    expect(claims.aud).toBe("lims-web");
    expect(expiresAt.getTime()).toBeGreaterThan(before);
    expect(expiresAt.getTime() - before).toBeGreaterThan(13 * 60 * 1000);
    expect(expiresAt.getTime() - before).toBeLessThan(17 * 60 * 1000);
  });

  it("does not accept an access token signed with the refresh secret", () => {
    const forged = jwt.sign(
      { type: "access", role: RoleName.ADMIN },
      env.JWT_REFRESH_SECRET,
      { subject: "1", issuer: "lims-api", audience: "lims-web" },
    );

    expect(() => verifyAccessToken(forged)).toThrow();
  });

  it("creates opaque refresh tokens and stores only their hash", () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();

    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThan(40);
    expect(hashRefreshToken(first)).toHaveLength(64);
    expect(hashRefreshToken(first)).toBe(hashRefreshToken(first));
    expect(hashRefreshToken(first)).not.toBe(first);
  });

  it("uses a secure httpOnly refresh cookie scoped to auth endpoints", () => {
    const options = refreshCookieOptions();

    expect(REFRESH_COOKIE_NAME).toBe("lims_refresh");
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/api/auth");
  });
});
