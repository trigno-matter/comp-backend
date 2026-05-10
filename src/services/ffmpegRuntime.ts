import { spawn } from "child_process";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStaticPath from "ffmpeg-static";

if (ffmpegStaticPath) {
  ffmpeg.setFfmpegPath(ffmpegStaticPath);
}

const encoderCheckPromises = new Map<string, Promise<void>>();

export const getFfmpegPath = (): string => ffmpegStaticPath || "ffmpeg";

export const verifyEncoder = (encoderName: string): Promise<void> => {
  const existingCheck = encoderCheckPromises.get(encoderName);

  if (existingCheck) {
    return existingCheck;
  }

  const checkPromise = new Promise<void>((resolve, reject) => {
    const ffmpegProcess = spawn(getFfmpegPath(), ["-hide_banner", "-encoders"], {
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
      reject(new Error(`FFmpeg is not available. Install FFmpeg with ${encoderName} or keep ffmpeg-static installed.`));
    });

    ffmpegProcess.on("close", (code) => {
      if (code !== 0) {
        reject(new Error("FFmpeg encoder check failed."));
        return;
      }

      if (!output.includes(encoderName)) {
        reject(new Error(`FFmpeg is available, but the ${encoderName} encoder is missing.`));
        return;
      }

      resolve();
    });
  }).catch((error: Error) => {
    encoderCheckPromises.delete(encoderName);
    throw error;
  });

  encoderCheckPromises.set(encoderName, checkPromise);

  return checkPromise;
};

export const verifyH265Encoder = (): Promise<void> => verifyEncoder("libx265");

export { ffmpeg };
