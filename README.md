# FaceTrack – Smart Student Finder & Management System

Modern AI-ready student identification, batch scheduling, attendance tracking, and Sri Lankan Rupee (`LKR` / `Rs.`) tuition payment management platform built with **Next.js 15**, **TypeScript**, **Tailwind CSS**, and **MongoDB Atlas (Mongoose)**.
website link:https://studentfacetracksystem.vercel.app/

## Default Staff Accounts (Auto-Seeded on First Login)

- **Administrator**: `admin@facetrack.lk` / `Admin@123` (Full access: create/edit/delete students & batches, seed/clear demo dataset, reveal NICs)
- **Front Desk Staff**: `staff@facetrack.lk` / `Staff@123` (Standard access: identify students, register students, record payments, confirm attendance)

## Key Backend & Security Features

- **MongoDB Atlas + Mongoose Models**: `User`, `Batch`, `Student`, `Payment`, `Attendance`, `IdentificationLog`, and `AuditLog` with unique & compound indexes.
- **Biometric Privacy**: `faceEmbedding` is marked `select: false` on `Student` so raw biometric vectors are never exposed in standard API responses.
- **Dynamic Financial Ledger**: `totalPaid`, `remainingBalance`, and `paymentStatus` (`Paid`, `Partially Paid`, `Unpaid`, `Overpaid`) are computed dynamically from `Payment` records.
- **Demo vs Real Record Separation**: Sample demo data is tagged with `isDemo: true` and can be seeded or cleared independently without affecting real student records (`isDemo: false`).
- **JWT HTTP-Only Cookie Auth + Edge Middleware**: Protects UI routes and `/api/*` endpoints with role-based permissions and rate limiting.

## REST API Endpoints

- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/dashboard/statistics`
- `GET /api/students`, `POST /api/students`
- `GET /api/students/:id`, `PUT /api/students/:id`, `DELETE /api/students/:id`
- `GET /api/students/:id/payments`
- `POST /api/students/register-face`
- `POST /api/face/identify`
- `GET /api/batches`, `POST /api/batches`, `PUT /api/batches/:id`, `DELETE /api/batches/:id`
- `GET /api/payments`, `POST /api/payments`, `PUT /api/payments/:id`
- `GET /api/attendance`, `POST /api/attendance`
- `GET /api/identifications`, `POST /api/identifications`
- `POST /api/seed` (`{ "action": "seed" | "clear" }`)

## Running Locally

1. Ensure `.env.local` has `MONGODB_URI` and `JWT_SECRET` configured.
2. Run the development server:
   ```powershell
   npm run dev
   ```
3. Open [http://localhost:3000](http://localhost:3000) and sign in with `admin@facetrack.lk` / `Admin@123`.
