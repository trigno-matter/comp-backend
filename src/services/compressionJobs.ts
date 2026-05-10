import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { FILE_TTL_MS, OUTPUT_DIR, VIDEO_CRF, VIDEO_PRESET } from "../config";
import type { CompressionJob, CompressionProgress, SerializedCompressionJob } from "../types/compression";
import {
  protectFile,
  releaseFile,
  removeFileIfExists,
  scheduleFileCleanup
} from "../utils/cleanup";
import { compressVideoToH265 } from "./videoCompressor";

const jobs = new Map<string, CompressionJob>();

const formatRatio = (originalSize: number, compressedSize: number): number => {
  if (!originalSize) {
    return 0;
  }

  return Number(((1 - compressedSize / originalSize) * 100).toFixed(2));
};

const scheduleJobRemoval = (jobId: string): void => {
  const timer = setTimeout(() => {
    jobs.delete(jobId);
  }, FILE_TTL_MS);

  timer.unref();
};

const serializeJob = (job: CompressionJob): SerializedCompressionJob => ({
  id: job.id,
  status: job.status,
  progress: job.progress,
  stage: job.stage,
  originalName: job.originalName,
  originalSize: job.originalSize,
  currentOutputSize: job.currentOutputSize,
  estimatedOutputSize: job.estimatedOutputSize,
  etaSeconds: job.etaSeconds,
  durationSeconds: job.durationSeconds,
  timemarkSeconds: job.timemarkSeconds,
  currentFps: job.currentFps,
  currentKbps: job.currentKbps,
  compressedSize: job.compressedSize,
  compressionRatio: job.compressionRatio,
  fileName: job.outputFileName,
  outputFileName: job.outputFileName,
  downloadUrl: job.downloadUrl,
  error: job.error,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
  expiresAt: job.expiresAt,
  videoCrf: job.videoCrf,
  videoPreset: job.videoPreset,
  expiresInSeconds: job.expiresAt
    ? Math.max(0, Math.floor((job.expiresAt - Date.now()) / 1000))
    : null
});

const updateEstimatedOutputSize = async (job: CompressionJob): Promise<void> => {
  if (job.status !== "processing") {
    return;
  }

  try {
    const output = await fs.stat(job.outputPath);

    if (job.status !== "processing") {
      return;
    }

    job.currentOutputSize = output.size;

    if (job.progress > 0) {
      job.estimatedOutputSize = Math.round(output.size / (job.progress / 100));
    }

    job.updatedAt = new Date().toISOString();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn(`Could not read compression output size for job ${job.id}:`, (error as Error).message);
    }
  }
};

const updateJobProgress = (job: CompressionJob, progress: CompressionProgress): void => {
  const nextPercent = Number.isFinite(progress.percent)
    ? Math.max(0, Math.min(99.5, Number(progress.percent?.toFixed(1))))
    : job.progress;
  const elapsedSeconds = job.processingStartedAt
    ? (Date.now() - job.processingStartedAt) / 1000
    : 0;

  job.status = "processing";
  job.stage = "Compressing";
  job.progress = Math.max(job.progress, nextPercent);
  job.durationSeconds = progress.durationSeconds || job.durationSeconds;
  job.timemarkSeconds = progress.timemarkSeconds || job.timemarkSeconds;
  job.currentFps = Number.isFinite(progress.currentFps) ? progress.currentFps ?? null : job.currentFps;
  job.currentKbps = Number.isFinite(progress.currentKbps) ? progress.currentKbps ?? null : job.currentKbps;
  job.etaSeconds = job.progress > 0 && elapsedSeconds > 0
    ? Math.max(0, Math.round((elapsedSeconds / job.progress) * (100 - job.progress)))
    : null;
  job.updatedAt = new Date().toISOString();

  void updateEstimatedOutputSize(job);
};

const finishJob = async (job: CompressionJob): Promise<void> => {
  const [original, compressed] = await Promise.all([
    fs.stat(job.inputPath),
    fs.stat(job.outputPath)
  ]);

  releaseFile(job.inputPath);
  releaseFile(job.outputPath);
  scheduleFileCleanup(job.inputPath);
  scheduleFileCleanup(job.outputPath);

  job.status = "complete";
  job.stage = "Complete";
  job.progress = 100;
  job.etaSeconds = 0;
  job.originalSize = original.size;
  job.currentOutputSize = compressed.size;
  job.estimatedOutputSize = compressed.size;
  job.compressedSize = compressed.size;
  job.compressionRatio = formatRatio(original.size, compressed.size);
  job.downloadUrl = `/outputs/${job.outputFileName}`;
  job.expiresAt = Date.now() + FILE_TTL_MS;
  job.updatedAt = new Date().toISOString();

  scheduleJobRemoval(job.id);
};

const failJob = async (job: CompressionJob, error: unknown): Promise<void> => {
  releaseFile(job.inputPath);
  releaseFile(job.outputPath);

  await Promise.all([
    removeFileIfExists(job.inputPath),
    removeFileIfExists(job.outputPath)
  ]);

  job.status = "error";
  job.stage = "Error";
  job.error = error instanceof Error ? error.message : "Compression failed.";
  job.updatedAt = new Date().toISOString();
  job.expiresAt = Date.now() + FILE_TTL_MS;

  scheduleJobRemoval(job.id);
};

const runJob = async (job: CompressionJob): Promise<void> => {
  try {
    job.status = "processing";
    job.stage = "Preparing";
    job.processingStartedAt = Date.now();
    job.updatedAt = new Date().toISOString();

    await compressVideoToH265({
      inputPath: job.inputPath,
      outputPath: job.outputPath,
      onProgress: (progress) => updateJobProgress(job, progress)
    });

    await finishJob(job);
  } catch (error) {
    await failJob(job, error);
  }
};

export const createCompressionJob = (file: Express.Multer.File): SerializedCompressionJob => {
  const jobId = crypto.randomUUID();
  const outputFileName = `compressed-${path.parse(file.filename).name}.mp4`;
  const outputPath = path.join(OUTPUT_DIR, outputFileName);
  const timestamp = new Date().toISOString();

  const job: CompressionJob = {
    id: jobId,
    status: "queued",
    stage: "Queued",
    progress: 0,
    originalName: file.originalname,
    originalSize: file.size,
    inputPath: file.path,
    outputPath,
    outputFileName,
    currentOutputSize: 0,
    estimatedOutputSize: null,
    etaSeconds: null,
    durationSeconds: null,
    timemarkSeconds: null,
    currentFps: null,
    currentKbps: null,
    compressedSize: null,
    compressionRatio: null,
    downloadUrl: null,
    error: null,
    videoCrf: VIDEO_CRF,
    videoPreset: VIDEO_PRESET,
    processingStartedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    expiresAt: null
  };

  protectFile(job.inputPath);
  protectFile(job.outputPath);
  jobs.set(job.id, job);
  runJob(job).catch((error: Error) => {
    console.error(`Compression job ${job.id} failed unexpectedly:`, error.message);
  });

  return serializeJob(job);
};

export const getCompressionJob = (jobId: string): SerializedCompressionJob | null => {
  const job = jobs.get(jobId);
  return job ? serializeJob(job) : null;
};
