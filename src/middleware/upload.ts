import crypto from "crypto";
import path from "path";
import multer, { type FileFilterCallback } from "multer";
import type { Request } from "express";
import { MAX_UPLOAD_SIZE_BYTES, UPLOAD_DIR } from "../config";

const allowedExtensions = new Set([
  ".avi",
  ".m4v",
  ".mkv",
  ".mov",
  ".mp4",
  ".mpeg",
  ".mpg",
  ".webm",
  ".wmv"
]);

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase() || ".mp4";
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${extension}`;
    callback(null, uniqueName);
  }
});

const fileFilter = (_req: Request, file: Express.Multer.File, callback: FileFilterCallback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const looksLikeVideo = file.mimetype.startsWith("video/") || allowedExtensions.has(extension);

  if (!looksLikeVideo) {
    callback(new Error("Only video files are supported."));
    return;
  }

  callback(null, true);
};

export default multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES
  }
});
