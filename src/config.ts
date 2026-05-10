import path from "path";

const backendRoot = path.resolve(__dirname, "..");

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const PORT = toNumber(process.env.PORT, 4000);

export const FRONTEND_ORIGINS = (
  process.env.FRONTEND_ORIGIN ||
  "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const FILE_TTL_MS = toNumber(process.env.FILE_TTL_MS, 10 * 60 * 1000);
export const MAX_UPLOAD_MB = toNumber(process.env.MAX_UPLOAD_MB, 1536);
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const VIDEO_CODEC = process.env.VIDEO_CODEC || "libx264";
export const VIDEO_CRF = toNumber(process.env.VIDEO_CRF, 30);
export const VIDEO_PRESET = process.env.VIDEO_PRESET || "veryfast";
export const VIDEO_THREADS = Math.max(1, toNumber(process.env.VIDEO_THREADS, 1));
export const MAX_VIDEO_WIDTH = Math.max(0, toNumber(process.env.MAX_VIDEO_WIDTH, 1280));
export const UPLOAD_DIR = path.join(backendRoot, "uploads");
export const OUTPUT_DIR = path.join(backendRoot, "outputs");
