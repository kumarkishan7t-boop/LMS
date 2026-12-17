import {
  Prisma,
  RoleName,
  SampleStatus,
  SampleTestStatus,
} from "@prisma/client";
import { recordAudit } from "../../common/audit";
import {
  endOfUtcDay,
  formatDateOnly,
  parseDateOnly,
  requireDateOnly,
} from "../../common/dates";
import {
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
  VersionConflictError,
} from "../../common/errors";
import {
  paginationArgs,
  paginationMeta,
  type PaginationInput,
} from "../../common/pagination";
import { prisma } from "../../common/prisma";
import { optionalText } from "../../common/validation";
import { deriveSampleStatusFromTests } from "../results/result.rules";
import { resultStatus } from "../results/result-status";
import { normalizeSnapshot } from "../samples/sample.snapshot";
import type {
  SampleAssignTestsInput,
  SampleAssignmentInput,
  SampleBulkAssignmentInput,
  SampleCreateInput,
  SampleDetailDto,
  SampleDto,
  SampleListQuery,
  SampleTestDto,
  SampleUpdateInput,
  SnapshotParameter,
} from "./sample.schema";

export type SampleViewer = {
  id: number;
  role: RoleName;
};

const sampleBaseInclude = {
  customer: { select: { id: true, name: true } },
  createdBy: { select: { id: true, fullName: true } },
  staff: { select: { id: true, fullName: true } },
  reviewer: { select: { id: true, fullName: true } },
} satisfies Prisma.SampleInclude;

const sampleDetailInclude = {
  ...sampleBaseInclude,
  tests: {
    orderBy: [{ assignedAt: "asc" as const }, { id: "asc" as const }],
    include: {
      analyst: { select: { id: true, fullName: true, email: true } },
      assignedBy: { select: { id: true, fullName: true } },
    },
  },
} satisfies Prisma.SampleInclude;

type SampleBaseRow = Prisma.SampleGetPayload<{
  include: typeof sampleBaseInclude;
}>;
type SampleDetailRow = Prisma.SampleGetPayload<{
  include: typeof sampleDetailInclude;
}>;
type SampleTestRow = SampleDetailRow["tests"][number];

function quantityText(value: string | number): string {
  return String(value).trim();
}

function toTestDto(test: SampleTestRow): SampleTestDto {
  return {
    id: test.id,
    status: test.status,
    version: test.version,
    testDefinitionId: test.testDefinitionId,
    snapshotCode: test.snapshotCode,
    snapshotName: test.snapshotName,
    snapshotMethod: test.snapshotMethod,
    parameterSnapshot: normalizeSnapshot(test.parameterSnapshot),
    analyst: test.analyst,
    assignedBy: test.assignedBy,
    assignedAt: test.assignedAt.toISOString(),
    submittedAt: test.submittedAt?.toISOString() ?? null,
    decidedAt: test.decidedAt?.toISOString() ?? null,
    supersedesId: test.supersedesId,
    supersededAt: test.supersededAt?.toISOString() ?? null,
    createdAt: test.createdAt.toISOString(),
    updatedAt: test.updatedAt.toISOString(),
  };
}

function toBaseDto(sample: SampleBaseRow): SampleDto {
  return {
    id: sample.id,
    code: sample.code,
    name: sample.name,
    description: sample.description,
    customer: sample.customer,
    customerSampleRef: sample.customerSampleRef,
    collectionDate: formatDateOnly(sample.collectionDate),
    receivedDate: formatDateOnly(sample.receivedDate),
    sampleType: sample.sampleType,
    quantity: sample.quantity.toFixed(3),
    unit: sample.unit,
    condition: sample.condition,
    priority: sample.priority,
    remarks: sample.remarks,
    status: sample.status,
    version: sample.version,
    registeredAt: sample.registeredAt.toISOString(),
    createdAt: sample.createdAt.toISOString(),
    updatedAt: sample.updatedAt.toISOString(),
    createdBy: sample.createdBy,
    staff: sample.staff,
    reviewer: sample.reviewer,
  };
}

