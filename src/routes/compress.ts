import { Router } from "express";
import upload from "../middleware/upload";
import { createCompressionJob, getCompressionJob } from "../services/compressionJobs";
import { removeFileIfExists } from "../utils/cleanup";

const router = Router();

router.post("/compress", upload.single("video"), async (req, res, next) => {
  if (!req.file) {
    res.status(400).json({ message: "Upload a video file using the field name 'video'." });
    return;
  }

  try {
    const job = createCompressionJob(req.file);
    res.status(202).json(job);
  } catch (error) {
    await removeFileIfExists(req.file.path);
    next(error);
  }
});

router.get("/compress/:jobId", (req, res) => {
  const job = getCompressionJob(req.params.jobId);

  if (!job) {
    res.status(404).json({ message: "Compression job not found or expired." });
    return;
  }

  res.json(job);
});

export default router;
