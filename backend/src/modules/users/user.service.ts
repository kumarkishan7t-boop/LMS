import { Prisma, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";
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
import type {
  UserCreateInput,
  UserDto,
  UserListQuery,
  UserUpdateInput,
} from "./user.schema";

const PASSWORD_HASH_ROUNDS = 12;

const userSelect = {
  id: true,
  email: true,
  fullName: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  role: { select: { name: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toDto(user: UserRow): UserDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role.name,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function auditSnapshot(user: UserDto) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
  };
}

async function listUsers(query: UserListQuery) {
  const where: Prisma.UserWhereInput = {};
  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { email: { contains: search } },
      { fullName: { contains: search } },
    ];
  }
  if (query.role) {
    where.role = { name: query.role };
  }
  if (query.isActive !== undefined) {
    where.isActive = query.isActive === "true";
  }

  const pagination: PaginationInput = {
    page: query.page,
    pageSize: query.pageSize,
  };

  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: userSelect,
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
      ...paginationArgs(pagination),
    }),
    prisma.user.count({ where }),
  ]);

  return {
    data: rows.map(toDto),
    meta: paginationMeta(total, pagination),
  };
}

async function getUser(id: number): Promise<UserDto> {
  const user = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!user) {
    throw new NotFoundError("User not found");
  }
  return toDto(user);
}

async function createUser(input: UserCreateInput, actorId: number): Promise<UserDto> {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS);

  return prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { name: input.role } });
    if (!role) {
      throw new NotFoundError(`Role ${input.role} is not configured`);
    }

    const existing = await tx.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictError("A user with this email already exists");
    }

    const created = await tx.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        roleId: role.id,
        isActive: input.isActive ?? true,
      },
      select: userSelect,
    });

    const dto = toDto(created);
    await recordAudit(tx, {
      actorId,
      action: "USER_CREATED",
      entityType: "USER",
      entityId: dto.id,
      after: auditSnapshot(dto),
    });
    return dto;
  });
}

async function updateUser(
  id: number,
  input: UserUpdateInput,
  actorId: number,
): Promise<UserDto> {
  if (
    input.email === undefined &&
    input.fullName === undefined &&
    input.password === undefined &&
    input.role === undefined &&
    input.isActive === undefined
  ) {
    throw new ValidationError("At least one field must be provided");
  }

  const passwordHash =
    input.password === undefined
      ? undefined
      : await bcrypt.hash(input.password, PASSWORD_HASH_ROUNDS);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!existing) {
      throw new NotFoundError("User not found");
    }

    const currentRole = existing.role.name;
    const nextRole = input.role ?? currentRole;
    const nextActive = input.isActive ?? existing.isActive;

    if (id === actorId && input.isActive === false) {
      throw new ConflictError("You cannot deactivate your own account");
    }
    if (id === actorId && input.role !== undefined && input.role !== currentRole) {
      throw new ConflictError("You cannot change your own role");
    }

    // Never allow the last active administrator to be demoted or deactivated.
    const adminRoleLosing =
      currentRole === RoleName.ADMIN &&
      existing.isActive &&
      (nextRole !== RoleName.ADMIN || !nextActive);
    if (adminRoleLosing) {
      const otherActiveAdmins = await tx.user.count({
        where: {
          id: { not: id },
          isActive: true,
          role: { name: RoleName.ADMIN },
        },
      });
      if (otherActiveAdmins === 0) {
        throw new ConflictError("At least one active administrator is required");
      }
    }

    if (input.email !== undefined && input.email !== existing.email) {
      const duplicate = await tx.user.findUnique({
        where: { email: input.email },
      });
      if (duplicate) {
        throw new ConflictError("A user with this email already exists");
      }
    }

    let roleId: number | undefined;
    if (input.role !== undefined && input.role !== currentRole) {
      const role = await tx.role.findUnique({ where: { name: input.role } });
      if (!role) {
        throw new NotFoundError(`Role ${input.role} is not configured`);
      }
      roleId = role.id;
    }

    const updated = await tx.user.update({
      where: { id },
      data: {
        email: input.email,
        fullName: input.fullName,
        roleId,
        isActive: input.isActive,
        passwordHash,
      },
      select: userSelect,
    });

    const deactivated = existing.isActive && !updated.isActive;
    const passwordChanged = passwordHash !== undefined;
    if (deactivated || passwordChanged) {
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const dto = toDto(updated);
    await recordAudit(tx, {
      actorId,
      action: "USER_UPDATED",
      entityType: "USER",
      entityId: dto.id,
      before: auditSnapshot(toDto(existing)),
      after: {
        ...auditSnapshot(dto),
        ...(passwordChanged ? { passwordChanged: true } : {}),
      },
    });
    return dto;
  });
}

export const userService = {
  listUsers,
  getUser,
  createUser,
  updateUser,
};
