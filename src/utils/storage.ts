import fs from "fs/promises";
import { OUTPUT_DIR, UPLOAD_DIR } from "../config";

export const ensureStorageDirectories = async (): Promise<void> => {
  await Promise.all([
    fs.mkdir(UPLOAD_DIR, { recursive: true }),
    fs.mkdir(OUTPUT_DIR, { recursive: true })
  ]);
};
