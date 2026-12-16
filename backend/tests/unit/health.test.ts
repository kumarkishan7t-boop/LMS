import request from "supertest";
import { createApp } from "../../src/app";

describe("API foundation", () => {
  const app = createApp();

  it("returns a health response", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      status: "ok",
      service: "lims-api",
    });
    expect(typeof response.body.time).toBe("string");
  });

  it("uses the central error shape for unknown routes", async () => {
    const response = await request(app).get("/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual(
      expect.objectContaining({
        statusCode: 404,
        code: "NOT_FOUND",
        message: expect.stringContaining("Route not found"),
      }),
    );
  });
});
