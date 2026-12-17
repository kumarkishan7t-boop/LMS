import {
  Prisma,
  PrismaClient,
  ReviewDecision,
  RoleName,
  SamplePriority,
  SampleStatus,
  SampleTestStatus,
  TestDataType,
} from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const YEAR = new Date().getUTCFullYear();
const PASSWORD = "LimsDemo!2026";

type ParameterSeed = {
  name: string;
  unit?: string;
  dataType: TestDataType;
  minValue?: string;
  maxValue?: string;
  options?: string[];
  sortOrder: number;
};

type DefinitionSeed = {
  code: string;
  name: string;
  description: string;
  method: string;
  parameters: ParameterSeed[];
};

const definitions: DefinitionSeed[] = [
  {
    code: "MICRO-TVC",
    name: "Total Viable Count",
    description: "Aerobic colony count at 30 C.",
    method: "ISO 4833-1",
    parameters: [
      {
        name: "Total viable count",
        unit: "CFU/g",
        dataType: TestDataType.NUMERIC,
        minValue: "0",
        maxValue: "100000",
        sortOrder: 1,
      },
      {
        name: "Incubation temperature",
        unit: "C",
        dataType: TestDataType.NUMERIC,
        minValue: "30",
        maxValue: "30",
        sortOrder: 2,
      },
    ],
  },
  {
    code: "CHEM-PH",
    name: "pH",
    description: "Potentiometric pH determination.",
    method: "ISO 10523",
    parameters: [
      {
        name: "pH",
        unit: "pH units",
        dataType: TestDataType.NUMERIC,
        minValue: "6.5",
        maxValue: "7.5",
        sortOrder: 1,
      },
    ],
  },
  {
    code: "CHEM-MOIST",
    name: "Moisture Content",
    description: "Loss on drying at 105 C.",
    method: "ISO 712",
    parameters: [
      {
        name: "Moisture",
        unit: "%",
        dataType: TestDataType.NUMERIC,
        minValue: "0",
        maxValue: "14",
        sortOrder: 1,
      },
      {
        name: "Appearance",
        unit: undefined,
        dataType: TestDataType.TEXT,
        sortOrder: 2,
      },
    ],
  },
  {
    code: "CHEM-PROT",
    name: "Protein Content",
    description: "Kjeldahl nitrogen determination.",
    method: "ISO 20483",
    parameters: [
      {
        name: "Protein",
        unit: "%",
        dataType: TestDataType.NUMERIC,
        minValue: "10",
        maxValue: "20",
        sortOrder: 1,
      },
    ],
  },
  {
    code: "MICRO-SALM",
    name: "Salmonella Detection",
    description: "Qualitative detection of Salmonella spp.",
    method: "ISO 6579-1",
    parameters: [
      {
        name: "Salmonella",
        dataType: TestDataType.QUALITATIVE,
        options: ["Negative", "Positive", "Undefined"],
        sortOrder: 1,
      },
    ],
  },
];

function parameterSnapshot(definition: DefinitionSeed) {
  return definition.parameters.map((parameter) => ({
    name: parameter.name,
    unit: parameter.unit ?? null,
    dataType: parameter.dataType,
    minValue: parameter.minValue ?? null,
    maxValue: parameter.maxValue ?? null,
    options: parameter.options ?? null,
    sortOrder: parameter.sortOrder,
  }));
}

