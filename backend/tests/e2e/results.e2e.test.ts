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
  testIds: [] as number[],
};

type Account = { token: string; userId: number };

async function login(email: string): Promise<Account> {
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

type TestBody = {
  id: number;
  status: string;
  version: number;
  snapshotCode: string;
  result: {
    id: number;
    version: number;
    observations: string | null;
    values: Array<{
      parameterName: string;
      unit: string | null;
      dataType: "NUMERIC" | "TEXT";
      minValue: string | null;
      maxValue: string | null;
      valueText: string;
      valueNumeric: string | null;
      isOutOfSpec: boolean;
    }>;
  } | null;
  revisions: Array<{
    revisionNumber: number;
    decision: string | null;
    comment: string | null;
    snapshot: {
      observations: string | null;
      values: Array<{
        parameterName: string;
        valueText: string;
        valueNumeric: string | null;
        isOutOfSpec: boolean;
      }>;
    };
  }>;
};

describe("Result entry and submission (e2e)", () => {
  let admin: Account;
  let staff: Account;
  let analyst: Account;
  let reviewer: Account;

  let sampleId = 0;
  let moistureTestId = 0;
  let phTestId = 0;

  beforeAll(async () => {
    await prisma.$connect();
    admin = await login("admin@lims.demo");
    staff = await login("staff1.labstaff@lims.demo");
    analyst = await login("analyst1.analyst@lims.demo");
    reviewer = await login("reviewer1.reviewer@lims.demo");

    const customer = await prisma.customer.findFirst({
      where: { isActive: true },
      orderBy: { id: "asc" },
      select: { id: true },
    });
    if (!customer) {
      throw new Error("No active customer for result e2e tests");
    }

    const definitions = await request(app)
      .get("/api/test-definitions")
      .query({ pageSize: 50 })
      .set(bearer(staff.token));
    const findDefinition = (code: string) => {
      const found = definitions.body.data.find(
        (definition: { code: string }) => definition.code === code,
      );
      if (!found) {
        throw new Error(`Test definition ${code} not found`);
      }
      return found.id as number;
    };
    const moistureDefinitionId = findDefinition("CHEM-MOIST");
    const phDefinitionId = findDefinition("CHEM-PH");

    const created = await request(app)
      .post("/api/samples")
      .set(bearer(staff.token))
      .send({
        name: `E2E Results Sample ${SUFFIX}`,
        customerId: customer.id,
        customerSampleRef: `RES-${SUFFIX}`,
        collectionDate: dateOffset(-1),
        receivedDate: dateOffset(0),
        sampleType: "Food",
        quantity: "250",
        unit: "g",
      });
    expect(created.status).toBe(201);
    sampleId = created.body.data.id as number;
    cleanup.sampleIds.push(sampleId);

    const assigned = await request(app)
      .post(`/api/samples/${sampleId}/tests`)
      .set(bearer(admin.token))
      .send({
        version: 1,
        tests: [
          { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
          { testDefinitionId: phDefinitionId, analystId: analyst.userId },
        ],
      });
    expect(assigned.status).toBe(200);
    const moisture = assigned.body.data.tests.find(
      (test: { snapshotCode: string }) => test.snapshotCode === "CHEM-MOIST",
    );
    const ph = assigned.body.data.tests.find(
      (test: { snapshotCode: string }) => test.snapshotCode === "CHEM-PH",
    );
    moistureTestId = moisture.id;
    phTestId = ph.id;
    cleanup.testIds.push(moistureTestId, phTestId);
  });

  afterAll(async () => {
    const sampleEntityIds = cleanup.sampleIds.map(String);
    const testEntityIds = cleanup.testIds.map(String);

    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { entityType: "SAMPLE", entityId: { in: sampleEntityIds } },
          { entityType: "SAMPLE_TEST", entityId: { in: testEntityIds } },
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
        ],
      },
    });
    await prisma.resultValue.deleteMany({
      where: { testResult: { sampleTestId: { in: cleanup.testIds } } },
    });
    await prisma.resultRevision.deleteMany({
      where: { sampleTestId: { in: cleanup.testIds } },
    });
    await prisma.testResult.deleteMany({
      where: { sampleTestId: { in: cleanup.testIds } },
    });
    await prisma.sampleTest.deleteMany({
      where: { sampleId: { in: cleanup.sampleIds } },
    });
    await prisma.sample.deleteMany({ where: { id: { in: cleanup.sampleIds } } });
    await prisma.$disconnect();
  });

  describe("access and reads", () => {
    it("requires authentication and restricts writes to the ANALYST role", async () => {
      const noToken = await request(app).get("/api/sample-tests");
      expect(noToken.status).toBe(401);

      const unauthWrite = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .send({ version: 1, values: [] });
      expect(unauthWrite.status).toBe(401);

      for (const account of [admin, staff, reviewer]) {
        const draft = await request(app)
          .put(`/api/sample-tests/${moistureTestId}/result`)
          .set(bearer(account.token))
          .send({ version: 1, values: [] });
        expect(draft.status).toBe(403);

        const submit = await request(app)
          .post(`/api/sample-tests/${moistureTestId}/submit`)
          .set(bearer(account.token))
          .send({ version: 1 });
        expect(submit.status).toBe(403);
      }
    });

    it("lets analysts and staff/reviewers read assigned tests with snapshots", async () => {
      const asAnalyst = await request(app)
        .get(`/api/sample-tests/${moistureTestId}`)
        .set(bearer(analyst.token));
      expect(asAnalyst.status).toBe(200);
      expect(asAnalyst.body.data).toMatchObject({
        id: moistureTestId,
        status: "ASSIGNED",
        version: 1,
        snapshotCode: "CHEM-MOIST",
        sample: { id: sampleId, status: "TESTS_ASSIGNED" },
        result: null,
        revisions: [],
      });
      expect(asAnalyst.body.data.sample.code).toMatch(/^LAB-\d{4}-\d{6}$/);
      expect(asAnalyst.body.data.parameterSnapshot).toEqual([
        {
          name: "Moisture",
          unit: "%",
          dataType: "NUMERIC",
          minValue: "0",
          maxValue: "14",
          sortOrder: 1,
        },
        {
          name: "Appearance",
          unit: null,
          dataType: "TEXT",
          minValue: null,
          maxValue: null,
          sortOrder: 2,
        },
      ]);

      for (const account of [staff, reviewer]) {
        const response = await request(app)
          .get(`/api/sample-tests/${moistureTestId}`)
          .set(bearer(account.token));
        expect(response.status).toBe(200);
        expect(response.body.data.id).toBe(moistureTestId);
      }

      const missing = await request(app)
        .get("/api/sample-tests/999999999")
        .set(bearer(analyst.token));
      expect(missing.status).toBe(404);
    });

    it("lists tests for analysts with filters and pagination", async () => {
      const list = await request(app)
        .get("/api/sample-tests")
        .query({ sampleId, status: "ASSIGNED" })
        .set(bearer(analyst.token));
      expect(list.status).toBe(200);
      expect(list.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 2 });
      for (const item of list.body.data as Array<{
        sample: { id: number };
        hasResult: boolean;
        outOfSpecCount: number;
      }>) {
        expect(item.sample.id).toBe(sampleId);
        expect(item.hasResult).toBe(false);
        expect(item.outOfSpecCount).toBe(0);
      }

      const badStatus = await request(app)
        .get("/api/sample-tests")
        .query({ status: "DONE" })
        .set(bearer(analyst.token));
      expect(badStatus.status).toBe(400);

      const oversized = await request(app)
        .get("/api/sample-tests")
        .query({ pageSize: 101 })
        .set(bearer(analyst.token));
      expect(oversized.status).toBe(400);
    });
  });

  describe("draft entry", () => {
    it("saves a partial draft, moves the test to DRAFT and the sample to IN_TESTING", async () => {
      const response = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 1,
          observations: "  First reading  ",
          values: [{ parameterName: "Moisture", value: 12.4 }],
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "DRAFT",
        version: 2,
        result: {
          sampleTestId: moistureTestId,
          observations: "First reading",
          version: 1,
          enteredBy: { id: analyst.userId, fullName: "Ari Analyst" },
        },
        revisions: [],
      });
      expect(response.body.data.result.values).toEqual([
        expect.objectContaining({
          parameterName: "Moisture",
          unit: "%",
          dataType: "NUMERIC",
          minValue: "0",
          maxValue: "14",
          valueText: "12.4",
          valueNumeric: "12.4",
          isOutOfSpec: false,
        }),
      ]);
      expect(response.body.data.sample.status).toBe("IN_TESTING");

      const sample = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(staff.token));
      expect(sample.body.data).toMatchObject({ status: "IN_TESTING", version: 3 });
    });

    it("rejects invalid draft payloads without changing the test", async () => {
      const cases: Array<{ body: Record<string, unknown>; fragment: string }> = [
        {
          body: {
            version: 2,
            values: [{ parameterName: "Colour", value: "Green" }],
          },
          fragment: "Unknown parameter",
        },
        {
          body: {
            version: 2,
            values: [
              { parameterName: "Moisture", value: "12" },
              { parameterName: "moisture", value: "13" },
            ],
          },
          fragment: "Duplicate",
        },
        {
          body: { version: 2, values: [{ parameterName: "Moisture", value: "12.1234567" }] },
          fragment: "decimal",
        },
        {
          body: { version: 2, values: [{ parameterName: "Moisture", value: "abc" }] },
          fragment: "decimal",
        },
        {
          body: {
            version: 2,
            values: [{ parameterName: "Appearance", value: "x".repeat(1001) }],
          },
          fragment: "",
        },
        {
          body: { version: 2, values: [], status: "SUBMITTED" },
          fragment: "",
        },
        {
          body: { version: 2, values: [], observations: "x".repeat(4001) },
          fragment: "",
        },
      ];

      for (const testCase of cases) {
        const response = await request(app)
          .put(`/api/sample-tests/${moistureTestId}/result`)
          .set(bearer(analyst.token))
          .send(testCase.body);
        expect(response.status).toBe(400);
        expect(response.body.code).toBe("VALIDATION_ERROR");
        if (testCase.fragment) {
          expect(JSON.stringify(response.body)).toContain(testCase.fragment);
        }
      }

      const missingVersion = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({ values: [] });
      expect(missingVersion.status).toBe(400);

      const detail = await request(app)
        .get(`/api/sample-tests/${moistureTestId}`)
        .set(bearer(analyst.token));
      expect(detail.body.data).toMatchObject({ status: "DRAFT", version: 2 });
      expect(detail.body.data.result.values).toHaveLength(1);
    });

    it("rejects a stale version with VERSION_CONFLICT", async () => {
      const stale = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({ version: 1, values: [] });
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe("VERSION_CONFLICT");
      expect(stale.body.details).toMatchObject({ currentVersion: 2 });
    });

    it("replaces draft values, flags out-of-spec numerics and matches names case-insensitively", async () => {
      const response = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 2,
          observations: null,
          values: [
            { parameterName: "appearance", value: "  Cloudy  " },
            { parameterName: "MOISTURE", value: "14.000001" },
          ],
        });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "DRAFT",
        version: 3,
        result: {
          observations: null,
          version: 2,
        },
        revisions: [],
      });
      expect(response.body.data.result.values).toEqual([
        expect.objectContaining({
          parameterName: "Moisture",
          valueText: "14.000001",
          valueNumeric: "14.000001",
          isOutOfSpec: true,
        }),
        expect.objectContaining({
          parameterName: "Appearance",
          dataType: "TEXT",
          valueText: "Cloudy",
          valueNumeric: null,
          isOutOfSpec: false,
        }),
      ]);
    });

    it("keeps the sample IN_TESTING while another test is submitted", async () => {
      const draft = await request(app)
        .put(`/api/sample-tests/${phTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 1,
          values: [{ parameterName: "pH", value: "7.05" }],
        });
      expect(draft.status).toBe(200);
      expect(draft.body.data).toMatchObject({ status: "DRAFT", version: 2 });

      const submitted = await request(app)
        .post(`/api/sample-tests/${phTestId}/submit`)
        .set(bearer(analyst.token))
        .send({ version: 2 });
      expect(submitted.status).toBe(200);
      expect(submitted.body.data).toMatchObject({
        status: "SUBMITTED",
        version: 3,
        sample: { status: "IN_TESTING" },
      });
      expect(submitted.body.data.submittedAt).toEqual(expect.any(String));
      expect(submitted.body.data.revisions).toHaveLength(1);
      expect(submitted.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: null,
        comment: null,
        reviewer: null,
        decidedAt: null,
      });
      expect(submitted.body.data.revisions[0].snapshot).toEqual({
        observations: null,
        values: [
          {
            parameterName: "pH",
            unit: "pH units",
            dataType: "NUMERIC",
            minValue: "6.5",
            maxValue: "7.5",
            valueText: "7.05",
            valueNumeric: "7.05",
            isOutOfSpec: false,
            sortOrder: 1,
          },
        ],
      });
    });
  });

  describe("submission", () => {
    it("rejects submitting while required parameters are missing", async () => {
      // Remove Appearance from the draft, leaving Moisture only.
      const partial = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 3,
          observations: "Incomplete draft",
          values: [{ parameterName: "Moisture", value: "12.4" }],
        });
      expect(partial.status).toBe(200);
      expect(partial.body.data.version).toBe(4);

      const submit = await request(app)
        .post(`/api/sample-tests/${moistureTestId}/submit`)
        .set(bearer(analyst.token))
        .send({ version: 4 });
      expect(submit.status).toBe(400);
      expect(submit.body.code).toBe("VALIDATION_ERROR");
      expect(submit.body.message).toContain("Appearance");
      expect(submit.body.details).toEqual({ missing: ["Appearance"] });

      const detail = await request(app)
        .get(`/api/sample-tests/${moistureTestId}`)
        .set(bearer(analyst.token));
      expect(detail.body.data).toMatchObject({ status: "DRAFT", version: 4 });
      expect(detail.body.data.revisions).toHaveLength(0);
    });

    it("submits a complete draft, freezes a revision and moves the sample UNDER_REVIEW", async () => {
      const saved = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 4,
          observations: "Out-of-spec moisture confirmed.",
          values: [
            { parameterName: "Moisture", value: "14.5" },
            { parameterName: "Appearance", value: "Cloudy" },
          ],
        });
      expect(saved.status).toBe(200);
      expect(saved.body.data.version).toBe(5);

      const staleSubmit = await request(app)
        .post(`/api/sample-tests/${moistureTestId}/submit`)
        .set(bearer(analyst.token))
        .send({ version: 4 });
      expect(staleSubmit.status).toBe(409);
      expect(staleSubmit.body.code).toBe("VERSION_CONFLICT");

      const submitted = await request(app)
        .post(`/api/sample-tests/${moistureTestId}/submit`)
        .set(bearer(analyst.token))
        .send({ version: 5 });
      expect(submitted.status).toBe(200);
      expect(submitted.body.data).toMatchObject({
        status: "SUBMITTED",
        version: 6,
        sample: { status: "UNDER_REVIEW" },
      });
      expect(submitted.body.data.revisions).toHaveLength(1);
      expect(submitted.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: null,
        submittedBy: { id: analyst.userId },
      });
      expect(submitted.body.data.revisions[0].snapshot).toEqual({
        observations: "Out-of-spec moisture confirmed.",
        values: [
          {
            parameterName: "Moisture",
            unit: "%",
            dataType: "NUMERIC",
            minValue: "0",
            maxValue: "14",
            valueText: "14.5",
            valueNumeric: "14.5",
            isOutOfSpec: true,
            sortOrder: 1,
          },
          {
            parameterName: "Appearance",
            unit: null,
            dataType: "TEXT",
            minValue: null,
            maxValue: null,
            valueText: "Cloudy",
            valueNumeric: null,
            isOutOfSpec: false,
            sortOrder: 2,
          },
        ],
      });

      const sample = await request(app)
        .get(`/api/samples/${sampleId}`)
        .set(bearer(staff.token));
      expect(sample.body.data.status).toBe("UNDER_REVIEW");
    });

    it("blocks edits and resubmission after submission", async () => {
      const edit = await request(app)
        .put(`/api/sample-tests/${moistureTestId}/result`)
        .set(bearer(analyst.token))
        .send({
          version: 6,
          values: [{ parameterName: "Moisture", value: "1" }],
        });
      expect(edit.status).toBe(409);
      expect(edit.body.code).toBe("INVALID_TRANSITION");

      const editPh = await request(app)
        .put(`/api/sample-tests/${phTestId}/result`)
        .set(bearer(analyst.token))
        .send({ version: 3, values: [{ parameterName: "pH", value: "7" }] });
      expect(editPh.status).toBe(409);
      expect(editPh.body.code).toBe("INVALID_TRANSITION");

      const resubmit = await request(app)
        .post(`/api/sample-tests/${moistureTestId}/submit`)
        .set(bearer(analyst.token))
        .send({ version: 6 });
      expect(resubmit.status).toBe(409);
      expect(resubmit.body.code).toBe("INVALID_TRANSITION");

      const detail = await request(app)
        .get(`/api/sample-tests/${moistureTestId}`)
        .set(bearer(analyst.token));
      expect(detail.body.data.result.values[0].valueText).toBe("14.5");
      expect(detail.body.data.revisions).toHaveLength(1);
    });
  });

  describe("listing, scoping and audit", () => {
    it("reports result state and out-of-spec counts in the list", async () => {
      const response = await request(app)
        .get("/api/sample-tests")
        .query({ sampleId, status: "SUBMITTED" })
        .set(bearer(analyst.token));
      expect(response.status).toBe(200);
      expect(response.body.meta.total).toBe(2);

      const byCode = new Map(
        (response.body.data as Array<{
          snapshotCode: string;
          hasResult: boolean;
          outOfSpecCount: number;
        }>).map((item) => [item.snapshotCode, item]),
      );
      expect(byCode.get("CHEM-MOIST")).toMatchObject({
        hasResult: true,
        outOfSpecCount: 1,
      });
      expect(byCode.get("CHEM-PH")).toMatchObject({
        hasResult: true,
        outOfSpecCount: 0,
      });

      const search = await request(app)
        .get("/api/sample-tests")
        .query({ search: "CHEM-PH", sampleId })
        .set(bearer(analyst.token));
      expect(search.status).toBe(200);
      expect(search.body.meta.total).toBe(1);
    });

    it("records draft, submission and sample status audit entries", async () => {
      const testLogs = await request(app)
        .get("/api/activity-logs")
        .query({
          entityType: "SAMPLE_TEST",
          entityId: String(moistureTestId),
          pageSize: 50,
        })
        .set(bearer(admin.token));
      expect(testLogs.status).toBe(200);
      const testActions = testLogs.body.data.map(
        (log: { action: string }) => log.action,
      );
      expect(testActions.filter((action: string) => action === "RESULT_DRAFT_SAVED"))
        .toHaveLength(4);
      expect(
        testActions.filter((action: string) => action === "RESULT_SUBMITTED"),
      ).toHaveLength(1);

      const submitted = testLogs.body.data.find(
        (log: { action: string }) => log.action === "RESULT_SUBMITTED",
      );
      expect(submitted.actor.email).toBe("analyst1.analyst@lims.demo");
      expect(submitted.before).toMatchObject({
        status: "DRAFT",
        version: 5,
        observations: "Out-of-spec moisture confirmed.",
      });
      expect(submitted.after).toMatchObject({
        status: "SUBMITTED",
        version: 6,
        revisionNumber: 1,
      });
      expect(submitted.after.values).toEqual([
        { parameterName: "Moisture", valueText: "14.5", isOutOfSpec: true },
        { parameterName: "Appearance", valueText: "Cloudy", isOutOfSpec: false },
      ]);

      const sampleLogs = await request(app)
        .get("/api/activity-logs")
        .query({
          entityType: "SAMPLE",
          entityId: String(sampleId),
          pageSize: 50,
        })
        .set(bearer(admin.token));
      expect(sampleLogs.status).toBe(200);
      const transitions = sampleLogs.body.data
        .filter(
          (log: { action: string }) => log.action === "SAMPLE_STATUS_CHANGED",
        )
        .map(
          (log: {
            before: { status: string };
            after: { status: string };
          }) => `${log.before.status}->${log.after.status}`,
        );
      expect(transitions).toEqual([
        "IN_TESTING->UNDER_REVIEW",
        "TESTS_ASSIGNED->IN_TESTING",
      ]);
    });
  });
});
