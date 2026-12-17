import request from "supertest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/common/prisma";

const app = createApp();
const PASSWORD = "LimsDemo!2026";
const SUFFIX = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase();

const cleanup = {
  userIds: [] as number[],
  customerIds: [] as number[],
  definitionIds: [] as number[],
  activityIds: [] as number[],
};

async function login(email: string, password = PASSWORD) {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email, password });
  if (response.status !== 200) {
    throw new Error(`Login failed for ${email}: ${response.status}`);
  }
  return {
    token: response.body.accessToken as string,
    userId: response.body.user.id as number,
  };
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function trackActivity(activities: Array<{ id: number }>) {
  cleanup.activityIds.push(...activities.map((activity) => activity.id));
}

describe("Admin, customers, test definitions and audit logs (e2e)", () => {
  let admin: { token: string; userId: number };
  let analyst: { token: string; userId: number };
  let staff: { token: string; userId: number };

  beforeAll(async () => {
    await prisma.$connect();
    admin = await login("admin@lims.demo");
    analyst = await login("analyst1.analyst@lims.demo");
    staff = await login("staff1.labstaff@lims.demo");
  });

  afterAll(async () => {
    const userEntityIds = cleanup.userIds.map(String);
    const customerEntityIds = cleanup.customerIds.map(String);
    const definitionEntityIds = cleanup.definitionIds.map(String);

    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { id: { in: cleanup.activityIds } },
          { entityType: "USER", entityId: { in: userEntityIds } },
          { entityType: "CUSTOMER", entityId: { in: customerEntityIds } },
          { entityType: "TEST_DEFINITION", entityId: { in: definitionEntityIds } },
        ],
      },
    });
    await prisma.refreshToken.updateMany({
      where: { userAgent: null },
      data: { replacedByTokenId: null },
    });
    await prisma.refreshToken.deleteMany({
      where: {
        OR: [
          { userAgent: { contains: "node-superagent" } },
          { userAgent: null },
          { userId: { in: cleanup.userIds } },
        ],
      },
    });
    await prisma.testParameter.deleteMany({
      where: { testDefinitionId: { in: cleanup.definitionIds } },
    });
    await prisma.testDefinition.deleteMany({
      where: { id: { in: cleanup.definitionIds } },
    });
    await prisma.customer.deleteMany({ where: { id: { in: cleanup.customerIds } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    await prisma.$disconnect();
  });

  describe("role access", () => {
    it("requires authentication", async () => {
      const response = await request(app).get("/api/users");
      expect(response.status).toBe(401);
    });

    it("blocks non-admins from users, audit logs and definition writes", async () => {
      expect((await request(app).get("/api/users").set(bearer(analyst.token))).status).toBe(403);
      expect(
        (await request(app).get("/api/activity-logs").set(bearer(analyst.token))).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post("/api/test-definitions")
            .set(bearer(analyst.token))
            .send({ code: "E2E-DENIED", name: "Denied", parameters: [] })
        ).status,
      ).toBe(403);
    });

    it("lets any authenticated role read definition and customer catalogues", async () => {
      const definitions = await request(app)
        .get("/api/test-definitions")
        .set(bearer(analyst.token));
      expect(definitions.status).toBe(200);
      expect(Array.isArray(definitions.body.data)).toBe(true);

      const customers = await request(app)
        .get("/api/customers")
        .set(bearer(analyst.token));
      expect(customers.status).toBe(200);
    });

    it("blocks analysts from customer mutations", async () => {
      const response = await request(app)
        .post("/api/customers")
        .set(bearer(analyst.token))
        .send({ name: `E2E Analyst ${SUFFIX}` });
      expect(response.status).toBe(403);
    });
  });

  describe("users", () => {
    const email = `e2e.${SUFFIX.toLowerCase()}@lims.test`;
    let userId = 0;

    it("validates create payloads", async () => {
      const weak = await request(app)
        .post("/api/users")
        .set(bearer(admin.token))
        .send({ email: `weak.${SUFFIX}@lims.test`, fullName: "Weak", password: "short", role: "ANALYST" });
      expect(weak.status).toBe(400);
      expect(weak.body.code).toBe("VALIDATION_ERROR");

      const extra = await request(app)
        .post("/api/users")
        .set(bearer(admin.token))
        .send({
          email: `extra.${SUFFIX}@lims.test`,
          fullName: "Extra",
          password: "StrongPass123",
          role: "ANALYST",
          passwordHash: "injected",
        });
      expect(extra.status).toBe(400);
    });

    it("creates a user with a hashed password and no hash in the response", async () => {
      const response = await request(app)
        .post("/api/users")
        .set(bearer(admin.token))
        .send({
          email: email.toUpperCase(),
          fullName: "E2E Analyst",
          password: "StrongPass123",
          role: "ANALYST",
        });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        email,
        fullName: "E2E Analyst",
        role: "ANALYST",
        isActive: true,
      });
      expect(response.body.data.passwordHash).toBeUndefined();
      expect(JSON.stringify(response.body)).not.toContain("passwordHash");
      userId = response.body.data.id;
      cleanup.userIds.push(userId);

      const duplicate = await request(app)
        .post("/api/users")
        .set(bearer(admin.token))
        .send({
          email,
          fullName: "Duplicate",
          password: "StrongPass123",
          role: "ANALYST",
        });
      expect(duplicate.status).toBe(409);
    });

    it("lists and filters users", async () => {
      const response = await request(app)
        .get("/api/users")
        .query({ search: SUFFIX.toLowerCase(), role: "ANALYST", pageSize: 10 })
        .set(bearer(admin.token));
      expect(response.status).toBe(200);
      expect(response.body.data.map((user: { id: number }) => user.id)).toContain(userId);
      expect(response.body.meta.pageSize).toBe(10);
      expect(response.body.meta.total).toBeGreaterThanOrEqual(1);

      const oversized = await request(app)
        .get("/api/users")
        .query({ pageSize: 1000 })
        .set(bearer(admin.token));
      expect(oversized.status).toBe(400);
    });

    it("updates role, password and active state", async () => {
      const updated = await request(app)
        .patch(`/api/users/${userId}`)
        .set(bearer(admin.token))
        .send({ fullName: "E2E Reviewer", role: "REVIEWER", password: "NewStrong456" });
      expect(updated.status).toBe(200);
      expect(updated.body.data).toMatchObject({
        fullName: "E2E Reviewer",
        role: "REVIEWER",
        isActive: true,
      });

      const oldPassword = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "StrongPass123" });
      expect(oldPassword.status).toBe(401);

      const newPassword = await login(email, "NewStrong456");
      expect(newPassword.token.length).toBeGreaterThan(0);

      const deactivated = await request(app)
        .patch(`/api/users/${userId}`)
        .set(bearer(admin.token))
        .send({ isActive: false });
      expect(deactivated.status).toBe(200);
      expect(deactivated.body.data.isActive).toBe(false);

      const loginWhileInactive = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "NewStrong456" });
      expect(loginWhileInactive.status).toBe(401);
    });

    it("prevents the administrator from deactivating or demoting themselves", async () => {
      const selfDeactivate = await request(app)
        .patch(`/api/users/${admin.userId}`)
        .set(bearer(admin.token))
        .send({ isActive: false });
      expect(selfDeactivate.status).toBe(409);

      const selfDemote = await request(app)
        .patch(`/api/users/${admin.userId}`)
        .set(bearer(admin.token))
        .send({ role: "LAB_STAFF" });
      expect(selfDemote.status).toBe(409);

      const self = await request(app)
        .get(`/api/users/${admin.userId}`)
        .set(bearer(admin.token));
      expect(self.status).toBe(200);
      expect(self.body.data.role).toBe("ADMIN");
    });

    it("returns 404 for an unknown user and rejects empty updates", async () => {
      const missing = await request(app)
        .get("/api/users/999999999")
        .set(bearer(admin.token));
      expect(missing.status).toBe(404);

      const empty = await request(app)
        .patch(`/api/users/${userId}`)
        .set(bearer(admin.token))
        .send({});
      expect(empty.status).toBe(400);
      expect(empty.body.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("customers", () => {
    const name = `E2E Customer ${SUFFIX}`;
    let customerId = 0;

    it("lets LAB_STAFF create a customer and normalises blank optional fields", async () => {
      const response = await request(app)
        .post("/api/customers")
        .set(bearer(staff.token))
        .send({
          name,
          contactName: "",
          email: "Contact@Example.COM",
          phone: "",
          address: "  1 Lab Road  ",
        });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        name,
        contactName: null,
        email: "contact@example.com",
        phone: null,
        address: "1 Lab Road",
        isActive: true,
      });
      customerId = response.body.data.id;
      cleanup.customerIds.push(customerId);

      const duplicate = await request(app)
        .post("/api/customers")
        .set(bearer(admin.token))
        .send({ name });
      expect(duplicate.status).toBe(409);
    });

    it("updates, clears fields and deactivates without deleting", async () => {
      const updated = await request(app)
        .patch(`/api/customers/${customerId}`)
        .set(bearer(admin.token))
        .send({ contactName: "Priya Contact", phone: "+91 90000 00000", isActive: false });
      expect(updated.status).toBe(200);
      expect(updated.body.data).toMatchObject({
        contactName: "Priya Contact",
        phone: "+91 90000 00000",
        isActive: false,
      });

      const cleared = await request(app)
        .patch(`/api/customers/${customerId}`)
        .set(bearer(staff.token))
        .send({ contactName: null, email: "" });
      expect(cleared.status).toBe(200);
      expect(cleared.body.data.contactName).toBeNull();
      expect(cleared.body.data.email).toBeNull();

      const inactive = await request(app)
        .get("/api/customers")
        .query({ search: name, isActive: "false" })
        .set(bearer(staff.token));
      expect(inactive.status).toBe(200);
      expect(inactive.body.data.map((c: { id: number }) => c.id)).toEqual([customerId]);

      const stillThere = await request(app)
        .get(`/api/customers/${customerId}`)
        .set(bearer(analyst.token));
      expect(stillThere.status).toBe(200);
      expect(stillThere.body.data.isActive).toBe(false);
    });
  });

  describe("test definitions", () => {
    const code = `E2E-${SUFFIX}`;
    let definitionId = 0;

    it("rejects invalid parameter rules", async () => {
      const payloads = [
        { name: "No max", parameters: [{ name: "Lead", dataType: "NUMERIC", minValue: 0 }] },
        {
          name: "Min above max",
          parameters: [{ name: "Lead", dataType: "NUMERIC", minValue: 10, maxValue: 5 }],
        },
        {
          name: "Text with limit",
          parameters: [{ name: "Look", dataType: "TEXT", minValue: 0, maxValue: 1 }],
        },
        {
          name: "Duplicate parameter",
          parameters: [
            { name: "Lead", dataType: "NUMERIC", minValue: 0, maxValue: 1 },
            { name: "lead", dataType: "NUMERIC", minValue: 0, maxValue: 1 },
          ],
        },
        { name: "No parameters", parameters: [] },
      ];

      for (const [index, payload] of payloads.entries()) {
        const response = await request(app)
          .post("/api/test-definitions")
          .set(bearer(admin.token))
          .send({ code: `E2E-BAD-${index}-${SUFFIX}`, ...payload });
        expect(response.status).toBe(400);
        expect(response.body.code).toBe("VALIDATION_ERROR");
      }
    });

    it("creates a definition with numeric and text parameters", async () => {
      const response = await request(app)
        .post("/api/test-definitions")
        .set(bearer(admin.token))
        .send({
          code: code.toLowerCase(),
          name: "Heavy metals panel",
          description: "Lead and appearance",
          method: "ICP-MS",
          parameters: [
            { name: "Lead", unit: "mg/kg", dataType: "NUMERIC", minValue: 0, maxValue: "5.5", sortOrder: 1 },
            { name: "Appearance", dataType: "TEXT", sortOrder: 2, unit: "" },
          ],
        });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        code,
        name: "Heavy metals panel",
        method: "ICP-MS",
        isActive: true,
        deactivatedAt: null,
      });
      expect(response.body.data.parameters).toHaveLength(2);
      const [lead, appearance] = response.body.data.parameters;
      expect(lead).toMatchObject({ name: "Lead", unit: "mg/kg", dataType: "NUMERIC", sortOrder: 1 });
      expect(Number(lead.minValue)).toBe(0);
      expect(Number(lead.maxValue)).toBe(5.5);
      expect(appearance).toMatchObject({
        name: "Appearance",
        unit: null,
        dataType: "TEXT",
        minValue: null,
        maxValue: null,
      });

      definitionId = response.body.data.id;
      cleanup.definitionIds.push(definitionId);

      const duplicate = await request(app)
        .post("/api/test-definitions")
        .set(bearer(admin.token))
        .send({
          code,
          name: "Duplicate",
          parameters: [{ name: "Lead", dataType: "NUMERIC", minValue: 0, maxValue: 1 }],
        });
      expect(duplicate.status).toBe(409);
    });

    it("lists definitions by search and active state", async () => {
      const list = await request(app)
        .get("/api/test-definitions")
        .query({ search: code, isActive: "true" })
        .set(bearer(analyst.token));
      expect(list.status).toBe(200);
      expect(list.body.data).toHaveLength(1);
      expect(list.body.data[0].id).toBe(definitionId);
      expect(list.body.data[0].parameters).toHaveLength(2);
    });

    it("updates metadata and replaces parameters while keeping the code immutable", async () => {
      const immutable = await request(app)
        .patch(`/api/test-definitions/${definitionId}`)
        .set(bearer(admin.token))
        .send({ code: "NEW-CODE" });
      expect(immutable.status).toBe(400);

      const updated = await request(app)
        .patch(`/api/test-definitions/${definitionId}`)
        .set(bearer(admin.token))
        .send({
          name: "Heavy metals panel v2",
          method: null,
          parameters: [
            { name: "Lead", unit: "mg/kg", dataType: "NUMERIC", minValue: "0.5", maxValue: "10" },
          ],
        });
      expect(updated.status).toBe(200);
      expect(updated.body.data.name).toBe("Heavy metals panel v2");
      expect(updated.body.data.method).toBeNull();
      expect(updated.body.data.parameters).toHaveLength(1);
      expect(updated.body.data.parameters[0].name).toBe("Lead");
      expect(Number(updated.body.data.parameters[0].minValue)).toBe(0.5);
    });

    it("deactivates and reactivates instead of deleting", async () => {
      const deactivated = await request(app)
        .patch(`/api/test-definitions/${definitionId}`)
        .set(bearer(admin.token))
        .send({ isActive: false });
      expect(deactivated.status).toBe(200);
      expect(deactivated.body.data.isActive).toBe(false);
      expect(typeof deactivated.body.data.deactivatedAt).toBe("string");

      const hiddenFromActive = await request(app)
        .get("/api/test-definitions")
        .query({ search: code, isActive: "true" })
        .set(bearer(analyst.token));
      expect(hiddenFromActive.body.data).toHaveLength(0);

      const reactivated = await request(app)
        .patch(`/api/test-definitions/${definitionId}`)
        .set(bearer(admin.token))
        .send({ isActive: true });
      expect(reactivated.status).toBe(200);
      expect(reactivated.body.data.isActive).toBe(true);
      expect(reactivated.body.data.deactivatedAt).toBeNull();
    });

    it("writes audit records for the definition history", async () => {
      const logs = await request(app)
        .get("/api/activity-logs")
        .query({ entityType: "TEST_DEFINITION", entityId: definitionId, pageSize: 50 })
        .set(bearer(admin.token));
      expect(logs.status).toBe(200);
      const actions = logs.body.data.map((log: { action: string }) => log.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          "TEST_DEFINITION_CREATED",
          "TEST_DEFINITION_UPDATED",
          "TEST_DEFINITION_DEACTIVATED",
          "TEST_DEFINITION_REACTIVATED",
        ]),
      );
      const created = logs.body.data.find(
        (log: { action: string }) => log.action === "TEST_DEFINITION_CREATED",
      );
      expect(created.actor).toMatchObject({ email: "admin@lims.demo" });
      expect(created.after.parameters).toHaveLength(2);
      expect(created.after.parameters[0]).not.toHaveProperty("unit", undefined);
      trackActivity(logs.body.data);
    });
  });

  describe("activity logs", () => {
    it("filters by actor, action and time window with pagination", async () => {
      const from = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const response = await request(app)
        .get("/api/activity-logs")
        .query({
          actorId: staff.userId,
          action: "CUSTOMER_CREATED",
          from,
          page: 1,
          pageSize: 5,
        })
        .set(bearer(admin.token));
      expect(response.status).toBe(200);
      expect(response.body.meta.page).toBe(1);
      expect(response.body.meta.pageSize).toBe(5);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(
        response.body.data.every(
          (log: { action: string; actor: { id: number } }) =>
            log.action === "CUSTOMER_CREATED" && log.actor.id === staff.userId,
        ),
      ).toBe(true);
      expect(response.body.data[0].entityId).toBe(String(cleanup.customerIds[0]));
      trackActivity(response.body.data);
    });

    it("rejects an inverted time range", async () => {
      const response = await request(app)
        .get("/api/activity-logs")
        .query({
          from: new Date().toISOString(),
          to: new Date(Date.now() - 60_000).toISOString(),
        })
        .set(bearer(admin.token));
      expect(response.status).toBe(400);
      expect(response.body.code).toBe("VALIDATION_ERROR");
    });

    it("does not expose password data in audit entries", async () => {
      const response = await request(app)
        .get("/api/activity-logs")
        .query({ entityType: "USER", pageSize: 100 })
        .set(bearer(admin.token));
      expect(response.status).toBe(200);
      const body = JSON.stringify(response.body);
      expect(body).not.toContain("passwordHash");
      expect(body).not.toContain("StrongPass123");
      expect(body).not.toContain("NewStrong456");
    });
  });
});