function toDetailDto(sample: SampleDetailRow): SampleDetailDto {
  return {
    ...toBaseDto(sample),
    tests: sample.tests.map(toTestDto),
  };
}

function auditSnapshot(sample: SampleDto) {
  return {
    id: sample.id,
    code: sample.code,
    name: sample.name,
    description: sample.description,
    customerId: sample.customer.id,
    customerSampleRef: sample.customerSampleRef,
    collectionDate: sample.collectionDate,
    receivedDate: sample.receivedDate,
    sampleType: sample.sampleType,
    quantity: sample.quantity,
    unit: sample.unit,
    condition: sample.condition,
    priority: sample.priority,
    remarks: sample.remarks,
    status: sample.status,
    version: sample.version,
    staffId: sample.staff?.id ?? null,
    reviewerId: sample.reviewer?.id ?? null,
  };
}

function assertVersion(sample: { version: number }, providedVersion: number): void {
  if (sample.version !== providedVersion) {
    throw new VersionConflictError(
      "The sample was modified by another user. Reload and try again.",
      { currentVersion: sample.version, providedVersion },
    );
  }
}

async function listSamples(query: SampleListQuery, viewer: SampleViewer) {
  const and: Prisma.SampleWhereInput[] = [];

  // Role-scoped visibility: analysts see samples with a test assigned to them,
  // lab staff see samples assigned to them, and reviewers see samples assigned
  // to them plus the unassigned pool awaiting admin assignment.
  if (viewer.role === RoleName.ANALYST) {
    and.push({ tests: { some: { analystId: viewer.id } } });
  } else if (viewer.role === RoleName.LAB_STAFF) {
    and.push({ staffId: viewer.id });
  } else if (viewer.role === RoleName.REVIEWER) {
    and.push({ OR: [{ reviewerId: viewer.id }, { reviewerId: null }] });
  }

  const search = query.search?.trim();
  if (search) {
    and.push({
      OR: [
        { code: { contains: search } },
        { name: { contains: search } },
        { customerSampleRef: { contains: search } },
        { customer: { name: { contains: search } } },
      ],
    });
  }

  if (query.status) {
    and.push({ status: query.status });
  }
  if (query.priority) {
    and.push({ priority: query.priority });
  }
  if (query.customerId !== undefined) {
    and.push({ customerId: query.customerId });
  }
  if (query.staffId !== undefined) {
    and.push({ staffId: query.staffId });
  }
  if (query.reviewerId !== undefined) {
    and.push({ reviewerId: query.reviewerId });
  }

  if (query.registeredFrom || query.registeredTo) {
    const registeredAt: Prisma.DateTimeFilter = {};
    if (query.registeredFrom) {
      const from = parseDateOnly(query.registeredFrom);
      if (!from) {
        throw new ValidationError("registeredFrom must be a valid date");
      }
      registeredAt.gte = from;
    }
    if (query.registeredTo) {
      const to = parseDateOnly(query.registeredTo);
      if (!to) {
        throw new ValidationError("registeredTo must be a valid date");
      }
      if (
        registeredAt.gte instanceof Date &&
        registeredAt.gte.getTime() > to.getTime()
      ) {
        throw new ValidationError(
          "registeredTo must be on or after registeredFrom",
        );
      }
      registeredAt.lte = endOfUtcDay(to);
    }
    and.push({ registeredAt });
  }

  const where: Prisma.SampleWhereInput = and.length > 0 ? { AND: and } : {};
  const pagination: PaginationInput = {
    page: query.page,
    pageSize: query.pageSize,
  };

  const [rows, total] = await prisma.$transaction([
    prisma.sample.findMany({
      where,
      include: sampleBaseInclude,
      orderBy: [{ registeredAt: "desc" }, { id: "desc" }],
      ...paginationArgs(pagination),
    }),
    prisma.sample.count({ where }),
  ]);

  return {
    data: rows.map(toBaseDto),
    meta: paginationMeta(total, pagination),
  };
}

