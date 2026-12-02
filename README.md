# FaceTrack – Smart Student Finder & Management System

Modern AI-ready student identification, batch scheduling, attendance tracking, and Sri Lankan Rupee (`LKR` / `Rs.`) tuition payment management platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, and **MongoDB Atlas (Mongoose)**.

## Default Staff Accounts (Auto-Seeded on First Login)

- **Administrator**: `admin@facetrack.lk` / `Admin@123` (Full access: create/edit/delete students & batches, seed/clear demo dataset, reveal NICs)
- **Front Desk Staff**: `staff@facetrack.lk` / `Staff@123` (Standard access: identify students, register students, record payments, confirm attendance)

## Key Backend & Security Features

- **MongoDB Atlas + Mongoose Models**: `User`, `Batch`, `Student`, `Payment`, `Attendance`, `IdentificationLog`, and `AuditLog` with unique & compound indexes.
- **Biometric Privacy**: `faceEmbedding` is marked `select: false` on `Student` so raw biometric vectors are never exposed in standard API responses.
- **Dynamic Financial Ledger**: `totalPaid`, `remainingBalance`, and `paymentStatus` (`Paid`, `Partially Paid`, `Unpaid`, `Overpaid`) are computed dynamically from `Payment` records.
- **Demo vs Real Record Separation**: Sample demo data is tagged with `isDemo: true` and can be seeded or cleared independently without affecting real student records (`isDemo: false`).
- **JWT HTTP-Only Cookie Auth + Edge Middleware**: Protects UI routes and `/api/*` endpoints with role-based permissions and rate limiting.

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
