import { randomBytes } from "node:crypto";
import { createReadStream, type ReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Storage abstraction for binary artefacts (attachments, report PDFs).
 * Business code never builds file-system paths itself: it hands a validated
 * stored name to a storage implementation.
 */
export interface FileStorage {
  /** Persists the buffer under `storedName`; fails if the name already exists. */
  save(storedName: string, data: Buffer): Promise<void>;
  read(storedName: string): Promise<Buffer>;
  createReadStream(storedName: string): ReadStream;
  remove(storedName: string): Promise<void>;
  exists(storedName: string): Promise<boolean>;
}

// Stored names are server-generated: 32 hex chars + a short lower-case
// extension. Anything else is rejected, which also blocks path traversal.
const SAFE_STORED_NAME = /^[a-f0-9]{32}\.[a-z0-9]{1,8}$/;

export function isSafeStoredName(storedName: string): boolean {
  return SAFE_STORED_NAME.test(storedName);
}

export function generateStoredName(extension: string): string {
  const ext = extension.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${randomBytes(16).toString("hex")}.${ext}`;
}

function resolveStoredPath(root: string, storedName: string): string {
  if (!isSafeStoredName(storedName)) {
    throw new Error("Invalid stored file name");
  }
  const fullPath = path.resolve(root, storedName);
  if (path.dirname(fullPath) !== root) {
    throw new Error("Invalid stored file name");
  }
  return fullPath;
}

/**
 * Local-disk implementation. The root directory is resolved once (relative
 * paths are resolved against the process working directory) and created
 * lazily on the first save.
 */
export function createLocalFileStorage(rootDir: string): FileStorage {
  const root = path.resolve(process.cwd(), rootDir);

  return {
    async save(storedName, data) {
      const target = resolveStoredPath(root, storedName);
      await fs.mkdir(root, { recursive: true });
      // `wx` guarantees an upload never overwrites another file.
      await fs.writeFile(target, data, { flag: "wx" });
    },

    async read(storedName) {
      return fs.readFile(resolveStoredPath(root, storedName));
    },

    createReadStream(storedName) {
      return createReadStream(resolveStoredPath(root, storedName));
    },

    async remove(storedName) {
      await fs.rm(resolveStoredPath(root, storedName), { force: true });
    },

    async exists(storedName) {
      try {
        await fs.access(resolveStoredPath(root, storedName));
        return true;
      } catch {
        return false;
      }
    },
  };
}
