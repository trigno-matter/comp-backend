import fs from "fs/promises";
import path from "path";
import { FILE_TTL_MS, OUTPUT_DIR, UPLOAD_DIR } from "../config";

const protectedFiles = new Set<string>();

const normalizePath = (filePath: string): string => path.resolve(filePath);

export const protectFile = (filePath: string): void => {
  protectedFiles.add(normalizePath(filePath));
};

export const releaseFile = (filePath: string): void => {
  protectedFiles.delete(normalizePath(filePath));
};

const isProtectedFile = (filePath: string): boolean => protectedFiles.has(normalizePath(filePath));

export const removeFileIfExists = async (filePath: string): Promise<void> => {
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
};

export const scheduleFileCleanup = (filePath: string, delayMs = FILE_TTL_MS): void => {
  const timer = setTimeout(() => {
    removeFileIfExists(filePath).catch((error: Error) => {
      console.error(`Failed to clean up ${filePath}:`, error.message);
    });
  }, delayMs);

  timer.unref();
};

export const cleanDirectory = async (directory: string, ttlMs = FILE_TTL_MS): Promise<void> => {
  const now = Date.now();
  const entries = await fs.readdir(directory, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isFile() || entry.name === ".gitkeep") {
        return;
      }

      const filePath = path.join(directory, entry.name);

      if (isProtectedFile(filePath)) {
        return;
      }

      const stats = await fs.stat(filePath);

      if (now - stats.mtimeMs >= ttlMs) {
        await removeFileIfExists(filePath);
      }
    })
  );
};

export const startCleanupJob = (directories = [UPLOAD_DIR, OUTPUT_DIR]): NodeJS.Timeout => {
  const runCleanup = (): void => {
    Promise.all(directories.map((directory) => cleanDirectory(directory))).catch((error: Error) => {
      console.error("Cleanup job failed:", error.message);
    });
  };

  runCleanup();

  const timer = setInterval(runCleanup, 60 * 1000);
  timer.unref();

  return timer;
};
