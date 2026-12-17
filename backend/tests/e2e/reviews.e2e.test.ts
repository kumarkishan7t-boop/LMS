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

describe("Technical review and retest (e2e)", () => {
  let admin: Account;
  let staff: Account;
  let analyst: Account;
  let reviewer: Account;

  let activeCustomerId = 0;
  let phDefinitionId = 0;
  let moistureDefinitionId = 0;
  let proteinDefinitionId = 0;

  async function createSample(tag: string): Promise<number> {
    const response = await request(app)
      .post("/api/samples")
      .set(bearer(staff.token))
      .send({
        name: `E2E Review ${tag} ${SUFFIX}`,
        customerId: activeCustomerId,
        customerSampleRef: `REV-${tag}-${SUFFIX}`,
        collectionDate: dateOffset(-1),
        receivedDate: dateOffset(0),
        sampleType: "Food",
        quantity: "100",
        unit: "g",
      });
    expect(response.status).toBe(201);
    const id = response.body.data.id as number;
    cleanup.sampleIds.push(id);
    return id;
  }

  function assignTests(
    sampleId: number,
    version: number,
    tests: Array<{ testDefinitionId: number; analystId: number }>,
  ) {
    return request(app)
      .post(`/api/samples/${sampleId}/tests`)
      .set(bearer(admin.token))
      .send({ version, tests });
  }

  function trackTestIds(tests: Array<{ id: number }>): void {
    for (const test of tests) {
      if (!cleanup.testIds.includes(test.id)) {
        cleanup.testIds.push(test.id);
      }
    }
  }

  function saveDraft(
    testId: number,
    version: number,
    values: Array<{ parameterName: string; value: string }>,
    observations?: string,
  ) {
    return request(app)
      .put(`/api/sample-tests/${testId}/result`)
      .set(bearer(analyst.token))
      .send({ version, observations, values });
  }

  function submit(testId: number, version: number) {
    return request(app)
      .post(`/api/sample-tests/${testId}/submit`)
      .set(bearer(analyst.token))
      .send({ version });
  }

  function review(
    testId: number,
    version: number,
    decision: string,
    comment?: string,
  ) {
    const body: Record<string, unknown> = { version, decision };
    if (comment !== undefined) {
      body.comment = comment;
    }
    return request(app)
      .post(`/api/sample-tests/${testId}/review`)
      .set(bearer(reviewer.token))
      .send(body);
  }

  async function getSample(sampleId: number) {
    const response = await request(app)
      .get(`/api/samples/${sampleId}`)
      .set(bearer(staff.token));
    expect(response.status).toBe(200);
    return response.body.data;
  }

  async function getTest(testId: number, account = analyst) {
    const response = await request(app)
      .get(`/api/sample-tests/${testId}`)
      .set(bearer(account.token));
    expect(response.status).toBe(200);
    return response.body.data;
  }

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
      throw new Error("No active customer for review e2e tests");
    }
    activeCustomerId = customer.id;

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
    phDefinitionId = findDefinition("CHEM-PH");
    moistureDefinitionId = findDefinition("CHEM-MOIST");
    proteinDefinitionId = findDefinition("CHEM-PROT");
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
    // Break one-to-one supersession links before deleting test rows.
    await prisma.sampleTest.updateMany({
      where: { sampleId: { in: cleanup.sampleIds } },
      data: { supersedesId: null },
    });
    await prisma.sampleTest.deleteMany({
      where: { sampleId: { in: cleanup.sampleIds } },
    });
    await prisma.sample.deleteMany({ where: { id: { in: cleanup.sampleIds } } });
    await prisma.$disconnect();
  });

  describe("review decision and correction loop", () => {
    let sampleId = 0;
    let testId = 0;

    beforeAll(async () => {
      sampleId = await createSample("CORRECTION");
      const assigned = await assignTests(sampleId, 1, [
        { testDefinitionId: phDefinitionId, analystId: analyst.userId },
      ]);
      expect(assigned.status).toBe(200);
      trackTestIds(assigned.body.data.tests);
      testId = assigned.body.data.tests[0].id;
    });

    it("submits a first revision", async () => {
      const draft = await saveDraft(
        testId,
        1,
        [{ parameterName: "pH", value: "7.6" }],
        "Initial pH run",
      );
      expect(draft.status).toBe(200);
      expect(draft.body.data).toMatchObject({
        status: "DRAFT",
        version: 2,
        sample: { status: "IN_TESTING" },
      });

      const submitted = await submit(testId, 2);
      expect(submitted.status).toBe(200);
      expect(submitted.body.data).toMatchObject({
        status: "SUBMITTED",
        version: 3,
        sample: { status: "UNDER_REVIEW" },
      });
      expect(submitted.body.data.revisions).toHaveLength(1);
      expect(submitted.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: null,
        reviewer: null,
        comment: null,
      });
    });

    it("restricts reviews to REVIEWER and validates the payload", async () => {
      const noToken = await request(app)
        .post(`/api/sample-tests/${testId}/review`)
        .send({ version: 3, decision: "APPROVED" });
      expect(noToken.status).toBe(401);

      for (const account of [admin, staff, analyst]) {
        const forbidden = await request(app)
          .post(`/api/sample-tests/${testId}/review`)
          .set(bearer(account.token))
          .send({ version: 3, decision: "APPROVED" });
        expect(forbidden.status).toBe(403);
      }

      const missingComment = await request(app)
        .post(`/api/sample-tests/${testId}/review`)
        .set(bearer(reviewer.token))
        .send({ version: 3, decision: "REJECTED" });
      expect(missingComment.status).toBe(400);
      expect(JSON.stringify(missingComment.body)).toContain("comment is required");

      const blankComment = await request(app)
        .post(`/api/sample-tests/${testId}/review`)
        .set(bearer(reviewer.token))
        .send({ version: 3, decision: "CORRECTION_REQUESTED", comment: "   " });
      expect(blankComment.status).toBe(400);

      const badDecision = await request(app)
        .post(`/api/sample-tests/${testId}/review`)
        .set(bearer(reviewer.token))
        .send({ version: 3, decision: "APPROVE" });
      expect(badDecision.status).toBe(400);

      const unknownField = await request(app)
        .post(`/api/sample-tests/${testId}/review`)
        .set(bearer(reviewer.token))
        .send({ version: 3, decision: "APPROVED", status: "APPROVED" });
      expect(unknownField.status).toBe(400);

      const unchanged = await getTest(testId);
      expect(unchanged).toMatchObject({ status: "SUBMITTED", version: 3 });
      expect(unchanged.revisions[0].decision).toBeNull();
    });

    it("rejects stale versions and non-submitted tests", async () => {
      const stale = await review(testId, 2, "APPROVED");
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe("VERSION_CONFLICT");
      expect(stale.body.details).toMatchObject({ currentVersion: 3 });

      const detail = await getTest(testId);
      expect(detail.status).toBe("SUBMITTED");
      expect(detail.revisions[0].decision).toBeNull();
    });

    it("requests correction with a comment and moves the sample back to IN_TESTING", async () => {
      const response = await review(
        testId,
        3,
        "CORRECTION_REQUESTED",
        "  Recalibrate the pH meter and resubmit.  ",
      );
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "CORRECTION_REQUESTED",
        version: 4,
        sample: { id: sampleId, status: "IN_TESTING" },
      });
      expect(response.body.data.decidedAt).toEqual(expect.any(String));

      const revision = response.body.data.revisions[0];
      expect(revision).toMatchObject({
        revisionNumber: 1,
        decision: "CORRECTION_REQUESTED",
        comment: "Recalibrate the pH meter and resubmit.",
        reviewer: { id: reviewer.userId, fullName: "Riley Reviewer" },
      });
      expect(revision.decidedAt).toEqual(expect.any(String));
      expect(revision.snapshot.values[0]).toMatchObject({
        parameterName: "pH",
        valueText: "7.6",
        isOutOfSpec: true,
      });

      const again = await review(testId, 4, "APPROVED");
      expect(again.status).toBe(409);
      expect(again.body.code).toBe("INVALID_TRANSITION");
    });

    it("lets the analyst edit a corrected result and submit revision 2", async () => {
      const draft = await saveDraft(
        testId,
        4,
        [{ parameterName: "pH", value: "7.1" }],
        "Recalibrated",
      );
      expect(draft.status).toBe(200);
      expect(draft.body.data).toMatchObject({
        status: "DRAFT",
        version: 5,
        sample: { status: "IN_TESTING" },
      });
      expect(draft.body.data.revisions).toHaveLength(1);
      expect(draft.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: "CORRECTION_REQUESTED",
        comment: "Recalibrate the pH meter and resubmit.",
      });

      const submitted = await submit(testId, 5);
      expect(submitted.status).toBe(200);
      expect(submitted.body.data).toMatchObject({
        status: "SUBMITTED",
        version: 6,
        sample: { status: "UNDER_REVIEW" },
      });
      expect(submitted.body.data.revisions).toHaveLength(2);
      expect(submitted.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: "CORRECTION_REQUESTED",
        comment: "Recalibrate the pH meter and resubmit.",
      });
      expect(submitted.body.data.revisions[1]).toMatchObject({
        revisionNumber: 2,
        decision: null,
        comment: null,
        reviewer: null,
        snapshot: {
          observations: "Recalibrated",
          values: [
            expect.objectContaining({
              parameterName: "pH",
              valueText: "7.1",
              isOutOfSpec: false,
            }),
          ],
        },
      });
    });

    it("approves revision 2 without a comment and moves the sample to APPROVED", async () => {
      const response = await review(testId, 6, "APPROVED");
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "APPROVED",
        version: 7,
        sample: { id: sampleId, status: "APPROVED" },
      });
      expect(response.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: "CORRECTION_REQUESTED",
      });
      expect(response.body.data.revisions[1]).toMatchObject({
        revisionNumber: 2,
        decision: "APPROVED",
        comment: null,
        reviewer: { id: reviewer.userId, fullName: "Riley Reviewer" },
      });
      expect(response.body.data.revisions[1].decidedAt).toEqual(expect.any(String));

      const lateDecision = await review(
        testId,
        7,
        "REJECTED",
        "Too late to change the decision",
      );
      expect(lateDecision.status).toBe(409);
      expect(lateDecision.body.code).toBe("INVALID_TRANSITION");

      const lateEdit = await saveDraft(testId, 7, [
        { parameterName: "pH", value: "7.2" },
      ]);
      expect(lateEdit.status).toBe(409);
      expect(lateEdit.body.code).toBe("INVALID_TRANSITION");

      const sample = await getSample(sampleId);
      expect(sample).toMatchObject({ status: "APPROVED", version: 7 });
    });

    it("audits review decisions and sample status transitions", async () => {
      const testLogs = await request(app)
        .get("/api/activity-logs")
        .query({
          entityType: "SAMPLE_TEST",
          entityId: String(testId),
          pageSize: 50,
        })
        .set(bearer(admin.token));
      expect(testLogs.status).toBe(200);
      const actions = testLogs.body.data.map(
        (log: { action: string }) => log.action,
      );
      expect(actions.filter((action: string) => action === "RESULT_DRAFT_SAVED"))
        .toHaveLength(2);
      expect(actions.filter((action: string) => action === "RESULT_SUBMITTED"))
        .toHaveLength(2);
      expect(actions).toEqual(
        expect.arrayContaining(["CORRECTION_REQUESTED", "RESULT_APPROVED"]),
      );

      const correction = testLogs.body.data.find(
        (log: { action: string }) => log.action === "CORRECTION_REQUESTED",
      );
      expect(correction.actor.email).toBe("reviewer1.reviewer@lims.demo");
      expect(correction.before).toMatchObject({
        status: "SUBMITTED",
        version: 3,
        revisionNumber: 1,
        decision: null,
      });
      expect(correction.after).toMatchObject({
        status: "CORRECTION_REQUESTED",
        version: 4,
        revisionNumber: 1,
        decision: "CORRECTION_REQUESTED",
        comment: "Recalibrate the pH meter and resubmit.",
      });

      const approved = testLogs.body.data.find(
        (log: { action: string }) => log.action === "RESULT_APPROVED",
      );
      expect(approved.after).toMatchObject({
        status: "APPROVED",
        version: 7,
        revisionNumber: 2,
        decision: "APPROVED",
        comment: null,
      });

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
          (log: { before: { status: string }; after: { status: string } }) =>
            `${log.before.status}->${log.after.status}`,
        );
      expect(transitions).toEqual([
        "UNDER_REVIEW->APPROVED",
        "IN_TESTING->UNDER_REVIEW",
        "UNDER_REVIEW->IN_TESTING",
        "IN_TESTING->UNDER_REVIEW",
        "TESTS_ASSIGNED->IN_TESTING",
      ]);
    });
  });

  describe("rejection and retest assignment", () => {
    let sampleId = 0;
    let rejectedTestId = 0;
    let retestId = 0;

    beforeAll(async () => {
      sampleId = await createSample("RETEST");
      const assigned = await assignTests(sampleId, 1, [
        { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
      ]);
      expect(assigned.status).toBe(200);
      trackTestIds(assigned.body.data.tests);
      rejectedTestId = assigned.body.data.tests[0].id;
    });

    it("rejects a submitted result with a mandatory comment", async () => {
      expect(
        (
          await saveDraft(
            rejectedTestId,
            1,
            [
              { parameterName: "Moisture", value: "15" },
              { parameterName: "Appearance", value: "Lumpy" },
            ],
            "First run",
          )
        ).status,
      ).toBe(200);
      expect((await submit(rejectedTestId, 2)).status).toBe(200);
      expect((await getSample(sampleId)).status).toBe("UNDER_REVIEW");

      const response = await review(
        rejectedTestId,
        3,
        "REJECTED",
        "Homogenisation error; retest required",
      );
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        status: "REJECTED",
        version: 4,
        sample: { id: sampleId, status: "TESTS_ASSIGNED" },
      });
      expect(response.body.data.revisions).toHaveLength(1);
      expect(response.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: "REJECTED",
        comment: "Homogenisation error; retest required",
        reviewer: { id: reviewer.userId },
      });

      const editRejected = await saveDraft(rejectedTestId, 4, [
        { parameterName: "Moisture", value: "12" },
      ]);
      expect(editRejected.status).toBe(409);
      expect(editRejected.body.code).toBe("INVALID_TRANSITION");

      const submitRejected = await submit(rejectedTestId, 4);
      expect(submitRejected.status).toBe(409);
      expect(submitRejected.body.code).toBe("INVALID_TRANSITION");
    });

    it("only lets ADMIN assign a retest and links it one-to-one", async () => {
      const sample = await getSample(sampleId);
      expect(sample).toMatchObject({ status: "TESTS_ASSIGNED", version: 5 });

      for (const account of [staff, analyst, reviewer]) {
        const forbidden = await request(app)
          .post(`/api/samples/${sampleId}/tests`)
          .set(bearer(account.token))
          .send({
            version: sample.version,
            tests: [
              { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
            ],
          });
        expect(forbidden.status).toBe(403);
      }

      const stale = await assignTests(sampleId, 4, [
        { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
      ]);
      expect(stale.status).toBe(409);
      expect(stale.body.code).toBe("VERSION_CONFLICT");
      expect(stale.body.details).toMatchObject({ currentVersion: 5 });

      const retest = await assignTests(sampleId, 5, [
        { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
      ]);
      expect(retest.status).toBe(200);
      trackTestIds(retest.body.data.tests);
      expect(retest.body.data).toMatchObject({
        status: "TESTS_ASSIGNED",
        version: 6,
      });
      expect(retest.body.data.tests).toHaveLength(2);

      const oldTest = retest.body.data.tests.find(
        (test: { id: number }) => test.id === rejectedTestId,
      );
      const newTest = retest.body.data.tests.find(
        (test: { id: number }) => test.id !== rejectedTestId,
      );
      retestId = newTest.id;
      expect(oldTest).toMatchObject({
        status: "REJECTED",
        version: 4,
        supersedesId: null,
      });
      expect(oldTest.supersededAt).toEqual(expect.any(String));
      expect(newTest).toMatchObject({
        status: "ASSIGNED",
        version: 1,
        snapshotCode: "CHEM-MOIST",
        supersedesId: rejectedTestId,
        supersededAt: null,
      });
      expect(newTest.parameterSnapshot).toEqual([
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

      // One-to-one supersession in the database.
      const oldRow = await prisma.sampleTest.findUnique({
        where: { id: rejectedTestId },
        include: { supersededBy: { select: { id: true } } },
      });
      expect(oldRow?.supersededBy?.id).toBe(retestId);

      // While the retest is active, the same definition cannot be assigned again.
      const duplicate = await assignTests(sampleId, 6, [
        { testDefinitionId: moistureDefinitionId, analystId: analyst.userId },
      ]);
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe("CONFLICT");
      expect(duplicate.body.message).toContain("already assigned");

      // The newly assigned analyst sees the retest and the old rejected test.
      const newDetail = await getTest(retestId);
      expect(newDetail).toMatchObject({
        status: "ASSIGNED",
        version: 1,
        supersedesId: rejectedTestId,
        sample: { id: sampleId, status: "TESTS_ASSIGNED" },
        result: null,
        revisions: [],
      });
      const oldDetail = await getTest(rejectedTestId);
      expect(oldDetail).toMatchObject({
        status: "REJECTED",
        supersedesId: null,
      });
      expect(oldDetail.supersededAt).toEqual(expect.any(String));
      expect(oldDetail.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: "REJECTED",
      });
    });

    it("runs the retest through draft, submission and approval ignoring the superseded test", async () => {
      const draft = await saveDraft(
        retestId,
        1,
        [
          { parameterName: "Moisture", value: "12.5" },
          { parameterName: "Appearance", value: "Smooth" },
        ],
        "Retest after homogenisation",
      );
      expect(draft.status).toBe(200);
      expect(draft.body.data).toMatchObject({
        status: "DRAFT",
        version: 2,
        sample: { status: "IN_TESTING" },
      });

      const submitted = await submit(retestId, 2);
      expect(submitted.status).toBe(200);
      expect(submitted.body.data).toMatchObject({
        status: "SUBMITTED",
        version: 3,
        sample: { status: "UNDER_REVIEW" },
      });
      expect(submitted.body.data.revisions).toHaveLength(1);
      expect(submitted.body.data.revisions[0]).toMatchObject({
        revisionNumber: 1,
        decision: null,
      });

      const approved = await review(
        retestId,
        3,
        "APPROVED",
        "Retest verified.",
      );
      expect(approved.status).toBe(200);
      expect(approved.body.data).toMatchObject({
        status: "APPROVED",
        version: 4,
        sample: { id: sampleId, status: "APPROVED" },
      });
      expect(approved.body.data.revisions[0]).toMatchObject({
        decision: "APPROVED",
        comment: "Retest verified.",
      });

      const sample = await getSample(sampleId);
      expect(sample).toMatchObject({ status: "APPROVED" });
      expect(sample.tests).toHaveLength(2);
      expect(
        sample.tests.find((test: { id: number }) => test.id === rejectedTestId),
      ).toMatchObject({ status: "REJECTED" });
      expect(
        sample.tests.find((test: { id: number }) => test.id === retestId),
      ).toMatchObject({ status: "APPROVED" });
    });

    it("audits the retest assignment", async () => {
      const logs = await request(app)
        .get("/api/activity-logs")
        .query({
          entityType: "SAMPLE_TEST",
          entityId: String(retestId),
          pageSize: 50,
        })
        .set(bearer(admin.token));
      expect(logs.status).toBe(200);
      const retestLog = logs.body.data.find(
        (log: { action: string }) => log.action === "RETEST_ASSIGNED",
      );
      expect(retestLog).toBeDefined();
      expect(retestLog.actor.email).toBe("staff1.labstaff@lims.demo");
      expect(retestLog.before).toMatchObject({
        id: rejectedTestId,
        sampleId,
        status: "REJECTED",
        supersededAt: null,
      });
      expect(retestLog.after).toMatchObject({
        id: retestId,
        sampleId,
        testDefinitionId: moistureDefinitionId,
        analystId: analyst.userId,
        snapshotCode: "CHEM-MOIST",
        status: "ASSIGNED",
        supersedesId: rejectedTestId,
      });

      const sampleLogs = await request(app)
        .get("/api/activity-logs")
        .query({
          entityType: "SAMPLE",
          entityId: String(sampleId),
          pageSize: 50,
        })
        .set(bearer(admin.token));
      const assignments = sampleLogs.body.data.filter(
        (log: { action: string }) => log.action === "SAMPLE_TESTS_ASSIGNED",
      );
      expect(assignments).toHaveLength(2);
    });
  });

  describe("retest while another test is approved", () => {
    let sampleId = 0;
    let phTestId = 0;
    let proteinTestId = 0;
    let proteinRetestId = 0;

    beforeAll(async () => {
      sampleId = await createSample("MULTI");
      const assigned = await assignTests(sampleId, 1, [
        { testDefinitionId: phDefinitionId, analystId: analyst.userId },
        { testDefinitionId: proteinDefinitionId, analystId: analyst.userId },
      ]);
      expect(assigned.status).toBe(200);
      trackTestIds(assigned.body.data.tests);
      phTestId = assigned.body.data.tests.find(
        (test: { snapshotCode: string }) => test.snapshotCode === "CHEM-PH",
      ).id;
      proteinTestId = assigned.body.data.tests.find(
        (test: { snapshotCode: string }) => test.snapshotCode === "CHEM-PROT",
      ).id;
    });

    it("derives status transitions across two tests with a rejection and retest", async () => {
      expect(
        (
          await saveDraft(phTestId, 1, [{ parameterName: "pH", value: "7.0" }])
        ).status,
      ).toBe(200);
      expect((await submit(phTestId, 2)).status).toBe(200);
      expect((await getSample(sampleId)).status).toBe("IN_TESTING");

      expect(
        (
          await saveDraft(proteinTestId, 1, [
            { parameterName: "Protein", value: "15" },
          ])
        ).status,
      ).toBe(200);
      expect((await submit(proteinTestId, 2)).status).toBe(200);
      expect(await getSample(sampleId)).toMatchObject({
        status: "UNDER_REVIEW",
        version: 4,
      });

      const approvedPh = await review(phTestId, 3, "APPROVED");
      expect(approvedPh.status).toBe(200);
      expect(approvedPh.body.data.sample.status).toBe("UNDER_REVIEW");

      const rejectedProtein = await review(
        proteinTestId,
        3,
        "REJECTED",
        "Protein digestion incomplete",
      );
      expect(rejectedProtein.status).toBe(200);
      expect(rejectedProtein.body.data.sample.status).toBe("IN_TESTING");
      expect(await getSample(sampleId)).toMatchObject({
        status: "IN_TESTING",
        version: 5,
      });
    });

    it("allows a retest while IN_TESTING and re-derives status from active tests", async () => {
      const retest = await assignTests(sampleId, 5, [
        { testDefinitionId: proteinDefinitionId, analystId: analyst.userId },
      ]);
      expect(retest.status).toBe(200);
      trackTestIds(retest.body.data.tests);
      expect(retest.body.data).toMatchObject({
        status: "IN_TESTING",
        version: 6,
      });
      const newTest = retest.body.data.tests.find(
        (test: { supersedesId: number | null }) =>
          test.supersedesId === proteinTestId,
      );
      expect(newTest).toBeDefined();
      proteinRetestId = newTest.id;

      expect(
        (
          await saveDraft(proteinRetestId, 1, [
            { parameterName: "Protein", value: "16.2" },
          ])
        ).status,
      ).toBe(200);
      expect(await getSample(sampleId)).toMatchObject({
        status: "IN_TESTING",
        version: 6,
      });

      const submitted = await submit(proteinRetestId, 2);
      expect(submitted.status).toBe(200);
      expect(submitted.body.data.sample.status).toBe("UNDER_REVIEW");
      expect(await getSample(sampleId)).toMatchObject({
        status: "UNDER_REVIEW",
        version: 7,
      });

      const approved = await review(
        proteinRetestId,
        3,
        "APPROVED",
        "Reproducible result.",
      );
      expect(approved.status).toBe(200);
      expect(approved.body.data.sample.status).toBe("APPROVED");
      expect(await getSample(sampleId)).toMatchObject({
        status: "APPROVED",
        version: 8,
      });
    });
  });
});
