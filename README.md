# H.265 Video Compressor

A full-stack video compressor built with:

- Backend: Node.js, Express, Multer, fluent-ffmpeg
- Frontend: Next.js, React, Tailwind CSS, Axios
- Codec: H.265 / HEVC using `libx265`
- Quality mode: CRF-based compression, default `CRF 28`
- UI: dark mode upload tool with progress, ETA, download, and before/after preview

The app uploads a video to the backend, compresses it with FFmpeg, tracks compression as a background job, and returns a downloadable compressed video.

## Features

- Drag-and-drop video upload
- Upload progress using Axios `onUploadProgress`
- Live compression progress using backend polling
- ETA and encoding speed display
- Estimated final output size while compression is running
- Final compressed size and reduction percentage
- Before/after video preview
- Download button after compression completes
- Railway-friendly H.264 compression with `libx264` by default
- Configurable quality with `VIDEO_CRF`
- Configurable speed/compression preset with `VIDEO_PRESET`
- 1.5 GB default upload limit
- Automatic cleanup for uploaded and compressed files
- CORS configured for local Next.js frontend
- Bundled FFmpeg through `ffmpeg-static`
- Low-memory FFmpeg defaults for Railway: `VIDEO_THREADS=1`, `VIDEO_PRESET=veryfast`, `MAX_VIDEO_WIDTH=1280`

## Project Structure

