import { Prisma, type TestDataType } from "@prisma/client";
import { recordAudit } from "../../common/audit";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../common/errors";
import {
  paginationArgs,
  paginationMeta,
  type PaginationInput,
} from "../../common/pagination";
import { prisma } from "../../common/prisma";
import { optionalDecimal, optionalText } from "../../common/validation";
import type {
  TestDefinitionCreateInput,
  TestDefinitionDto,
  TestDefinitionListQuery,
  TestDefinitionUpdateInput,
  TestParameterInput,
} from "./test-definition.schema";

type ParameterRow = {
  id: number;
  name: string;
  unit: string | null;
  dataType: TestDataType;
  minValue: Prisma.Decimal | null;
  maxValue: Prisma.Decimal | null;
  options: Prisma.JsonValue | null;
  sortOrder: number;
};

type DefinitionRow = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  method: string | null;
  isActive: boolean;
  deactivatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  parameters: ParameterRow[];
};

const definitionInclude = {
  parameters: { orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }] },
} satisfies Prisma.TestDefinitionInclude;

function toDto(definition: DefinitionRow): TestDefinitionDto {
  return {
    id: definition.id,
    code: definition.code,
    name: definition.name,
    description: definition.description,
    method: definition.method,
    isActive: definition.isActive,
    deactivatedAt: definition.deactivatedAt?.toISOString() ?? null,
    createdAt: definition.createdAt.toISOString(),
    updatedAt: definition.updatedAt.toISOString(),
    parameters: [...definition.parameters]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
      .map((parameter) => ({
        id: parameter.id,
        name: parameter.name,
        unit: parameter.unit,
        dataType: parameter.dataType,
        minValue: parameter.minValue?.toFixed() ?? null,
        maxValue: parameter.maxValue?.toFixed() ?? null,
        options: Array.isArray(parameter.options)
          ? parameter.options.map((option) => String(option))
          : null,
        sortOrder: parameter.sortOrder,
      })),
  };
}

function auditSnapshot(definition: TestDefinitionDto) {
  return {
    id: definition.id,
    code: definition.code,
    name: definition.name,
    description: definition.description,
    method: definition.method,
    isActive: definition.isActive,
    parameters: definition.parameters.map((parameter) => ({
      name: parameter.name,
      unit: parameter.unit,
      dataType: parameter.dataType,
      minValue: parameter.minValue,
      maxValue: parameter.maxValue,
      options: parameter.options,
      sortOrder: parameter.sortOrder,
    })),
  };
}

function toParameterCreate(parameter: TestParameterInput, index: number) {
  const numeric = parameter.dataType === "NUMERIC";
  return {
    name: parameter.name.trim(),
    unit: optionalText(parameter.unit),
    dataType: parameter.dataType,
    minValue: numeric
      ? new Prisma.Decimal(optionalDecimal(parameter.minValue) as string)
      : null,
    maxValue: numeric
      ? new Prisma.Decimal(optionalDecimal(parameter.maxValue) as string)
      : null,
    options:
      parameter.dataType === "QUALITATIVE"
        ? ((parameter.options ?? []).map((option) => option.trim()) as Prisma.InputJsonValue)
        : Prisma.DbNull,
    sortOrder: parameter.sortOrder ?? index + 1,
  };
}

async function listTestDefinitions(query: TestDefinitionListQuery) {
  const where: Prisma.TestDefinitionWhereInput = {};
  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { code: { contains: search.toUpperCase() } },
      { name: { contains: search } },
      { method: { contains: search } },
    ];
  }
  if (query.isActive !== undefined) {
    where.isActive = query.isActive === "true";
  }

  const pagination: PaginationInput = {
    page: query.page,
    pageSize: query.pageSize,
  };

  const [rows, total] = await prisma.$transaction([
    prisma.testDefinition.findMany({
      where,
      include: definitionInclude,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      ...paginationArgs(pagination),
    }),
    prisma.testDefinition.count({ where }),
  ]);

  return {
    data: rows.map(toDto),
    meta: paginationMeta(total, pagination),
  };
}

async function getTestDefinition(id: number): Promise<TestDefinitionDto> {
  const definition = await prisma.testDefinition.findUnique({
    where: { id },
    include: definitionInclude,
  });
  if (!definition) {
    throw new NotFoundError("Test definition not found");
  }
  return toDto(definition);
}

async function createTestDefinition(
  input: TestDefinitionCreateInput,
  actorId: number,
): Promise<TestDefinitionDto> {
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.testDefinition.findUnique({
      where: { code: input.code },
    });
    if (duplicate) {
      throw new ConflictError("A test definition with this code already exists");
    }

    const created = await tx.testDefinition.create({
      data: {
        code: input.code,
        name: input.name,
        description: optionalText(input.description),
        method: optionalText(input.method),
        createdById: actorId,
        parameters: {
          create: input.parameters.map((parameter, index) =>
            toParameterCreate(parameter, index),
          ),
        },
      },
      include: definitionInclude,
    });

    const dto = toDto(created);
    await recordAudit(tx, {
      actorId,
      action: "TEST_DEFINITION_CREATED",
      entityType: "TEST_DEFINITION",
      entityId: dto.id,
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

async function updateTestDefinition(
  id: number,
  input: TestDefinitionUpdateInput,
  actorId: number,
): Promise<TestDefinitionDto> {
  if (
    input.name === undefined &&
    input.description === undefined &&
    input.method === undefined &&
    input.isActive === undefined &&
    input.parameters === undefined
  ) {
    throw new ValidationError("At least one field must be provided");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.testDefinition.findUnique({
      where: { id },
      include: definitionInclude,
    });
    if (!existing) {
      throw new NotFoundError("Test definition not found");
    }

    const data: Prisma.TestDefinitionUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) {
      data.description = optionalText(input.description);
    }
    if (input.method !== undefined) data.method = optionalText(input.method);
    if (input.isActive !== undefined && input.isActive !== existing.isActive) {
      data.isActive = input.isActive;
      data.deactivatedAt = input.isActive ? null : new Date();
    }

    if (input.parameters !== undefined) {
      await tx.testParameter.deleteMany({ where: { testDefinitionId: id } });
      data.parameters = {
        create: input.parameters.map((parameter, index) =>
          toParameterCreate(parameter, index),
        ),
      };
    }

    const updated = await tx.testDefinition.update({
      where: { id },
      data,
      include: definitionInclude,
    });

    const before = toDto(existing);
    const after = toDto(updated);
    const metadataChanged =
      input.name !== undefined ||
      input.description !== undefined ||
      input.method !== undefined ||
      input.parameters !== undefined;
    const action = metadataChanged
      ? "TEST_DEFINITION_UPDATED"
      : after.isActive
        ? "TEST_DEFINITION_REACTIVATED"
        : "TEST_DEFINITION_DEACTIVATED";

    await recordAudit(tx, {
      actorId,
      action,
      entityType: "TEST_DEFINITION",
      entityId: id,
      before: auditSnapshot(before),
      after: auditSnapshot(after),
    });
    return after;
  });
}

export const testDefinitionService = {
  listTestDefinitions,
  getTestDefinition,
  createTestDefinition,
  updateTestDefinition,
};
