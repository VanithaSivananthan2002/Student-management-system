# FaceTrack – Smart Student Finder & Management System

Full-stack AI-based student identification, batch scheduling, attendance tracking, and Sri Lankan Rupee (`LKR` / `Rs.`) tuition payment management platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, **MongoDB Atlas (Mongoose)**, and a **Python FastAPI + Keras/OpenCV AI Service**.

## Trained AI Face Recognition Pipeline (`ai-service/`)

- **Trained Keras Model**: `ai-service/models/lfw_cnn_model.keras` (`MobileNetV2` `160×160` RGB trained on `423` LFW face identities in `ai-service/models/class_names.json`).
- **Face Detection**: OpenCV `FaceDetectorYN` (`YuNet` ONNX) crops single foreground faces with context padding and rejects frames containing multiple faces or no faces.
- **Open-Set Student Matching**: Extracts mean-centered L2-normalized **`1280`-D face embeddings** (`global_average_pooling2d`) during Student Registration and matches live camera captures via cosine similarity against MongoDB Atlas enrollments.

## Running Locally (2 Terminals)

### Terminal 1 — Start Python FastAPI AI Service (Port 8000)
```powershell
npm run ai
```
*(Or `python -m uvicorn main:app --app-dir ai-service --host 127.0.0.1 --port 8000`)*

### Terminal 2 — Start Next.js Web Application (Port 3000)
```powershell
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), sign in at `/login` (or create a real account at `/register`), enroll a student's face at `/students/register` (or via **Update Face Registration** on any student's profile), and test live facial recognition at `/identify`!