```txt
.
|-- backend/
|   |-- index.js
|   |-- package.json
|   |-- .env.example
|   |-- uploads/
|   |-- outputs/
|   `-- src/
|       |-- config.js
|       |-- middleware/
|       |   `-- upload.js
|       |-- routes/
|       |   `-- compress.js
|       |-- services/
|       |   |-- compressionJobs.js
|       |   |-- ffmpegRuntime.js
|       |   `-- videoCompressor.js
|       `-- utils/
|           |-- cleanup.js
|           `-- storage.js
|
|-- frontend/
|   |-- package.json
|   |-- .env.local.example
|   |-- app/
|   |   |-- globals.css
|   |   |-- layout.jsx
|   |   `-- page.jsx
|   |-- components/
|   |   `-- VideoUploader.jsx
|   `-- lib/
|       `-- api.js
|
`-- README.md
```

## How It Works

1. The user selects or drops a video in the frontend.
2. The frontend sends the file to `POST /compress`.
3. The backend saves the upload in `backend/uploads/`.
4. The backend creates a compression job and immediately returns a `jobId`.
5. FFmpeg starts compressing the video in the background.
6. The frontend polls `GET /compress/:jobId`.
7. The UI displays progress, ETA, speed, encoded size, and estimated final size.
8. When complete, the backend exposes the compressed file from `backend/outputs/`.
9. The frontend shows the compressed preview and enables the download button.
10. Files are cleaned automatically after the configured cleanup time.

## Requirements

- Node.js 18 or newer
- npm
- Windows PowerShell, Command Prompt, macOS terminal, or Linux terminal

System FFmpeg is not required because the backend uses `ffmpeg-static`.

The bundled FFmpeg binary includes `libx265`, which is required for H.265 compression.

## First-Time Setup

Open a terminal in the project root:

```powershell
cd D:\vc
```

Install backend dependencies:

```powershell
cd backend
npm install
```

Install frontend dependencies:

```powershell
cd ..\frontend
npm install
```

## Run The App

Open two terminals.

Terminal 1, backend:

```powershell
cd D:\vc\backend
npm run dev
```

Backend URL:

```txt
http://localhost:4000
```

Terminal 2, frontend:

```powershell
cd D:\vc\frontend
npm run dev
```

Frontend URL:

```txt
http://localhost:3000
```

Open this in your browser:

```txt
http://localhost:3000
```

## If Port Is Already In Use

Check ports:

```powershell
Get-NetTCPConnection -LocalPort 3000,3001,4000 -State Listen
```

Stop a process by PID:

```powershell
Stop-Process -Id <PID> -Force
```

Use frontend on another port:

```powershell
cd D:\vc\frontend
npm run dev -- -p 3001
```

The backend accepts local frontend origins for `3000` and `3001` by default.

## Backend Environment Variables

Create `backend/.env` if you want custom backend settings.

Example:

```env
PORT=4000
FRONTEND_ORIGIN=http://localhost:3000,http://localhost:3001
FILE_TTL_MS=600000
MAX_UPLOAD_MB=1536
VIDEO_CRF=28
VIDEO_PRESET=fast
```

### Backend Env Explanation

`PORT`

Backend server port. Default:

```txt
4000
```

`FRONTEND_ORIGIN`

Comma-separated frontend URLs allowed by CORS. Default allows:

```txt
http://localhost:3000
http://127.0.0.1:3000
http://localhost:3001
http://127.0.0.1:3001
```

`FILE_TTL_MS`

How long uploaded and compressed files stay before cleanup. Default:

```txt
600000 ms = 10 minutes
```

`MAX_UPLOAD_MB`

Maximum upload size in MB. Default:

```txt
1536 MB = 1.5 GB
```

For 2 GB uploads:

```powershell
$env:MAX_UPLOAD_MB=2048
npm run dev
```

`VIDEO_CRF`

Controls quality and size.

- Lower CRF = better quality, larger file
- Higher CRF = smaller file, lower quality

Recommended values:

```txt
26 = higher visual quality
28 = balanced default
30 = smaller file, more quality loss
```

`VIDEO_PRESET`

Controls encoding speed and compression efficiency.

- Faster preset = quicker compression, slightly larger output
- Slower preset = longer compression, slightly smaller output

Recommended values:

```txt
veryfast = quickest
fast     = good default
medium   = slower but more efficient
slow     = not recommended for large local files unless you can wait
```

Fast but decent quality:

```powershell
$env:VIDEO_PRESET="veryfast"
$env:VIDEO_CRF="28"
npm run dev
```

Better quality:

```powershell
$env:VIDEO_PRESET="fast"
$env:VIDEO_CRF="26"
npm run dev
```

## Frontend Environment Variables

Create `frontend/.env.local` if the backend is not using the default URL.

Example:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## API Reference

### Health Check

```txt
GET /health
```

Response:

```json
{
  "status": "ok"
}
```

### Start Compression

```txt
POST /compress
```

Request:

- Content type: `multipart/form-data`
- File field name: `video`

Example response:

```json
{
  "id": "job-id",
  "status": "queued",
  "progress": 0,
  "originalName": "video.mp4",
  "originalSize": 56623104,
  "currentOutputSize": 0,
  "estimatedOutputSize": null,
  "downloadUrl": null,
  "videoCrf": 28,
  "videoPreset": "fast"
}
```

### Get Compression Progress

```txt
GET /compress/:jobId
```

Processing response:

```json
{
  "id": "job-id",
  "status": "processing",
  "progress": 42.5,
  "stage": "Compressing",
  "currentOutputSize": 10485760,
  "estimatedOutputSize": 24672376,
  "etaSeconds": 75,
  "currentFps": 38,
  "videoCrf": 28,
  "videoPreset": "fast"
}
```

Complete response:

```json
{
  "id": "job-id",
  "status": "complete",
  "progress": 100,
  "fileName": "compressed-video.mp4",
  "downloadUrl": "/outputs/compressed-video.mp4",
  "originalSize": 56623104,
  "compressedSize": 24672376,
  "compressionRatio": 56.43,
  "expiresInSeconds": 600
}
```

### Download Output

```txt
GET /outputs/:fileName
```

The frontend builds the final download URL like this:

```txt
http://localhost:4000/outputs/:fileName
```

## Compression Logic

The backend uses `fluent-ffmpeg` with the bundled FFmpeg binary:

```js
ffmpeg(inputPath)
  .videoCodec("libx265")
  .audioCodec("aac")
  .outputOptions([
    `-crf ${VIDEO_CRF}`,
    `-preset ${VIDEO_PRESET}`,
    "-movflags +faststart",
    "-tag:v hvc1",
    "-pix_fmt yuv420p"
  ])
  .save(outputPath);
