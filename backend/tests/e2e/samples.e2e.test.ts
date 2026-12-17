import request from "supertest";
import { createApp } from "../../src/app";
import { prisma } from "../../src/common/prisma";

const app = createApp();
const PASSWORD = "LimsDemo!2026";
const SUFFIX = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`.toUpperCase();

function dateOffset(days: number): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  const iso = date.toISOString().slice(0, 10);
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

const cleanup = {
  sampleIds: [] as number[],
  definitionIds: [] as number[],
  customerIds: [] as number[],
};

async function login(email: string) {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ email, password: PASSWORD });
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

describe("Samples and test assignment (e2e)", () => {
  let admin: { token: string; userId: number };
  let staff: { token: string; userId: number };
  let analyst: { token: string; userId: number };
  let reviewer: { token: string; userId: number };

  let activeCustomerId = 0;
  let otherCustomerId = 0;
  let microDefinitionId = 0;
  let moistureDefinitionId = 0;
  let phDefinitionId = 0;

  let sampleId = 0;
  let sampleRef = "";
  const today = dateOffset(0);

  beforeAll(async () => {
    await prisma.$connect();
    admin = await login("admin@lims.demo");
    staff = await login("staff1.labstaff@lims.demo");
    analyst = await login("analyst1.analyst@lims.demo");
    reviewer = await login("reviewer1.reviewer@lims.demo");

    const customers = await prisma.customer.findMany({
      where: { isActive: true },
      orderBy: { id: "asc" },
      select: { id: true },
      take: 2,
    });
    activeCustomerId = customers[0]!.id;
    otherCustomerId = customers[1]!.id;

    const findByCode = async (code: string) => {
      const response = await request(app)
        .get("/api/test-definitions")
        .query({ search: code, pageSize: 50 })
        .set(bearer(staff.token));
      const found = response.body.data.find(
        (definition: { code: string }) => definition.code === code,
      );
      if (!found) {
        throw new Error(`Test definition ${code} not found`);
      }
      return found.id as number;
    };
    microDefinitionId = await findByCode("MICRO-TVC");
    moistureDefinitionId = await findByCode("CHEM-MOIST");
    phDefinitionId = await findByCode("CHEM-PH");
  });

  afterAll(async () => {
    const sampleEntityIds = cleanup.sampleIds.map(String);
    const definitionEntityIds = cleanup.definitionIds.map(String);
    const customerEntityIds = cleanup.customerIds.map(String);

    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { entityType: "SAMPLE", entityId: { in: sampleEntityIds } },
          { entityType: "TEST_DEFINITION", entityId: { in: definitionEntityIds } },
          { entityType: "CUSTOMER", entityId: { in: customerEntityIds } },
        ],
      },
    });
    await prisma.refreshToken.updateMany({
      where: { userAgent: null },
      data: { replacedByTokenId: null },
    });
    await prisma.refreshToken.deleteMany({
      where: {
        OR: [{ userAgent: { contains: "node-superagent" } }, { userAgent: null }],
      },
    });
    await prisma.sampleTest.deleteMany({
      where: { sampleId: { in: cleanup.sampleIds } },
    });
    await prisma.sample.deleteMany({ where: { id: { in: cleanup.sampleIds } } });
    await prisma.testParameter.deleteMany({
      where: { testDefinitionId: { in: cleanup.definitionIds } },
    });
    await prisma.testDefinition.deleteMany({
      where: { id: { in: cleanup.definitionIds } },
    });
    await prisma.customer.deleteMany({ where: { id: { in: cleanup.customerIds } } });
    await prisma.$disconnect();
  });

  describe("role access", () => {
    it("restricts sample registration and assignment to LAB_STAFF", async () => {
      const payload = {
        name: "Forbidden sample",
        customerId: activeCustomerId,
        collectionDate: dateOffset(-1),
        receivedDate: today,
        sampleType: "Food",
        quantity: "1.000",
        unit: "g",
      };

      const noToken = await request(app).post("/api/samples").send(payload);
      expect(noToken.status).toBe(401);

      for (const account of [admin, analyst, reviewer]) {
        const response = await request(app)
          .post("/api/samples")
          .set(bearer(account.token))
          .send(payload);
        expect(response.status).toBe(403);
      }
    });

    it("allows every role to list samples", async () => {
      for (const account of [admin, staff, analyst, reviewer]) {
        const response = await request(app)
          .get("/api/samples")
          .set(bearer(account.token));
        expect(response.status).toBe(200);
        expect(Array.isArray(response.body.data)).toBe(true);
      }
    });
  });

  describe("registration validation", () => {
    const validPayload = () => ({
      name: `E2E Sample ${SUFFIX}`,
      customerId: activeCustomerId,
      customerSampleRef: `E2E-${SUFFIX}`,
      collectionDate: dateOffset(-1),
      receivedDate: today,
      sampleType: "Food",
      quantity: "12.5",
      unit: "g",
      condition: "Chilled",
      priority: "HIGH",
      remarks: "Registration test",
    });

    it("rejects future dates, inverted dates and invalid calendar dates", async () => {
      const future = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), collectionDate: dateOffset(1), receivedDate: dateOffset(1) });
      expect(future.status).toBe(400);
      expect(future.body.code).toBe("VALIDATION_ERROR");

      const inverted = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), collectionDate: today, receivedDate: dateOffset(-1) });
      expect(inverted.status).toBe(400);

      const impossible = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), collectionDate: "2026-02-30" });
      expect(impossible.status).toBe(400);
    });

    it("rejects bad quantities, unknown fields and nonexistent customers", async () => {
      for (const quantity of [0, "-5", "1.2345"]) {
        const response = await request(app)
          .post("/api/samples")
          .set(bearer(staff.token))
          .send({ ...validPayload(), quantity });
        expect(response.status).toBe(400);
      }

      const unknownField = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), status: "APPROVED" });
      expect(unknownField.status).toBe(400);

      const missingCustomer = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), customerId: 999999999 });
      expect(missingCustomer.status).toBe(404);
    });

    it("rejects an inactive customer", async () => {
      const customerName = `E2E Inactive Customer ${SUFFIX}`;
      const created = await request(app)
        .post("/api/customers")
        .set(bearer(staff.token))
        .send({ name: customerName });
      expect(created.status).toBe(201);
      const customerId = created.body.data.id as number;
      cleanup.customerIds.push(customerId);

      const deactivated = await request(app)
        .patch(`/api/customers/${customerId}`)
        .set(bearer(admin.token))
        .send({ isActive: false });
      expect(deactivated.status).toBe(200);

      const response = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({ ...validPayload(), customerId, customerSampleRef: `INACTIVE-${SUFFIX}` });
      expect(response.status).toBe(400);
      expect(response.body.message).toContain("inactive");
    });
  });

  describe("registration", () => {
    it("registers a sample with an allocated code and computed defaults", async () => {
      sampleRef = `E2E-${SUFFIX}`;
      const response = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({
          name: `E2E Sample ${SUFFIX}`,
          description: "Routine release sample",
          customerId: activeCustomerId,
          customerSampleRef: sampleRef,
          collectionDate: dateOffset(-1),
          receivedDate: today,
          sampleType: "Food",
          quantity: "12.5",
          unit: "g",
          condition: "Chilled",
          priority: "HIGH",
          remarks: "Registration test",
        });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        code: expect.stringMatching(/^LAB-\d{4}-\d{6}$/),
        name: `E2E Sample ${SUFFIX}`,
        description: "Routine release sample",
        customer: { id: activeCustomerId },
        customerSampleRef: sampleRef,
        collectionDate: dateOffset(-1),
        receivedDate: today,
        sampleType: "Food",
        quantity: "12.500",
        unit: "g",
        condition: "Chilled",
        priority: "HIGH",
        remarks: "Registration test",
        status: "REGISTERED",
        version: 1,
        tests: [],
        createdBy: { id: staff.userId, fullName: "Sofia Staff" },
      });
      expect(typeof response.body.data.registeredAt).toBe("string");

      sampleId = response.body.data.id;
      cleanup.sampleIds.push(sampleId);
    });

    it("rejects a duplicate customer sample reference for the same customer", async () => {
      const response = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({
          name: "Duplicate reference",
          customerId: activeCustomerId,
          customerSampleRef: sampleRef,
          collectionDate: dateOffset(-1),
          receivedDate: today,
          sampleType: "Food",
          quantity: "2",
          unit: "g",
        });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("CONFLICT");
    });
  });

  describe("listing, filtering and scoping", () => {
    it("filters the list by search, status, priority and customer", async () => {
      const response = await request(app)
        .get("/api/samples")
        .query({
          search: sampleRef,
          status: "REGISTERED",
          priority: "HIGH",
          customerId: activeCustomerId,
          registeredFrom: today,
          registeredTo: today,
        })
        .set(bearer(staff.token));

      expect(response.status).toBe(200);
      expect(response.body.data.map((sample: { id: number }) => sample.id)).toEqual([
        sampleId,
      ]);
      expect(response.body.data[0].tests).toBeUndefined();
      expect(response.body.meta.total).toBe(1);
    });

    it("rejects invalid list filters", async () => {
      const oversized = await request(app)
        .get("/api/samples")
        .query({ pageSize: 1000 })
        .set(bearer(staff.token));
      expect(oversized.status).toBe(400);

      const badStatus = await request(app)
        .get("/api/samples")
        .query({ status: "DONE" })
        .set(bearer(staff.token));
      expect(badStatus.status).toBe(400);

      const inverted = await request(app)
        .get("/api/samples")
        .query({ registeredFrom: today, registeredTo: dateOffset(-1) })
        .set(bearer(staff.token));
      expect(inverted.status).toBe(400);
    });

    it("hides an unassigned sample from analysts", async () => {
      const list = await request(app)
        .get("/api/samples")
        .query({ search: sampleRef })
        .set(bearer(analyst.token));
      expect(list.status).toBe(200);
      expect(list.body.data).toHaveLength(0);

      const detail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(analyst.token));
      expect(detail.status).toBe(404);

      const reviewerDetail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(reviewer.token));
      expect(reviewerDetail.status).toBe(200);
      expect(reviewerDetail.body.data.tests).toEqual([]);

      const missing = await request(app)
        .get("/api/samples/999999999")
        .set(bearer(staff.token));
      expect(missing.status).toBe(404);
    });
  });

  describe("editing while REGISTERED", () => {
    it("updates editable fields and increments the version", async () => {
      const response = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({
          version: 1,
          name: `E2E Sample ${SUFFIX} updated`,
          quantity: "15.25",
          description: null,
          remarks: null,
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        name: `E2E Sample ${SUFFIX} updated`,
        quantity: "15.250",
        description: null,
        remarks: null,
        version: 2,
        status: "REGISTERED",
      });
    });

    it("rejects stale versions with VERSION_CONFLICT", async () => {
      const stale = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({ version: 1, name: "Stale write" });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe("VERSION_CONFLICT");
      expect(stale.body.details).toMatchObject({ currentVersion: 2 });
    });

    it("rejects empty updates, unknown fields and inverted dates", async () => {
      const empty = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({ version: 2 });
      expect(empty.status).toBe(400);

      const unknown = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({ version: 2, status: "APPROVED" });
      expect(unknown.status).toBe(400);

      const inverted = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({ version: 2, collectionDate: today, receivedDate: dateOffset(-1) });
      expect(inverted.status).toBe(400);

      const detail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(staff.token));
      expect(detail.body.data.version).toBe(2);
    });
  });

  describe("test assignment", () => {
    let inactiveDefinitionId = 0;

    beforeAll(async () => {
      const created = await request(app)
        .post("/api/test-definitions")
        .set(bearer(admin.token))
        .send({
          code: `E2E-OFF-${SUFFIX}`,
          name: "Inactive E2E definition",
          parameters: [
            { name: "Marker", dataType: "NUMERIC", minValue: 0, maxValue: 10 },
          ],
        });
      expect(created.status).toBe(201);
      inactiveDefinitionId = created.body.data.id;
      cleanup.definitionIds.push(inactiveDefinitionId);

      const deactivated = await request(app)
        .patch(`/api/test-definitions/${inactiveDefinitionId}`)
        .set(bearer(admin.token))
        .send({ isActive: false });
      expect(deactivated.status).toBe(200);
    });

    it("restricts assignment to ADMIN", async () => {
      for (const account of [staff, analyst, reviewer]) {
        const response = await request(app)
          .post(`/api/samples/${sampleId}/tests`)
          .set(bearer(account.token))
          .send({
            version: 2,
            tests: [{ testDefinitionId: microDefinitionId, analystId: analyst.userId }],
          });
        expect(response.status).toBe(403);
      }
    });

    it("validates the assignment payload", async () => {
      const empty = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({ version: 2, tests: [] });
      expect(empty.status).toBe(400);

      const duplicate = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [
            { testDefinitionId: microDefinitionId, analystId: analyst.userId },
            { testDefinitionId: microDefinitionId, analystId: analyst.userId },
          ],
        });
      expect(duplicate.status).toBe(400);

      const unknownField = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [
            {
              testDefinitionId: microDefinitionId,
              analystId: analyst.userId,
              status: "APPROVED",
            },
          ],
        });
      expect(unknownField.status).toBe(400);
    });

    it("rejects missing, inactive or wrongly-typed definitions and analysts", async () => {
      const missingDefinition = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [{ testDefinitionId: 999999999, analystId: analyst.userId }],
        });
      expect(missingDefinition.status).toBe(404);

      const inactiveDefinition = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [
            { testDefinitionId: inactiveDefinitionId, analystId: analyst.userId },
          ],
        });
      expect(inactiveDefinition.status).toBe(400);
      expect(inactiveDefinition.body.message).toContain("inactive");

      const missingAnalyst = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [{ testDefinitionId: microDefinitionId, analystId: 999999999 }],
        });
      expect(missingAnalyst.status).toBe(404);

      const wrongRole = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [{ testDefinitionId: microDefinitionId, analystId: admin.userId }],
        });
      expect(wrongRole.status).toBe(400);
      expect(wrongRole.body.message).toContain("not an analyst");

      const detail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(staff.token));
      expect(detail.body.data).toMatchObject({
        status: "REGISTERED",
        version: 2,
        tests: [],
      });
    });

    it("rejects a stale version when assigning", async () => {
      const stale = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 1,
          tests: [{ testDefinitionId: microDefinitionId, analystId: analyst.userId }],
        });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe("VERSION_CONFLICT");
    });

    it("assigns tests with a frozen parameter snapshot and updates the status", async () => {
      const response = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 2,
          tests: [
            { testDefinitionId: microDefinitionId, analystId: analyst.userId },
            { testDefinitionId: phDefinitionId, analystId: analyst.userId },
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "TESTS_ASSIGNED",
        version: 3,
      });
      expect(response.body.data.tests).toHaveLength(2);

      const micro = response.body.data.tests.find(
        (test: { snapshotCode: string }) => test.snapshotCode === "MICRO-TVC",
      );
      expect(micro).toMatchObject({
        status: "ASSIGNED",
        testDefinitionId: microDefinitionId,
        snapshotName: "Total Viable Count",
        snapshotMethod: "ISO 4833-1",
        analyst: { id: analyst.userId, email: "analyst1.analyst@lims.demo" },
        assignedBy: { id: admin.userId, fullName: "Ada Admin" },
        supersedesId: null,
      });
      expect(micro.parameterSnapshot).toHaveLength(2);
      expect(micro.parameterSnapshot[0]).toMatchObject({
        name: "Total viable count",
        unit: "CFU/g",
        dataType: "NUMERIC",
        minValue: "0",
        maxValue: "100000",
        sortOrder: 1,
      });
      expect(micro.parameterSnapshot[1]).toMatchObject({
        name: "Incubation temperature",
        unit: "C",
        minValue: "30",
        maxValue: "30",
        sortOrder: 2,
      });
    });

    it("shows the assigned sample to the analyst", async () => {
      const list = await request(app)
        .get("/api/samples")
        .query({ search: sampleRef })
        .set(bearer(analyst.token));
      expect(list.status).toBe(200);
      expect(list.body.data.map((sample: { id: number }) => sample.id)).toContain(sampleId);

      const detail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(analyst.token));
      expect(detail.status).toBe(200);
      expect(detail.body.data.tests).toHaveLength(2);
    });

    it("lets more tests be assigned while TESTS_ASSIGNED and blocks duplicates", async () => {
      const added = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 3,
          tests: [{ testDefinitionId: moistureDefinitionId, analystId: analyst.userId }],
        });
      expect(added.status).toBe(200);
      expect(added.body.data).toMatchObject({
        status: "TESTS_ASSIGNED",
        version: 4,
      });
      expect(added.body.data.tests).toHaveLength(3);

      const duplicate = await request(app)
        .post(`/api/samples/${sampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 4,
          tests: [{ testDefinitionId: phDefinitionId, analystId: analyst.userId }],
        });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe("CONFLICT");
      expect(duplicate.body.message).toContain("already assigned");

      const detail = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(staff.token));
      expect(detail.body.data.version).toBe(4);
      expect(detail.body.data.tests).toHaveLength(3);
    });

    it("blocks sample edits once tests are assigned", async () => {
      const response = await request(app)
        .patch(`/api/samples/${sampleId}`)
        .set(bearer(staff.token))
        .send({ version: 4, name: "Should not change" });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("INVALID_TRANSITION");
    });

    it("freezes snapshots when the definition is edited later", async () => {
      const definition = await request(app)
        .post("/api/test-definitions")
        .set(bearer(admin.token))
        .send({
          code: `E2E-SNAP-${SUFFIX}`,
          name: "Snapshot test definition",
          parameters: [
            { name: "Marker", unit: "u", dataType: "NUMERIC", minValue: 0, maxValue: 10 },
          ],
        });
      expect(definition.status).toBe(201);
      const definitionId = definition.body.data.id as number;
      cleanup.definitionIds.push(definitionId);

      const second = await request(app)
        .post("/api/samples")
        .set(bearer(staff.token))
        .send({
          name: `E2E Snapshot Sample ${SUFFIX}`,
          customerId: otherCustomerId,
          customerSampleRef: `SNAP-${SUFFIX}`,
          collectionDate: dateOffset(-1),
          receivedDate: today,
          sampleType: "Water",
          quantity: "500",
          unit: "mL",
        });
      expect(second.status).toBe(201);
      const secondSampleId = second.body.data.id as number;
      cleanup.sampleIds.push(secondSampleId);

      const assigned = await request(app)
        .post(`/api/samples/${secondSampleId}/tests`)
        .set(bearer(admin.token))
        .send({
          version: 1,
          tests: [{ testDefinitionId: definitionId, analystId: analyst.userId }],
        });
      expect(assigned.status).toBe(200);

      const changed = await request(app)
        .patch(`/api/test-definitions/${definitionId}`)
        .set(bearer(admin.token))
        .send({
          parameters: [
            { name: "Marker", unit: "u", dataType: "NUMERIC", minValue: 5, maxValue: 20 },
          ],
        });
      expect(changed.status).toBe(200);
      expect(Number(changed.body.data.parameters[0].minValue)).toBe(5);
      expect(Number(changed.body.data.parameters[0].maxValue)).toBe(20);

      const detail = await request(app)
        .get(`/api/samples/${secondSampleId}`)
        .set(bearer(staff.token));
      expect(detail.body.data.tests[0].parameterSnapshot[0]).toMatchObject({
        name: "Marker",
        unit: "u",
        minValue: "0",
        maxValue: "10",
      });
    });
  });

  describe("audit trail", () => {
    it("records registration, update and assignment for the sample", async () => {
      const response = await request(app)
        .get("/api/activity-logs")
        .query({ entityType: "SAMPLE", entityId: sampleId, pageSize: 50 })
        .set(bearer(admin.token));

      expect(response.status).toBe(200);
      const actions = response.body.data.map((log: { action: string }) => log.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          "SAMPLE_REGISTERED",
          "SAMPLE_UPDATED",
          "SAMPLE_TESTS_ASSIGNED",
        ]),
      );

      const registered = response.body.data.find(
        (log: { action: string }) => log.action === "SAMPLE_REGISTERED",
      );
      expect(registered.actor.email).toBe("staff1.labstaff@lims.demo");
      expect(registered.after).toMatchObject({ status: "REGISTERED", version: 1 });

      const assigned = response.body.data.find(
        (log: { action: string; after?: { version?: number } }) =>
          log.action === "SAMPLE_TESTS_ASSIGNED" && log.after?.version === 3,
      );
      expect(assigned.before).toMatchObject({ status: "REGISTERED", version: 2 });
      expect(assigned.after).toMatchObject({ status: "TESTS_ASSIGNED", version: 3 });
    });
  });
});
