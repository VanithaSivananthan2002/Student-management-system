# FaceTrack – Smart Student Finder & Management System

Production-grade student biometric identification, batch scheduling, attendance tracking, and Sri Lankan Rupee (`LKR` / `Rs.`) tuition payment management platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas (Mongoose)**, and a **FastAPI + ONNX Runtime ArcFace (`512`-D)** biometric engine.

---

## 1. Biometric Face Recognition Architecture

- **Face Detection & 5-Point Landmark Alignment**: OpenCV YuNet (`ai-service/models/face_detection_yunet.onnx`) detects faces, enforces single-face framing, rejects blurry or tilted frames, and applies a 5-point Umeyama similarity transform (`eyes`, `nose`, `mouth corners`) to a canonical `112×112` RGB frame.
- **Pretrained Metric-Learning Embedding Model**: InsightFace ArcFace MobileFaceNet (`ai-service/models/arcface_w600k_mbf.onnx`, trained on WebFace600K) extracts L2-normalized **`512`-D** face embeddings via `onnxruntime`.
- **Multi-Pose Persistent MongoDB Enrollment**:
  - Captures `3–5` clear webcam poses per student while skipping near-duplicate frames.
  - Stores both the `512`-D L2-normalized centroid (`faceEmbedding`) and per-pose `512`-D vectors (`faceEmbeddings`) atomically inside the `students` document in MongoDB (`select: false` so raw biometric vectors are never exposed to frontend APIs).
  - Avoids storing duplicate raw capture arrays in MongoDB (retains only one compact thumbnail preview `facePreviewUrl`).
- **Cross-Day & Multi-Student Identification**:
  - Hybrid cosine similarity (`0.65 × max_pose_cosine + 0.35 × centroid_cosine`) across all enrolled students in MongoDB.
  - Calibrated threshold (`75%` UI threshold ≈ `0.40` ArcFace cosine similarity at `1e-4` FAR), second-best margin check, `"Student Not Found"` response when unmatched, and manual staff confirmation before recording attendance (blocking duplicate same-day attendance).

---

## 2. Required Packages

### Python Packages (`ai-service/requirements.txt`)
- `fastapi>=0.115.0`
- `uvicorn>=0.32.0`
- `onnxruntime>=1.19.0`
- `opencv-python-headless>=4.10.0`
- `numpy>=1.26.0`
- `pillow>=10.4.0`
- `pydantic>=2.9.0`

### Node.js Packages (`package.json`)
- `next` (`15.5.x`), `react` (`19`), `mongoose`, `bcryptjs`, `jose`, `lucide-react`, `tailwindcss`

---

## 3. Environment Variables (`.env.local`)

Create or verify `.env.local` in the project root:

```env
# MongoDB Atlas connection string (database: facetrack)
MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/facetrack?retryWrites=true&w=majority"

# Secret key (32+ chars) for signing HTTP-only JWT staff session cookies
JWT_SECRET="your-strong-random-jwt-secret-key"

# Python FastAPI Biometric Microservice URL
FACE_SERVICE_URL="http://127.0.0.1:8000"

# Default UI recognition confidence threshold (%)
NEXT_PUBLIC_DEFAULT_MATCH_THRESHOLD="0.75"
```

---

## 4. Installation Commands

```powershell
# 1. Install Node.js dependencies
npm install

# 2. Install Python AI service dependencies
python -m pip install -r ai-service/requirements.txt
```

Verify that both ONNX model files exist in `ai-service/models/`:
- `ai-service/models/face_detection_yunet.onnx` (OpenCV YuNet 5-point detector)
- `ai-service/models/arcface_w600k_mbf.onnx` (Pretrained 512-D ArcFace recognizer)

---

## 5. How to Run Both Services (2 Terminals)

### Terminal 1 — Start Python FastAPI AI Service (Port `8000`)
```powershell
npm run ai
```
*(Equivalent to: `python -m uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000 --reload`)*

Verify health at [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) — it should report `"status": "ok"`, `"modelFile": "arcface_w600k_mbf.onnx"`, and `"embeddingDim": 512`.

### Terminal 2 — Start Next.js Web Application (Port `3000`)
```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser:
- **Register Student**: `/students/register` — enter student & fee details, capture `3–5` clear face poses, and save atomically to MongoDB.
- **Identify Student**: `/identify` — capture or upload a face frame, view matched **Name, Student ID, Batch, and Payment Status**, and click **Confirm & Mark Attendance** (duplicate same-day attendance is automatically prevented).
- **Manual Lookup Fallback**: available directly on `/identify` and `/students` for students without biometric consent.

---

## Default Staff Accounts (Auto-Seeded on First Login)

- **Administrator**: `admin@facetrack.lk` / `Admin@123`
- **Front Desk Staff**: `staff@facetrack.lk` / `Staff@123`