```

### Why H.265?

H.265, also called HEVC, usually produces smaller files than H.264 at similar visual quality. It is useful for high-efficiency compression, especially for large videos.

### Why CRF?

CRF is a quality-based mode. Instead of forcing an exact output size, FFmpeg targets a visual quality level.

That means:

- Final file size cannot be known exactly before compression finishes.
- The app shows an estimated final size while compression is running.
- The final actual size appears when the job completes.

## Preview Notes

The frontend shows:

- Before preview: original selected file using a browser object URL
- After preview: compressed output using the backend download URL

Important browser note:

H.265 playback support depends on the browser and system codec support. If the compressed video downloads correctly but does not preview in Chrome, that is usually browser codec support, not a backend compression failure.

## Expected Compression Time

Compression time depends more on these factors than file size:

- Video duration
- Resolution, such as 720p, 1080p, 4K
- Original codec
- CPU power
- Selected preset
- Selected CRF

Approximate local expectations:

```txt
Small short video, 20-60 MB: seconds to a few minutes
Large 1 GB video: several minutes or longer
4K or long video: much longer
```

If compression is too slow, use:

```powershell
$env:VIDEO_PRESET="veryfast"
npm run dev
```

If quality matters more than speed, use:

```powershell
$env:VIDEO_CRF="26"
$env:VIDEO_PRESET="fast"
npm run dev
```

## File Cleanup

The backend stores temporary files here:

```txt
backend/uploads/
backend/outputs/
```

Files are automatically removed after:

```txt
10 minutes
```

This is controlled by:

```env
FILE_TTL_MS=600000
```

Active compression files are protected from cleanup while FFmpeg is running.

## Troubleshooting

### Port 4000 already in use

Check who is using the port:

```powershell
Get-NetTCPConnection -LocalPort 4000 -State Listen
```

Stop it:

```powershell
Stop-Process -Id <PID> -Force
```

Then run:

```powershell
cd D:\vc\backend
npm run dev
```

### File too large

Default upload limit is 1.5 GB.

For larger uploads:

```powershell
cd D:\vc\backend
$env:MAX_UPLOAD_MB=2048
npm run dev
```

### Backend is not reachable

Make sure backend is running:

```powershell
cd D:\vc\backend
npm run dev
```

Check health:

```txt
http://localhost:4000/health
```

### Frontend cannot call backend

Make sure frontend API URL is correct:

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Make sure `FRONTEND_ORIGIN` includes your frontend port:

```env
FRONTEND_ORIGIN=http://localhost:3000,http://localhost:3001
```

### FFmpeg or libx265 issue

Check bundled FFmpeg:

```powershell
cd D:\vc\backend
node_modules\ffmpeg-static\ffmpeg.exe -hide_banner -encoders | findstr libx265
```

Expected output should include:

```txt
libx265
```

### Compression stuck at 0 percent

Restart backend after pulling latest code:

```powershell
cd D:\vc\backend
Ctrl + C
npm run dev
```

The app calculates progress from FFmpeg timemark and video duration.

### Compressed video does not preview

Download the file and try playing it in VLC or a system player.

Reason:

H.265 browser preview support is not universal.

## Development Checks

Backend syntax check:

```powershell
cd D:\vc\backend
node --check index.js
```

Frontend production build:

```powershell
cd D:\vc\frontend
npm run build
```

Dependency audit:

```powershell
cd D:\vc\backend
npm audit

cd D:\vc\frontend
npm audit
```

## Main Files

Backend:

- `backend/index.js`: Express app setup, CORS, health route, static output serving, error handling
- `backend/src/config.js`: environment variables and paths
- `backend/src/middleware/upload.js`: Multer upload config and file limit
- `backend/src/routes/compress.js`: compression API routes
- `backend/src/services/ffmpegRuntime.js`: bundled FFmpeg setup and `libx265` check
- `backend/src/services/videoCompressor.js`: FFmpeg H.265 compression command
- `backend/src/services/compressionJobs.js`: background job state and progress tracking
- `backend/src/utils/cleanup.js`: cleanup scheduling and protected active files

Frontend:

- `frontend/app/page.jsx`: main page layout
- `frontend/components/VideoUploader.jsx`: upload UI, progress polling, preview, download
- `frontend/lib/api.js`: backend API base URL helper
- `frontend/app/globals.css`: Tailwind and global dark styles

## Recommended Local Workflow

1. Start backend first.
2. Start frontend second.
3. Open `http://localhost:3000`.
4. Upload a small test video first.
5. Confirm progress reaches 100 percent.
6. Preview before/after.
7. Download compressed output.
8. For large files, use `VIDEO_PRESET=veryfast` if speed is more important.

## Notes

- H.265 gives strong compression but can be slower than H.264.
- `CRF 28` is a balanced default for smaller files.
- `CRF 26` is better when you want more visual quality.
- Final size is not guaranteed before compression completes because CRF mode is quality based.
- The app does not permanently store files; cleanup removes them after the configured TTL.
