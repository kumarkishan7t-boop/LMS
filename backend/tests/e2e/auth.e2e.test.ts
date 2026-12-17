import request from "supertest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/common/prisma";

const app = createApp();
const REFRESH_COOKIE_NAME = "lims_refresh";

function refreshCookie(response: request.Response): string {
  const cookies = response.headers["set-cookie"];
  const list = Array.isArray(cookies) ? cookies : cookies ? [cookies] : [];
  const cookie = list.find((value: string) =>
    value.startsWith(`${REFRESH_COOKIE_NAME}=`),
  );
  if (!cookie) {
    throw new Error("Expected a refresh cookie");
  }
  const pair = cookie.split(";")[0];
  if (!pair) {
    throw new Error("Invalid refresh cookie");
  }
  return pair;
}

function trackCookie(response: request.Response): string {
  return refreshCookie(response);
}

describe("Auth endpoints (e2e)", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    // Supertest requests either omit the user agent or identify as
    // node-superagent; remove only those rows so browser sessions are never
    // touched. Break the rotation self-reference before deleting.
    const where = {
      OR: [{ userAgent: { contains: "node-superagent" } }, { userAgent: null }],
    };
    await prisma.refreshToken.updateMany({
      where,
      data: { replacedByTokenId: null },
    });
    await prisma.refreshToken.deleteMany({ where });
    await prisma.$disconnect();
  });

  it("rejects an invalid password without revealing which field failed", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: "admin@lims.demo",
      password: "wrong-password",
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual(
      expect.objectContaining({ code: "UNAUTHENTICATED", message: "Invalid email or password" }),
    );
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("rejects unknown fields (strict validation)", async () => {
    const response = await request(app).post("/api/auth/login").send({
      email: "admin@lims.demo",
      password: "LimsDemo!2026",
      role: "ADMIN",
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_ERROR");
  });

  it("logs in, returns the current user, and rotates refresh tokens", async () => {
    const loginResponse = await request(app).post("/api/auth/login").send({
      email: "admin@lims.demo",
      password: "LimsDemo!2026",
    });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.user).toEqual(
      expect.objectContaining({ email: "admin@lims.demo", role: "ADMIN" }),
    );
    expect(typeof loginResponse.body.accessToken).toBe("string");
    const firstCookie = trackCookie(loginResponse);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${loginResponse.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("admin@lims.demo");

    const unauthenticated = await request(app).get("/api/auth/me");
    expect(unauthenticated.status).toBe(401);

    const refresh = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(refresh.status).toBe(200);
    const secondCookie = trackCookie(refresh);
    expect(secondCookie).not.toBe(firstCookie);

    // Replaying the already-rotated token revokes the whole token family.
    const replay = await request(app).post("/api/auth/refresh").set("Cookie", firstCookie);
    expect(replay.status).toBe(401);

    const afterReplay = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", secondCookie);
    expect(afterReplay.status).toBe(401);
  });

  it("revokes the session on logout", async () => {
    const loginResponse = await request(app).post("/api/auth/login").send({
      email: "reviewer1.reviewer@lims.demo",
      password: "LimsDemo!2026",
    });
    expect(loginResponse.status).toBe(200);
    const cookie = trackCookie(loginResponse);

    const logout = await request(app).post("/api/auth/logout").set("Cookie", cookie);
    expect(logout.status).toBe(204);

    const refresh = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(refresh.status).toBe(401);
  });
});
