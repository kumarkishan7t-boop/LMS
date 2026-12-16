import type { Customer, Prisma } from "@prisma/client";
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
import { optionalText } from "../../common/validation";
import type {
  CustomerCreateInput,
  CustomerDto,
  CustomerListQuery,
  CustomerUpdateInput,
} from "./customer.schema";

function toDto(customer: Customer): CustomerDto {
  return {
    id: customer.id,
    name: customer.name,
    contactName: customer.contactName,
    email: customer.email,
    phone: customer.phone,
    address: customer.address,
    isActive: customer.isActive,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

function auditSnapshot(customer: CustomerDto) {
  return {
    id: customer.id,
    name: customer.name,
    contactName: customer.contactName,
    email: customer.email,
    phone: customer.phone,
    address: customer.address,
    isActive: customer.isActive,
  };
}

async function listCustomers(query: CustomerListQuery) {
  const where: Prisma.CustomerWhereInput = {};
  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { name: { contains: search } },
      { contactName: { contains: search } },
      { email: { contains: search } },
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
    prisma.customer.findMany({
      where,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      ...paginationArgs(pagination),
    }),
    prisma.customer.count({ where }),
  ]);

  return {
    data: rows.map(toDto),
    meta: paginationMeta(total, pagination),
  };
}

async function getCustomer(id: number): Promise<CustomerDto> {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) {
    throw new NotFoundError("Customer not found");
  }
  return toDto(customer);
}

async function createCustomer(
  input: CustomerCreateInput,
  actorId: number,
): Promise<CustomerDto> {
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.customer.findFirst({
      where: { name: input.name },
    });
    if (duplicate) {
      throw new ConflictError("A customer with this name already exists");
    }

    const created = await tx.customer.create({
      data: {
        name: input.name,
        contactName: optionalText(input.contactName),
        email: optionalText(input.email),
        phone: optionalText(input.phone),
        address: optionalText(input.address),
        isActive: input.isActive ?? true,
      },
    });

    const dto = toDto(created);
    await recordAudit(tx, {
      actorId,
      action: "CUSTOMER_CREATED",
      entityType: "CUSTOMER",
      entityId: dto.id,
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

async function updateCustomer(
  id: number,
  input: CustomerUpdateInput,
  actorId: number,
): Promise<CustomerDto> {
  const fields = Object.values(input).some((value) => value !== undefined);
  if (!fields) {
    throw new ValidationError("At least one field must be provided");
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Customer not found");
    }

    if (input.name !== undefined && input.name !== existing.name) {
      const duplicate = await tx.customer.findFirst({
        where: { name: input.name, id: { not: id } },
      });
      if (duplicate) {
        throw new ConflictError("A customer with this name already exists");
      }
    }

    const data: Prisma.CustomerUncheckedUpdateInput = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.contactName !== undefined) {
      data.contactName = optionalText(input.contactName);
    }
    if (input.email !== undefined) data.email = optionalText(input.email);
    if (input.phone !== undefined) data.phone = optionalText(input.phone);
    if (input.address !== undefined) data.address = optionalText(input.address);
    if (input.isActive !== undefined) data.isActive = input.isActive;

    const updated = await tx.customer.update({ where: { id }, data });

    const dto = toDto(updated);
    await recordAudit(tx, {
      actorId,
      action: "CUSTOMER_UPDATED",
      entityType: "CUSTOMER",
      entityId: dto.id,
      before: auditSnapshot(toDto(existing)),
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

export const customerService = {
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
};