async function main() {
  console.log("Seeding roles and demo users...");
  const roleDescriptions: Record<RoleName, string> = {
    ADMIN: "Manage users, test definitions and audit logs",
    LAB_STAFF: "Register samples, assign tests, generate reports",
    ANALYST: "Enter and submit assigned test results",
    REVIEWER: "Review submitted results",
  };

  const users = [
    // One administrator account.
    { email: "admin@lims.demo", fullName: "Ada Admin", role: RoleName.ADMIN },
    // Role-suffixed demo accounts: <name>.<role>@lims.demo
    { email: "staff1.labstaff@lims.demo", fullName: "Sofia Staff", role: RoleName.LAB_STAFF },
    { email: "staff2.labstaff@lims.demo", fullName: "Liam Staff", role: RoleName.LAB_STAFF },
    { email: "staff3.labstaff@lims.demo", fullName: "Nora Staff", role: RoleName.LAB_STAFF },
    { email: "analyst1.analyst@lims.demo", fullName: "Ari Analyst", role: RoleName.ANALYST },
    { email: "analyst2.analyst@lims.demo", fullName: "Maya Analyst", role: RoleName.ANALYST },
    { email: "analyst3.analyst@lims.demo", fullName: "Owen Analyst", role: RoleName.ANALYST },
    { email: "reviewer1.reviewer@lims.demo", fullName: "Riley Reviewer", role: RoleName.REVIEWER },
    { email: "reviewer2.reviewer@lims.demo", fullName: "Quinn Reviewer", role: RoleName.REVIEWER },
    { email: "reviewer3.reviewer@lims.demo", fullName: "Tara Reviewer", role: RoleName.REVIEWER },
  ];

  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const userRecords = new Map<RoleName, { id: number }>();
  for (const user of users) {
    const record = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        fullName: user.fullName,
        roleName: user.role,
        isActive: true,
      },
      create: {
        email: user.email,
        fullName: user.fullName,
        passwordHash,
        roleName: user.role,
      },
      select: { id: true },
    });
    userRecords.set(user.role, record);
  }

  // Retire legacy demo accounts on existing databases; history is preserved
  // because deactivation does not delete users or their audit references.
  await prisma.user.updateMany({
    where: {
      email: {
        in: ["staff@lims.demo", "analyst@lims.demo", "reviewer@lims.demo"],
      },
    },
    data: { isActive: false },
  });

  const adminId = userRecords.get(RoleName.ADMIN)!.id;
  const staffId = userRecords.get(RoleName.LAB_STAFF)!.id;
  const analystId = userRecords.get(RoleName.ANALYST)!.id;
  const reviewerId = userRecords.get(RoleName.REVIEWER)!.id;

  console.log("Seeding customers...");
  const customers = [
    {
      name: "Blue Harbour Foods",
      contactName: "Morgan Lee",
      email: "qa@blueharbour.example",
      phone: "+1 555 0110",
      address: "82 Dock Road, Demo City",
    },
    {
      name: "Evergreen Mills",
      contactName: "Priya Shah",
      email: "lab@evergreen.example",
      phone: "+1 555 0111",
      address: "4 Mill Lane, Demo City",
    },
    {
      name: "Northwind Dairy",
      contactName: "Chris Wong",
      email: "quality@northwind.example",
      phone: "+1 555 0112",
      address: "19 Pasture Way, Demo City",
    },
  ];

  const customerRecords = [];
  for (const customer of customers) {
    const existing = await prisma.customer.findFirst({ where: { name: customer.name } });
    customerRecords.push(
      existing ?? (await prisma.customer.create({ data: customer })),
    );
  }

  console.log("Seeding test definitions...");
  const definitionRecords = new Map<string, { id: number }>();
  for (const definition of definitions) {
    const record = await prisma.testDefinition.upsert({
      where: { code: definition.code },
      update: {
        name: definition.name,
        description: definition.description,
        method: definition.method,
        isActive: true,
      },
      create: {
        code: definition.code,
        name: definition.name,
        description: definition.description,
        method: definition.method,
        createdById: adminId,
        parameters: {
          create: definition.parameters.map((parameter) => ({
            name: parameter.name,
            unit: parameter.unit,
            dataType: parameter.dataType,
            minValue: parameter.minValue,
            maxValue: parameter.maxValue,
            options: parameter.options
              ? (parameter.options as Prisma.InputJsonValue)
              : Prisma.DbNull,
            sortOrder: parameter.sortOrder,
          })),
        },
      },
      select: { id: true },
    });
    definitionRecords.set(definition.code, record);
  }

  // Demo laboratory records are created only on an empty database. Re-running
  // the seed refreshes users/definitions but preserves any manual work.
  if ((await prisma.sample.count()) > 0) {
    console.log("Samples already exist; skipping demo sample creation.");
    return;
  }

  console.log("Seeding samples at different workflow stages...");
  const today = new Date();
  const day = (offset: number) => {
    const date = new Date(today);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + offset);
    return date;
  };

  let sequence = 0;
  const nextCode = () => `LAB-${YEAR}-${String(++sequence).padStart(6, "0")}`;

  const sampleBase = {
    createdById: staffId,
    staffId,
    sampleType: "Food",
    unit: "g",
    condition: "Ambient",
    receivedDate: day(0),
  };

  const registered = await prisma.sample.create({
    data: {
      ...sampleBase,
      code: nextCode(),
      name: "Oat flakes batch A-104",
      description: "Routine release sample.",
      customerId: customerRecords[1]!.id,
      customerSampleRef: "EG-104",
      collectionDate: day(-1),
      quantity: "500.000",
      priority: SamplePriority.NORMAL,
      status: SampleStatus.REGISTERED,
      remarks: "Awaiting test assignment.",
    },
  });

  const assigned = await prisma.sample.create({
    data: {
      ...sampleBase,
      code: nextCode(),
      name: "Smoked salmon lot 7781",
      description: "Microbiology and pH panel.",
      customerId: customerRecords[0]!.id,
      customerSampleRef: "BH-7781",
      collectionDate: day(-2),
      quantity: "250.000",
      priority: SamplePriority.HIGH,
      status: SampleStatus.TESTS_ASSIGNED,
    },
  });
  for (const code of ["MICRO-TVC", "CHEM-PH"]) {
    const definition = definitions.find((item) => item.code === code)!;
    await prisma.sampleTest.create({
      data: {
        sampleId: assigned.id,
        testDefinitionId: definitionRecords.get(code)!.id,
        analystId,
        assignedById: staffId,
        status: SampleTestStatus.ASSIGNED,
        snapshotCode: definition.code,
        snapshotName: definition.name,
        snapshotMethod: definition.method,
        parameterSnapshot: parameterSnapshot(definition),
      },
    });
  }

  const inTesting = await prisma.sample.create({
    data: {
      ...sampleBase,
      code: nextCode(),
      name: "Greek yoghurt batch Y-33",
      customerId: customerRecords[2]!.id,
      customerSampleRef: "ND-Y33",
      collectionDate: day(-3),
      quantity: "200.000",
      priority: SamplePriority.URGENT,
      status: SampleStatus.IN_TESTING,
    },
  });
  const microDefinition = definitions[0]!;
  const microTest = await prisma.sampleTest.create({
    data: {
      sampleId: inTesting.id,
      testDefinitionId: definitionRecords.get("MICRO-TVC")!.id,
      analystId,
      assignedById: staffId,
      status: SampleTestStatus.DRAFT,
      snapshotCode: microDefinition.code,
      snapshotName: microDefinition.name,
      snapshotMethod: microDefinition.method,
      parameterSnapshot: parameterSnapshot(microDefinition),
    },
  });
  const microResult = await prisma.testResult.create({
    data: {
      sampleTestId: microTest.id,
      enteredById: analystId,
      observations: "Incubation running; preliminary count recorded.",
      values: {
        create: parameterSnapshot(microDefinition).map((parameter) => ({
          parameterName: parameter.name,
          unit: parameter.unit,
          dataType: parameter.dataType,
          minValue: parameter.minValue,
          maxValue: parameter.maxValue,
          valueText: parameter.name === "Total viable count" ? "1200" : "30",
          valueNumeric:
            parameter.dataType === TestDataType.NUMERIC
              ? parameter.name === "Total viable count"
                ? "1200"
                : "30"
              : null,
          sortOrder: parameter.sortOrder,
        })),
      },
    },
  });
  await prisma.sampleTest.create({
    data: {
      sampleId: inTesting.id,
      testDefinitionId: definitionRecords.get("CHEM-MOIST")!.id,
      analystId,
      assignedById: staffId,
      status: SampleTestStatus.ASSIGNED,
      snapshotCode: "CHEM-MOIST",
      snapshotName: "Moisture Content",
      snapshotMethod: "ISO 712",
      parameterSnapshot: parameterSnapshot(definitions[2]!),
    },
  });
  void microResult;

  const underReview = await prisma.sample.create({
    data: {
      ...sampleBase,
      code: nextCode(),
      name: "Wheat flour lot WF-901",
      customerId: customerRecords[1]!.id,
      customerSampleRef: "EG-WF901",
      collectionDate: day(-4),
      quantity: "1000.000",
      priority: SamplePriority.NORMAL,
      status: SampleStatus.UNDER_REVIEW,
    },
  });
  for (const code of ["CHEM-MOIST", "CHEM-PROT"]) {
    const definition = definitions.find((item) => item.code === code)!;
    const test = await prisma.sampleTest.create({
      data: {
        sampleId: underReview.id,
        testDefinitionId: definitionRecords.get(code)!.id,
        analystId,
        assignedById: staffId,
        status: SampleTestStatus.SUBMITTED,
        snapshotCode: definition.code,
        snapshotName: definition.name,
        snapshotMethod: definition.method,
        parameterSnapshot: parameterSnapshot(definition),
        submittedAt: day(-1),
      },
    });
    const values = parameterSnapshot(definition).map((parameter) => ({
      parameterName: parameter.name,
      unit: parameter.unit,
      dataType: parameter.dataType,
      minValue: parameter.minValue,
      maxValue: parameter.maxValue,
      valueText: parameter.dataType === TestDataType.NUMERIC ? "12.4" : "Normal",
      valueNumeric: parameter.dataType === TestDataType.NUMERIC ? "12.4" : null,
      sortOrder: parameter.sortOrder,
    }));
    await prisma.testResult.create({
      data: {
        sampleTestId: test.id,
        enteredById: analystId,
        observations: "Results within specification.",
        values: { create: values },
      },
    });
    await prisma.resultRevision.create({
      data: {
        sampleTestId: test.id,
        revisionNumber: 1,
        submittedById: analystId,
        snapshot: { values, observations: "Results within specification." },
        submittedAt: day(-1),
      },
    });
  }

  const approved = await prisma.sample.create({
    data: {
      ...sampleBase,
      code: nextCode(),
      name: "Cheddar cheese block C-12",
      customerId: customerRecords[2]!.id,
      customerSampleRef: "ND-C12",
      collectionDate: day(-7),
      quantity: "750.000",
      priority: SamplePriority.LOW,
      status: SampleStatus.APPROVED,
    },
  });
  const phDefinition = definitions[1]!;
  const phTest = await prisma.sampleTest.create({
    data: {
      sampleId: approved.id,
      testDefinitionId: definitionRecords.get("CHEM-PH")!.id,
      analystId,
      assignedById: staffId,
      status: SampleTestStatus.APPROVED,
      snapshotCode: phDefinition.code,
      snapshotName: phDefinition.name,
      snapshotMethod: phDefinition.method,
      parameterSnapshot: parameterSnapshot(phDefinition),
      submittedAt: day(-5),
      decidedAt: day(-4),
    },
  });
  const phValues = parameterSnapshot(phDefinition).map((parameter) => ({
    parameterName: parameter.name,
    unit: parameter.unit,
    dataType: parameter.dataType,
    minValue: parameter.minValue,
    maxValue: parameter.maxValue,
    valueText: "7.1",
    valueNumeric: "7.1",
    sortOrder: parameter.sortOrder,
  }));
  await prisma.testResult.create({
    data: {
      sampleTestId: phTest.id,
      enteredById: analystId,
      observations: "Clear, homogeneous sample.",
      values: { create: phValues },
    },
  });
  await prisma.resultRevision.create({
    data: {
      sampleTestId: phTest.id,
      revisionNumber: 1,
      submittedById: analystId,
      reviewerId,
      decision: ReviewDecision.APPROVED,
      comment: "Results verified against the method limits.",
      snapshot: { values: phValues, observations: "Clear, homogeneous sample." },
      submittedAt: day(-5),
      decidedAt: day(-4),
    },
  });

  await prisma.sampleCodeCounter.upsert({
    where: { year: YEAR },
    update: { lastValue: Math.max(sequence, 1) },
    create: { year: YEAR, lastValue: sequence },
  });

  const count = await prisma.sample.count();
  console.log(`Seed complete. ${count} sample(s) available.`);
  console.log(`Demo password for all roles: ${PASSWORD}`);
  console.log(
    `Sample IDs: ${registered.code}, ${assigned.code}, ${inTesting.code}, ${underReview.code}, ${approved.code}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
