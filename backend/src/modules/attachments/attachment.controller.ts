import type { Request, Response } from "express";
import { UnauthenticatedError } from "../../common/errors";
import { createAttachmentService } from "./attachment.service";
import path from "node:path";

// Create the service instance (local disk storage under ./uploads)
const attachmentService = createAttachmentService();

export async function uploadAttachment(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }

  const sampleTestId = (req.validated?.params as { sampleTestId: number }).sampleTestId;
  if (sampleTestId === undefined) {
    res.status(400).json({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "sampleTestId parameter required",
    });
    return;
  }

  // Multer will have parsed the file into req.file
  const file = (req as any).file;
  if (!file) {
    res.status(400).json({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "No file uploaded",
    });
    return;
  }

  const originalName = file.originalname;
  const mimeType = file.mimetype;
  const sizeBytes = file.size;
  const data = file.buffer;

  const input: { originalName: string; mimeType: string; sizeBytes: number; data: Buffer } = {
    originalName,
    mimeType,
    sizeBytes,
    data,
  };

  try {
    const result = await attachmentService.uploadAttachment(
      sampleTestId,
      req.auth.id,
      input,
    );
    res.status(201).json({ data: result });
  } catch (error: any) {
    const code = error.statusCode ?? 500;
    res.status(code).json({
      statusCode: code,
      code: error.code ?? "INTERNAL_ERROR",
      message: error.message,
    });
  }
}

export async function listAttachments(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }

  const sampleTestId = (req.validated?.params as { sampleTestId: number }).sampleTestId;
  if (sampleTestId === undefined) {
    res.status(400).json({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "sampleTestId parameter required",
    });
    return;
  }

  try {
    const attachments = await attachmentService.listAttachments(
      sampleTestId,
      req.auth.role,
    );
    res.json({ data: attachments });
  } catch (error: any) {
    const code = error.statusCode ?? 500;
    res.status(code).json({
      statusCode: code,
      code: error.code ?? "INTERNAL_ERROR",
      message: error.message,
    });
  }
}

export async function downloadAttachment(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }

  const storedName = (req.validated?.params as { storedName: string }).storedName;
  if (storedName === undefined) {
    res.status(400).json({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "storedName parameter required",
    });
    return;
  }

  try {
    const buffer = await attachmentService.downloadAttachment(storedName);
    // Determine mime type from buffer content
    const mimeType = buffer.toString("utf8").includes("%PDF") ? "application/pdf" : "application/octet-stream";
    res.set("Content-Disposition", `attachment; filename="${storedName}"`);
    res.set("Content-Type", mimeType);
    res.send(buffer);
  } catch (error: any) {
    const code = error.statusCode ?? 500;
    res.status(code).json({
      statusCode: code,
      code: error.code ?? "INTERNAL_ERROR",
      message: error.message,
    });
  }
}

export async function removeAttachment(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthenticatedError();
  }

  const attachmentId = (req.validated?.params as { attachmentId: number }).attachmentId;
  if (attachmentId === undefined) {
    res.status(400).json({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "attachmentId parameter required",
    });
    return;
  }

  try {
    await attachmentService.removeAttachment(
      attachmentId,
      req.auth.id,
      req.auth.role,
    );
    res.status(204).send();
  } catch (error: any) {
    const code = error.statusCode ?? 500;
    res.status(code).json({
      statusCode: code,
      code: error.code ?? "INTERNAL_ERROR",
      message: error.message,
    });
  }
}
