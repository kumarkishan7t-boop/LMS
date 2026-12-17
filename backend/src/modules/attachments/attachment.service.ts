import { randomBytes } from "node:crypto";
import { createReadStream, type ReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Prisma, RoleName } from "@prisma/client";
import { recordAudit } from "../../common/audit";
import { prisma } from "../../common/prisma";
import { generateStoredName, isSafeStoredName } from "../../common/storage";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../../common/errors";

// MIME type allowlist for attachments
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface AttachmentInput {
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  data: Buffer;
}

export function isAllowedMimeType(mimeType: string): boolean {
  return ALLOWED_MIME_TYPES.some((allowed) => allowed.toLowerCase() === mimeType.toLowerCase());
}

export function validateAttachmentInput(input: AttachmentInput): string | null {
  if (!isAllowedMimeType(input.mimeType)) {
    return `MIME type ${input.mimeType} is not allowed. Allowed: ${ALLOWED_MIME_TYPES.join(", ")}`;
  }
  if (input.sizeBytes > MAX_UPLOAD_BYTES) {
    return `File size ${input.sizeBytes} exceeds maximum ${MAX_UPLOAD_BYTES}`;
  }
  return null;
}

export function createAttachmentService() {
  const storage = createLocalFileStorage("./uploads");

  return {
    async uploadAttachment(
      sampleTestId: number,
      actorId: number,
      input: AttachmentInput,
    ): Promise<{ id: number; storedName: string; mimeType: string; sizeBytes: number }> {
      const validationError = validateAttachmentInput(input);
      if (validationError) {
        throw new ValidationError(validationError);
      }

      const storedName = generateStoredName(path.extname(input.originalName));

      if (!isSafeStoredName(storedName)) {
        throw new ValidationError("Invalid stored file name");
      }

      // Save file first, then create DB record in transaction
      await storage.save(storedName, input.data);

      const created = await prisma.$transaction(async (tx) => {
        const attachment = await tx.attachment.create({
          data: {
            sampleTestId,
            uploadedById: actorId,
            originalName: input.originalName,
            storedName,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
            checksum: input.data.toString("hex").substring(0, 64),
          },
          select: { id: true, storedName: true, mimeType: true, sizeBytes: true },
        });

        await recordAudit(tx, {
          actorId,
          action: "ATTACHMENT_UPLOADED",
          entityType: "SAMPLE_TEST",
          entityId: String(sampleTestId),
          before: null,
          after: {
            storedName,
            mimeType: input.mimeType,
            sizeBytes: input.sizeBytes,
          },
        });

        return attachment;
      });

      return { id: created.id, storedName, mimeType: created.mimeType, sizeBytes: created.sizeBytes };
    },

    async listAttachments(sampleTestId: number, viewerRole: RoleName): Promise<Array<{ id: number; storedName: string; mimeType: string; sizeBytes: number; uploadedAt: Date; uploadedBy: { id: number; fullName: string } }>> {
      const attachments = await prisma.attachment.findMany({
        where: { sampleTestId },
        orderBy: { createdAt: "desc" },
        select: { id: true, storedName: true, mimeType: true, sizeBytes: true, createdAt: true, uploadedBy: { select: { id: true, fullName: true } } },
      });

      return attachments.map((a) => ({
        id: a.id,
        storedName: a.storedName,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        uploadedAt: a.createdAt,
        uploadedBy: a.uploadedBy,
      }));
    },

    async downloadAttachment(storedName: string): Promise<Buffer> {
      if (!isSafeStoredName(storedName)) {
        throw new ValidationError("Invalid stored file name");
      }
      return await storage.read(storedName);
    },

    async removeAttachment(attachmentId: number, actorId: number, viewerRole: RoleName): Promise<void> {
      const attachment = await prisma.attachment.findUnique({
        where: { id: attachmentId },
        select: { sampleTestId: true, uploadedById: true, storedName: true },
      });

      if (!attachment) {
        throw new NotFoundError("Attachment not found");
      }

      // Analysts can only remove their own attachments
      if (viewerRole === RoleName.ANALYST && attachment.uploadedById !== actorId) {
        throw new ForbiddenError("You can only remove your own attachments");
      }

      await prisma.$transaction(async (tx) => {
        await tx.attachment.delete({
          where: { id: attachmentId },
        });

        await storage.remove(attachment.storedName);

        await recordAudit(tx, {
          actorId,
          action: "ATTACHMENT_REMOVED",
          entityType: "SAMPLE_TEST",
          entityId: String(attachment.sampleTestId),
          before: { storedName: attachment.storedName },
          after: null,
        });
      });
    },
  };
}

function createLocalFileStorage(rootDir: string) {
  const root = path.resolve(process.cwd(), rootDir);

  return {
    async save(storedName: string, data: Buffer) {
      if (!isSafeStoredName(storedName)) {
        throw new Error("Invalid stored file name");
      }
      const fullPath = path.resolve(root, storedName);
      if (path.dirname(fullPath) !== root) {
        throw new Error("Invalid stored file name");
      }
      await fs.mkdir(root, { recursive: true });
      await fs.writeFile(fullPath, data, { flag: "wx" });
    },

    async read(storedName: string): Promise<Buffer> {
      if (!isSafeStoredName(storedName)) {
        throw new Error("Invalid stored file name");
      }
      return fs.readFile(path.resolve(root, storedName));
    },

    async remove(storedName: string) {
      if (!isSafeStoredName(storedName)) {
        throw new Error("Invalid stored file name");
      }
      await fs.rm(path.resolve(root, storedName), { force: true });
    },
  };
}
