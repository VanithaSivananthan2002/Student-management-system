# FaceTrack – Smart Student Finder & Management System

Production-grade student biometric identification, batch scheduling, attendance tracking, and Sri Lankan Rupee (`LKR` / `Rs.`) tuition payment management platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas (Mongoose)**, and a **FastAPI + ONNX Runtime ArcFace (`512`-D)** biometric engine.

---

## 1. Architecture Overview

- **Next.js App (Vercel)**: Hosts the UI, authentication, MongoDB Atlas models (`students`, `batches`, `payments`, `attendance`, `identificationlogs`), and server-side API proxy routes (`/api/face/status`, `/api/face/validate`, `/api/face/identify`, `/api/students`, `/api/students/register-face`).
- **Python FastAPI ML Service (Render / Railway / Docker)**: Stateless biometric microservice (`ai-service/main.py`) that loads OpenCV YuNet (`face_detection_yunet.onnx`) and Pretrained InsightFace ArcFace (`arcface_w600k_mbf.onnx`, `512`-D). Because Next.js handles all MongoDB Atlas queries server-side, the Python service **does not need `MONGODB_URI`**.
- **Live Health Monitoring**: `/api/face/status` queries FastAPI `GET /health`, verifies `modelLoaded === true` and `detectorLoaded === true`, displays **Checking...**, **AI Service Online**, or **AI Service Offline**, and auto-refreshes every **30 seconds**.

---

## 2. Production Cloud Deployment Guide (Vercel + Render or Railway)

Because **Vercel** only runs Node.js/Next.js serverless functions, the Python FastAPI ML service (`ai-service/`) must be hosted separately on **Render** or **Railway**, and its HTTPS URL set as `FACE_SERVICE_URL` in Vercel.

### Step A — Deploy the Python FastAPI AI Service

#### Option 1: Deploy on Render (Recommended — `render.yaml` included)
1. Push your latest commits (including `render.yaml` and `ai-service/`) to GitHub.
2. Go to [https://dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** (or **Web Service**).
3. Connect your GitHub repository (`Student-management-system`).
4. If creating a **Web Service** manually instead of Blueprint, use:
   - **Root Directory**: `ai-service`
   - **Runtime**: `Python 3` (or `Docker`)
   - **Build Command**: `pip install --upgrade pip && pip install -r requirements.txt`
   - **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path**: `/health`
   - **Environment Variables**:
     - `PYTHON_VERSION` = `3.11.9`
     - `CORS_ALLOWED_ORIGINS` = `https://your-vercel-domain.vercel.app` *(or `*`)*
5. Once deployed, open `https://<your-render-service>.onrender.com/health` and confirm it returns:
   ```json
   {
     "status": "ok",
     "online": true,
     "modelLoaded": true,
     "detectorLoaded": true,
     "embeddingDim": 512
   }
   ```

#### Option 2: Deploy on Railway (`ai-service/Dockerfile` & `railway.json` included)
1. Go to [https://railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
2. Select your repository → open **Service Settings** → set **Root Directory** to `ai-service`.
3. Railway automatically detects `ai-service/Dockerfile` and `ai-service/railway.json` (`/health` healthcheck).
4. Under **Settings → Networking**, click **Generate Domain** to get your public HTTPS URL (e.g. `https://facetrack-ai-production.up.railway.app`).

---

### Step B — Configure Vercel Environment Variables (Next.js App)

In your **Vercel Project Dashboard** → **Settings** → **Environment Variables**, add the following variables for **Production**, **Preview**, and **Development**:

| Variable Name | Value | Required |
| :--- | :--- | :--- |
| `MONGODB_URI` | `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/facetrack?retryWrites=true&w=majority` | Yes |
| `JWT_SECRET` | Strong 32+ character random secret string | Yes |
| `FACE_SERVICE_URL` | Your deployed Render/Railway HTTPS URL (no trailing slash), e.g. `https://facetrack-ai-service.onrender.com` | **Yes (Fixes AI Service Offline)** |
| `NEXT_PUBLIC_DEFAULT_MATCH_THRESHOLD` | `0.75` | Optional |

After saving `FACE_SERVICE_URL` in Vercel, go to **Deployments** → click **Redeploy** on the latest deployment so the new environment variable takes effect.

---

## 3. Running Locally (2 Terminals)

### Installation
```powershell
npm install
python -m pip install -r ai-service/requirements.txt
```

### Terminal 1 — Start Python FastAPI AI Service (Port `8000`)
```powershell
npm run ai
```
*(Equivalent to: `python -m uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000 --reload`)*

### Terminal 2 — Start Next.js Web Application (Port `3000`)
```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