function assertSampleVisible(
  sample: SampleDetailRow,
  viewer: SampleViewer,
): void {
  // Do not reveal the existence of samples outside the viewer's queue.
  if (viewer.role === RoleName.ANALYST) {
    if (!sample.tests.some((test) => test.analystId === viewer.id)) {
      throw new NotFoundError("Sample not found");
    }
  } else if (viewer.role === RoleName.LAB_STAFF) {
    if (sample.staffId !== viewer.id) {
      throw new NotFoundError("Sample not found");
    }
  } else if (viewer.role === RoleName.REVIEWER) {
    if (sample.reviewerId !== null && sample.reviewerId !== viewer.id) {
      throw new NotFoundError("Sample not found");
    }
  }
}

async function getSample(id: number, viewer: SampleViewer): Promise<SampleDetailDto> {
  const sample = await prisma.sample.findUnique({
    where: { id },
    include: sampleDetailInclude,
  });

  if (!sample) {
    throw new NotFoundError("Sample not found");
  }
  assertSampleVisible(sample, viewer);

  return toDetailDto(sample);
}

async function getSampleByCode(
  code: string,
  viewer: SampleViewer,
): Promise<SampleDetailDto> {
  const sample = await prisma.sample.findUnique({
    where: { code: code.trim().toUpperCase() },
    include: sampleDetailInclude,
  });

  if (!sample) {
    throw new NotFoundError("Sample not found");
  }
  assertSampleVisible(sample, viewer);

  return toDetailDto(sample);
}

