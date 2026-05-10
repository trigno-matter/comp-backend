import path from "path";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import multer from "multer";
import { FRONTEND_ORIGINS, MAX_UPLOAD_MB, OUTPUT_DIR, PORT, VIDEO_CODEC } from "./config";
import compressRouter from "./routes/compress";
import { getFfmpegPath, verifyEncoder } from "./services/ffmpegRuntime";
import { startCleanupJob } from "./utils/cleanup";
import { ensureStorageDirectories } from "./utils/storage";

const app = express();

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || FRONTEND_ORIGINS.includes("*") || FRONTEND_ORIGINS.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error("Not allowed by CORS."));
  },
  methods: ["GET", "POST", "OPTIONS"]
}));
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/outputs", express.static(OUTPUT_DIR, {
  setHeaders: (res, filePath) => {
    res.setHeader("Content-Disposition", `attachment; filename="${path.basename(filePath)}"`);
  }
}));

app.use(compressRouter);

const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE"
      ? `File too large. Maximum upload size is ${MAX_UPLOAD_MB} MB / 1.5 GB.`
      : error.message;

    res.status(400).json({ message });
    return;
  }

  const message = error instanceof Error ? error.message : "Unknown server error.";
  const statusCode = message === "Only video files are supported." ? 400 : 500;
  const isFfmpegError = /ffmpeg|libx264|libx265|encoder|codec|SIGKILL/i.test(message);
  const serverMessage = isFfmpegError
    ? message
    : "Video compression failed. Confirm FFmpeg is available with the configured video encoder.";

  res.status(statusCode).json({
    message: statusCode === 500 ? serverMessage : message
  });
};

app.use(errorHandler);

ensureStorageDirectories()
  .then(async () => {
    startCleanupJob();

    try {
      await verifyEncoder(VIDEO_CODEC);
      console.log(`FFmpeg ready: ${getFfmpegPath()} using ${VIDEO_CODEC}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown FFmpeg warning.";
      console.warn(`FFmpeg warning: ${message}`);
    }

    const server = app.listen(PORT, () => {
      console.log(`Video compressor API running at http://localhost:${PORT}`);
    });

    server.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        console.error(`Port ${PORT} is already in use. Close the process using it, then run npm run dev again.`);
        process.exit(1);
      }

      throw error;
    });
  })
  .catch((error: Error) => {
    console.error("Failed to initialize storage directories:", error);
    process.exit(1);
  });
