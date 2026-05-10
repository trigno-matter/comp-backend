import { spawn } from "child_process";
import fs from "fs/promises";
import type { FfmpegCommand } from "fluent-ffmpeg";
import { MAX_VIDEO_WIDTH, VIDEO_CODEC, VIDEO_CRF, VIDEO_PRESET, VIDEO_THREADS } from "../config";
import type { CompressVideoOptions, CompressionProgress } from "../types/compression";
import { ffmpeg, getFfmpegPath, verifyEncoder } from "./ffmpegRuntime";

const parseTimemarkToSeconds = (timemark?: string): number => {
  if (!timemark) {
    return 0;
  }

  const parts = timemark.split(":").map(Number);

  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
    return 0;
  }

  const [hours, minutes, seconds] = parts;
  return hours * 3600 + minutes * 60 + seconds;
};

const parseDurationToSeconds = (ffmpegOutput: string): number => {
  const match = ffmpegOutput.match(/Duration:\s(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);

  if (!match) {
    return 0;
  }

  const [, hours, minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
};

const getVideoDurationSeconds = (inputPath: string): Promise<number> => {
  return new Promise((resolve) => {
    const ffmpegProcess = spawn(getFfmpegPath(), ["-hide_banner", "-i", inputPath], {
      windowsHide: true
    });

    let output = "";

    ffmpegProcess.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });

    ffmpegProcess.stderr.on("data", (chunk: Buffer) => {
      output += chunk.toString();
    });

    ffmpegProcess.on("error", () => {
      resolve(0);
    });

    ffmpegProcess.on("close", () => {
      resolve(parseDurationToSeconds(output));
    });
  });
};

type CompressionAttempt = {
  codec: string;
  crf: number;
  preset: string;
  threads: number;
  maxWidth: number;
  label: string;
};

const isRetryableFfmpegKill = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /SIGKILL|killed|ENOMEM|out of memory/i.test(message);
};

const runCompressionAttempt = async ({
  inputPath,
  outputPath,
  durationSeconds,
  attempt,
  onProgress
}: CompressVideoOptions & {
  durationSeconds: number;
  attempt: CompressionAttempt;
}): Promise<void> => {
  await verifyEncoder(attempt.codec);

  await new Promise<void>((resolve, reject) => {
    const command: FfmpegCommand = ffmpeg(inputPath)
      .inputOptions(["-nostdin"])
      .videoCodec(attempt.codec)
      .audioCodec("aac")
      .audioBitrate("96k")
      .outputOptions([
        "-y",
        `-crf ${attempt.crf}`,
        `-preset ${attempt.preset}`,
        `-threads ${attempt.threads}`,
        "-movflags +faststart",
        "-pix_fmt yuv420p"
      ]);

    if (attempt.codec === "libx265") {
      command.outputOptions(["-tag:v hvc1"]);
    }

    if (attempt.maxWidth > 0) {
      command.videoFilters(`scale=w='min(${attempt.maxWidth},iw)':h=-2`);
    }

    command
      .on("progress", (progress: CompressionProgress) => {
        if (!onProgress) {
          return;
        }

        const timemarkSeconds = parseTimemarkToSeconds(progress.timemark);
        const calculatedPercent =
          durationSeconds > 0 && timemarkSeconds > 0
            ? (timemarkSeconds / durationSeconds) * 100
            : progress.percent;

        onProgress({
          ...progress,
          percent: calculatedPercent,
          durationSeconds,
          timemarkSeconds
        });
      })
      .on("end", () => resolve())
      .on("error", reject);

    command.save(outputPath);
  });
};

export const compressVideoToH265 = async ({
  inputPath,
  outputPath,
  onProgress
}: CompressVideoOptions): Promise<void> => {
  const durationSeconds = await getVideoDurationSeconds(inputPath);
  const attempts: CompressionAttempt[] = [
    {
      codec: VIDEO_CODEC,
      crf: VIDEO_CRF,
      preset: VIDEO_PRESET,
      threads: VIDEO_THREADS,
      maxWidth: MAX_VIDEO_WIDTH,
      label: "primary"
    },
    {
      codec: "libx264",
      crf: Math.max(VIDEO_CRF, 32),
      preset: "ultrafast",
      threads: 1,
      maxWidth: Math.min(MAX_VIDEO_WIDTH || 854, 854),
      label: "low-memory fallback"
    }
  ];

  let lastError: unknown;

  for (const [index, attempt] of attempts.entries()) {
    try {
      await fs.rm(outputPath, { force: true });
      await runCompressionAttempt({
        inputPath,
        outputPath,
        durationSeconds,
        attempt,
        onProgress
      });
      return;
    } catch (error) {
      lastError = error;

      if (index === attempts.length - 1 || !isRetryableFfmpegKill(error)) {
        throw error;
      }

      console.warn(`FFmpeg ${attempt.label} attempt was killed. Retrying with low-memory settings.`);
    }
  }

  throw lastError;
};