async function createSample(
  input: SampleCreateInput,
  viewer: SampleViewer,
): Promise<SampleDetailDto> {
  const actorId = viewer.id;
  const collectionDate = requireDateOnly(input.collectionDate, "collectionDate");
  const receivedDate = requireDateOnly(input.receivedDate, "receivedDate");
  if (collectionDate.getTime() > receivedDate.getTime()) {
    throw new ValidationError("Received date must be on or after collection date");
  }

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: input.customerId },
    });
    if (!customer) {
      throw new NotFoundError("Customer not found");
    }
    if (!customer.isActive) {
      throw new ValidationError("Selected customer is inactive", {
        customerId: customer.id,
      });
    }

    const customerSampleRef = optionalText(input.customerSampleRef);
    if (customerSampleRef) {
      const duplicate = await tx.sample.findFirst({
        where: { customerId: input.customerId, customerSampleRef },
      });
      if (duplicate) {
        throw new ConflictError(
          "A sample with this customer reference already exists for the selected customer",
          { customerId: input.customerId, customerSampleRef },
        );
      }
    }

    const year = new Date().getUTCFullYear();
    const counter = await tx.sampleCodeCounter.upsert({
      where: { year },
      create: { year, lastValue: 1 },
      update: { lastValue: { increment: 1 } },
    });
    const code = `LAB-${year}-${String(counter.lastValue).padStart(6, "0")}`;

    const created = await tx.sample.create({
      data: {
        code,
        name: input.name,
        description: optionalText(input.description),
        customerId: input.customerId,
        customerSampleRef,
        collectionDate,
        receivedDate,
        sampleType: input.sampleType,
        quantity: new Prisma.Decimal(quantityText(input.quantity)),
        unit: input.unit,
        condition: optionalText(input.condition),
        priority: input.priority ?? "NORMAL",
        remarks: optionalText(input.remarks),
        status: SampleStatus.REGISTERED,
        createdById: actorId,
        // Registering lab staff become the sample's custodian automatically;
        // an administrator can reassign it later.
        staffId: viewer.role === RoleName.LAB_STAFF ? actorId : null,
      },
      include: sampleDetailInclude,
    });

    const dto = toDetailDto(created);
    await recordAudit(tx, {
      actorId,
      action: "SAMPLE_REGISTERED",
      entityType: "SAMPLE",
      entityId: dto.id,
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

async function updateSample(
  id: number,
  input: SampleUpdateInput,
  actorId: number,
): Promise<SampleDetailDto> {
  const { version, ...changes } = input;
  if (!Object.values(changes).some((value) => value !== undefined)) {
    throw new ValidationError("At least one field must be provided");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.sample.findUnique({
      where: { id },
      include: sampleDetailInclude,
    });
    if (!existing) {
      throw new NotFoundError("Sample not found");
    }

    assertVersion(existing, version);
    if (existing.status !== SampleStatus.REGISTERED) {
      throw new InvalidTransitionError(
        "Sample can only be edited while REGISTERED",
        { status: existing.status },
      );
    }

    const nextCustomerId = changes.customerId ?? existing.customerId;
    if (
      changes.customerId !== undefined &&
      changes.customerId !== existing.customerId
    ) {
      const customer = await tx.customer.findUnique({
        where: { id: changes.customerId },
      });
      if (!customer) {
        throw new NotFoundError("Customer not found");
      }
      if (!customer.isActive) {
        throw new ValidationError("Selected customer is inactive", {
          customerId: customer.id,
        });
      }
    }

    const nextRef =
      changes.customerSampleRef !== undefined
        ? optionalText(changes.customerSampleRef)
        : existing.customerSampleRef;

    if (
      (changes.customerId !== undefined &&
        changes.customerId !== existing.customerId) ||
      nextRef !== existing.customerSampleRef
    ) {
      if (nextRef) {
        const duplicate = await tx.sample.findFirst({
          where: {
            id: { not: id },
            customerId: nextCustomerId,
            customerSampleRef: nextRef,
          },
        });
        if (duplicate) {
          throw new ConflictError(
            "A sample with this customer reference already exists for the selected customer",
            { customerId: nextCustomerId, customerSampleRef: nextRef },
          );
        }
      }
    }

    const nextCollection = requireDateOnly(
      changes.collectionDate ?? formatDateOnly(existing.collectionDate),
      "collectionDate",
    );
    const nextReceived = requireDateOnly(
      changes.receivedDate ?? formatDateOnly(existing.receivedDate),
      "receivedDate",
    );
    if (nextCollection.getTime() > nextReceived.getTime()) {
      throw new ValidationError("Received date must be on or after collection date", {
        path: "receivedDate",
      });
    }

    const data: Prisma.SampleUncheckedUpdateInput = {
      version: { increment: 1 },
    };
    if (changes.name !== undefined) data.name = changes.name;
    if (changes.description !== undefined) {
      data.description = optionalText(changes.description);
    }
    if (changes.customerId !== undefined) data.customerId = changes.customerId;
    if (changes.customerSampleRef !== undefined) {
      data.customerSampleRef = nextRef;
    }
    if (changes.collectionDate !== undefined) {
      data.collectionDate = requireDateOnly(changes.collectionDate, "collectionDate");
    }
    if (changes.receivedDate !== undefined) {
      data.receivedDate = requireDateOnly(changes.receivedDate, "receivedDate");
    }
    if (changes.sampleType !== undefined) data.sampleType = changes.sampleType;
    if (changes.quantity !== undefined) {
      data.quantity = new Prisma.Decimal(quantityText(changes.quantity));
    }
    if (changes.unit !== undefined) data.unit = changes.unit;
    if (changes.condition !== undefined) {
      data.condition = optionalText(changes.condition);
    }
    if (changes.priority !== undefined) data.priority = changes.priority;
    if (changes.remarks !== undefined) {
      data.remarks = optionalText(changes.remarks);
    }

    // Guard against a concurrent update: the row must still be at the
    // version the client read, and still editable.
    const claimed = await tx.sample.updateMany({
      where: {
        id,
        version,
        status: SampleStatus.REGISTERED,
      },
      data,
    });
    if (claimed.count !== 1) {
      throw new VersionConflictError(
        "The sample was modified by another user. Reload and try again.",
        { providedVersion: version },
      );
    }

    const updated = await tx.sample.findUniqueOrThrow({
      where: { id },
      include: sampleDetailInclude,
    });
    const dto = toDetailDto(updated);
    await recordAudit(tx, {
      actorId,
      action: "SAMPLE_UPDATED",
      entityType: "SAMPLE",
      entityId: dto.id,
      before: auditSnapshot(toBaseDto(existing)),
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

async function assignTests(
  sampleId: number,
  input: SampleAssignTestsInput,
  actorId: number,
): Promise<SampleDetailDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sample.findUnique({
      where: { id: sampleId },
      include: sampleDetailInclude,
    });
    if (!existing) {
      throw new NotFoundError("Sample not found");
    }

    assertVersion(existing, input.version);

    const requestedDefinitionIds = [
      ...new Set(input.tests.map((test) => test.testDefinitionId)),
    ];
    const requestedAnalystIds = [
      ...new Set(input.tests.map((test) => test.analystId)),
    ];

    const definitions = await tx.testDefinition.findMany({
      where: { id: { in: requestedDefinitionIds } },
      include: {
        parameters: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        },
      },
    });
    const definitionsById = new Map(
      definitions.map((definition) => [definition.id, definition]),
    );

    const analysts = await tx.user.findMany({
      where: { id: { in: requestedAnalystIds } },
      select: { id: true, fullName: true, roleName: true, isActive: true },
    });
    const analystsById = new Map(analysts.map((analyst) => [analyst.id, analyst]));

    for (const test of input.tests) {
      const definition = definitionsById.get(test.testDefinitionId);
      if (!definition) {
        throw new NotFoundError(`Test definition ${test.testDefinitionId} not found`);
      }
      if (!definition.isActive) {
        throw new ValidationError(`Test definition ${definition.code} is inactive`, {
          testDefinitionId: definition.id,
        });
      }

      const analyst = analystsById.get(test.analystId);
      if (!analyst) {
        throw new NotFoundError(`Analyst ${test.analystId} not found`);
      }
      if (analyst.roleName !== RoleName.ANALYST) {
        throw new ValidationError(`User ${analyst.fullName} is not an analyst`, {
          analystId: analyst.id,
        });
      }
      if (!analyst.isActive) {
        throw new ValidationError(`Analyst ${analyst.fullName} is inactive`, {
          analystId: analyst.id,
        });
      }
    }

    const sampleTests = await tx.sampleTest.findMany({
      where: { sampleId },
      select: {
        id: true,
        testDefinitionId: true,
        status: true,
        supersededAt: true,
      },
    });
    const activeTestByDefinition = new Map<
      number,
      (typeof sampleTests)[number]
    >();
    for (const test of sampleTests) {
      if (test.supersededAt === null) {
        activeTestByDefinition.set(test.testDefinitionId, test);
      }
    }

    // A definition that is already active on the sample can only be assigned
    // again as a retest after the active test was REJECTED.
    const retestTargets = new Map<number, (typeof sampleTests)[number]>();
    for (const definitionId of requestedDefinitionIds) {
      const active = activeTestByDefinition.get(definitionId);
      if (!active) {
        continue;
      }
      if (active.status === SampleTestStatus.REJECTED) {
        retestTargets.set(definitionId, active);
        continue;
      }
      const definition = definitionsById.get(definitionId);
      throw new ConflictError(
        `Test ${definition?.code ?? definitionId} is already assigned to this sample`,
        { testDefinitionId: definitionId },
      );
    }

    const hasNewTest = requestedDefinitionIds.some(
      (definitionId) => !retestTargets.has(definitionId),
    );
    // New tests are only allowed before testing starts; retests are allowed
    // while a rejected test awaits reassignment.
    const assignableStatuses: SampleStatus[] = hasNewTest
      ? [SampleStatus.REGISTERED, SampleStatus.TESTS_ASSIGNED]
      : [
          SampleStatus.TESTS_ASSIGNED,
          SampleStatus.IN_TESTING,
          SampleStatus.UNDER_REVIEW,
        ];
    if (!assignableStatuses.includes(existing.status)) {
      throw new InvalidTransitionError(
        hasNewTest
          ? "Tests can only be assigned before testing starts"
          : "A retest can only be assigned while the sample is in testing or under review",
        { status: existing.status },
      );
    }

    await resultStatus.lockSample(tx, sampleId);

    // Claim the sample atomically: version unchanged and still assignable.
    const claimed = await tx.sample.updateMany({
      where: {
        id: sampleId,
        version: input.version,
        status: { in: assignableStatuses },
      },
      data: {
        version: { increment: 1 },
      },
    });
    if (claimed.count !== 1) {
      throw new VersionConflictError(
        "The sample was modified by another user. Reload and try again.",
        { providedVersion: input.version },
      );
    }

    const assignedAt = new Date();

    for (const test of input.tests) {
      const definition = definitionsById.get(test.testDefinitionId)!;
      const snapshot: SnapshotParameter[] = definition.parameters.map(
        (parameter) => ({
          name: parameter.name,
          unit: parameter.unit,
          dataType: parameter.dataType,
          minValue: parameter.minValue?.toFixed() ?? null,
          maxValue: parameter.maxValue?.toFixed() ?? null,
          options: Array.isArray(parameter.options)
            ? parameter.options.map((option) => String(option))
            : null,
          sortOrder: parameter.sortOrder,
        }),
      );

      const retestTarget = retestTargets.get(definition.id);
      if (retestTarget) {
        // One-to-one supersession: the rejected test is retired and the new
        // retest points back at it through supersedesId.
        await tx.sampleTest.update({
          where: { id: retestTarget.id },
          data: { supersededAt: assignedAt },
        });
      }

      const created = await tx.sampleTest.create({
        data: {
          sampleId,
          testDefinitionId: definition.id,
          analystId: test.analystId,
          assignedById: actorId,
          status: SampleTestStatus.ASSIGNED,
          snapshotCode: definition.code,
          snapshotName: definition.name,
          snapshotMethod: definition.method,
          parameterSnapshot: snapshot as unknown as Prisma.InputJsonValue,
          supersedesId: retestTarget?.id ?? null,
        },
        select: {
          id: true,
          testDefinitionId: true,
          analystId: true,
          snapshotCode: true,
        },
      });

      if (retestTarget) {
        await recordAudit(tx, {
          actorId,
          action: "RETEST_ASSIGNED",
          entityType: "SAMPLE_TEST",
          entityId: String(created.id),
          before: {
            id: retestTarget.id,
            sampleId,
            status: retestTarget.status,
            supersededAt: null,
          },
          after: {
            id: created.id,
            sampleId,
            testDefinitionId: definition.id,
            analystId: test.analystId,
            snapshotCode: definition.code,
            status: SampleTestStatus.ASSIGNED,
            supersedesId: retestTarget.id,
          },
        });
      }
    }

    // Derive the sample status from its active (non-superseded) tests. For a
    // rejected-only sample a retest keeps TESTS_ASSIGNED; when another test is
    // already in progress the derived status stays IN_TESTING/UNDER_REVIEW.
    const activeTests = await tx.sampleTest.findMany({
      where: { sampleId, supersededAt: null },
      select: { status: true, supersededAt: true },
    });
    const derivedStatus = deriveSampleStatusFromTests(activeTests);
    if (derivedStatus !== existing.status) {
      await tx.sample.update({
        where: { id: sampleId },
        data: { status: derivedStatus },
      });
    }

    const updated = await tx.sample.findUniqueOrThrow({
      where: { id: sampleId },
      include: sampleDetailInclude,
    });
    const dto = toDetailDto(updated);

    await recordAudit(tx, {
      actorId,
      action: "SAMPLE_TESTS_ASSIGNED",
      entityType: "SAMPLE",
      entityId: sampleId,
      before: {
        status: existing.status,
        version: existing.version,
        tests: existing.tests.map((test) => ({
          id: test.id,
          testDefinitionId: test.testDefinitionId,
          analystId: test.analystId,
          status: test.status,
        })),
      },
      after: {
        status: dto.status,
        version: dto.version,
        tests: dto.tests.map((test) => ({
          id: test.id,
          testDefinitionId: test.testDefinitionId,
          snapshotCode: test.snapshotCode,
          analystId: test.analyst.id,
          status: test.status,
          supersedesId: test.supersedesId,
        })),
      },
    });

    return dto;
  });
}

const FINAL_SAMPLE_STATUSES: SampleStatus[] = [
  SampleStatus.APPROVED,
  SampleStatus.REPORT_GENERATED,
];

type AssignmentUsers = {
  staff: { id: number; fullName: string } | null | undefined;
  reviewer: { id: number; fullName: string } | null | undefined;
};

async function resolveAssignmentUsers(
  tx: Prisma.TransactionClient,
  input: { staffId?: number | null; reviewerId?: number | null },
): Promise<AssignmentUsers> {
  const result: AssignmentUsers = { staff: undefined, reviewer: undefined };

  if (input.staffId !== undefined) {
    if (input.staffId === null) {
      result.staff = null;
    } else {
      const user = await tx.user.findUnique({
        where: { id: input.staffId },
        select: { id: true, fullName: true, roleName: true, isActive: true },
      });
      if (!user) {
        throw new NotFoundError(`Staff user ${input.staffId} not found`);
      }
      if (user.roleName !== RoleName.LAB_STAFF) {
        throw new ValidationError(`User ${user.fullName} is not lab staff`, {
          staffId: user.id,
        });
      }
      if (!user.isActive) {
        throw new ValidationError(`Staff user ${user.fullName} is inactive`, {
          staffId: user.id,
        });
      }
      result.staff = { id: user.id, fullName: user.fullName };
    }
  }

  if (input.reviewerId !== undefined) {
    if (input.reviewerId === null) {
      result.reviewer = null;
    } else {
      const user = await tx.user.findUnique({
        where: { id: input.reviewerId },
        select: { id: true, fullName: true, roleName: true, isActive: true },
      });
      if (!user) {
        throw new NotFoundError(`Reviewer ${input.reviewerId} not found`);
      }
      if (user.roleName !== RoleName.REVIEWER) {
        throw new ValidationError(`User ${user.fullName} is not a reviewer`, {
          reviewerId: user.id,
        });
      }
      if (!user.isActive) {
        throw new ValidationError(`Reviewer ${user.fullName} is inactive`, {
          reviewerId: user.id,
        });
      }
      result.reviewer = { id: user.id, fullName: user.fullName };
    }
  }

  return result;
}

async function assignSample(
  sampleId: number,
  input: SampleAssignmentInput,
  actorId: number,
): Promise<SampleDetailDto> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.sample.findUnique({
      where: { id: sampleId },
      include: sampleDetailInclude,
    });
    if (!existing) {
      throw new NotFoundError("Sample not found");
    }
    assertVersion(existing, input.version);
    if (FINAL_SAMPLE_STATUSES.includes(existing.status)) {
      throw new InvalidTransitionError(
        "Sample assignments cannot be changed after approval",
        { status: existing.status },
      );
    }

    const { staff, reviewer } = await resolveAssignmentUsers(tx, input);
    const data: Prisma.SampleUncheckedUpdateInput = {
      version: { increment: 1 },
    };
    if (staff !== undefined) data.staffId = staff?.id ?? null;
    if (reviewer !== undefined) data.reviewerId = reviewer?.id ?? null;

    const claimed = await tx.sample.updateMany({
      where: {
        id: sampleId,
        version: input.version,
        status: { notIn: FINAL_SAMPLE_STATUSES },
      },
      data,
    });
    if (claimed.count !== 1) {
      throw new VersionConflictError(
        "The sample was modified by another user. Reload and try again.",
        { providedVersion: input.version },
      );
    }

    const updated = await tx.sample.findUniqueOrThrow({
      where: { id: sampleId },
      include: sampleDetailInclude,
    });
    const dto = toDetailDto(updated);
    const changedStaff = staff !== undefined && staff?.id !== (existing.staff?.id ?? null);
    const changedReviewer =
      reviewer !== undefined && reviewer?.id !== (existing.reviewer?.id ?? null);
    await recordAudit(tx, {
      actorId,
      action:
        changedStaff || changedReviewer
          ? "SAMPLE_ASSIGNED"
          : "SAMPLE_ASSIGNMENT_UPDATED",
      entityType: "SAMPLE",
      entityId: sampleId,
      before: {
        version: existing.version,
        staffId: existing.staff?.id ?? null,
        reviewerId: existing.reviewer?.id ?? null,
      },
      after: {
        version: dto.version,
        staffId: dto.staff?.id ?? null,
        reviewerId: dto.reviewer?.id ?? null,
      },
    });
    return dto;
  });
}

