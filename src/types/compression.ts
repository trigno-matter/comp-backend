export type CompressionStatus = "queued" | "processing" | "complete" | "error";

export interface CompressionProgress {
  percent?: number;
  timemark?: string;
  currentFps?: number;
  currentKbps?: number;
  durationSeconds?: number;
  timemarkSeconds?: number;
}

export interface CompressionJob {
  id: string;
  status: CompressionStatus;
  stage: string;
  progress: number;
  originalName: string;
  originalSize: number;
  inputPath: string;
  outputPath: string;
  outputFileName: string;
  currentOutputSize: number;
  estimatedOutputSize: number | null;
  etaSeconds: number | null;
  durationSeconds: number | null;
  timemarkSeconds: number | null;
  currentFps: number | null;
  currentKbps: number | null;
  compressedSize: number | null;
  compressionRatio: number | null;
  downloadUrl: string | null;
  error: string | null;
  videoCrf: number;
  videoPreset: string;
  processingStartedAt: number | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: number | null;
}

export type SerializedCompressionJob = Omit<
  CompressionJob,
  "inputPath" | "outputPath" | "processingStartedAt"
> & {
  fileName: string;
  expiresInSeconds: number | null;
};

export interface CompressVideoOptions {
  inputPath: string;
  outputPath: string;
  onProgress?: (progress: CompressionProgress) => void;
}