async function bulkAssignSamples(
  input: SampleBulkAssignmentInput,
  actorId: number,
): Promise<{
  updated: number;
  skipped: Array<{ id: number; code?: string; reason: string }>;
}> {
  return prisma.$transaction(async (tx) => {
    const { staff, reviewer } = await resolveAssignmentUsers(tx, input);
    const skipped: Array<{ id: number; code?: string; reason: string }> = [];
    let updated = 0;

    for (const sampleId of input.sampleIds) {
      const existing = await tx.sample.findUnique({
        where: { id: sampleId },
        select: {
          id: true,
          code: true,
          version: true,
          status: true,
          staffId: true,
          reviewerId: true,
        },
      });
      if (!existing) {
        skipped.push({ id: sampleId, reason: "Sample not found" });
        continue;
      }
      if (FINAL_SAMPLE_STATUSES.includes(existing.status)) {
        skipped.push({
          id: sampleId,
          code: existing.code,
          reason: "Sample is already approved",
        });
        continue;
      }

      const data: Prisma.SampleUncheckedUpdateInput = {
        version: { increment: 1 },
      };
      if (staff !== undefined) data.staffId = staff?.id ?? null;
      if (reviewer !== undefined) data.reviewerId = reviewer?.id ?? null;

      const claimed = await tx.sample.updateMany({
        where: { id: sampleId, version: existing.version },
        data,
      });
      if (claimed.count !== 1) {
        skipped.push({
          id: sampleId,
          code: existing.code,
          reason: "Sample was modified concurrently",
        });
        continue;
      }

      updated += 1;
      await recordAudit(tx, {
        actorId,
        action: "SAMPLE_ASSIGNED",
        entityType: "SAMPLE",
        entityId: sampleId,
        before: {
          version: existing.version,
          staffId: existing.staffId,
          reviewerId: existing.reviewerId,
        },
        after: {
          version: existing.version + 1,
          staffId:
            staff !== undefined ? (staff?.id ?? null) : existing.staffId,
          reviewerId:
            reviewer !== undefined ? (reviewer?.id ?? null) : existing.reviewerId,
        },
      });
    }

    return { updated, skipped };
  });
}

export const sampleService = {
  listSamples,
  getSample,
  getSampleByCode,
  createSample,
  updateSample,
  assignTests,
  assignSample,
  bulkAssignSamples,
};
