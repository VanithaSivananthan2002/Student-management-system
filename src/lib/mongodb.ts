import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

export async function connectDB(): Promise<typeof mongoose> {
  const MONGODB_URI = (
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DATABASE_URL ||
    ""
  ).trim();

  if (!MONGODB_URI) {
    const isVercel = Boolean(process.env.VERCEL);
    throw new Error(
      isVercel
        ? "MONGODB_URI is not defined on Vercel. Because .env.local is ignored by Git for security, open Vercel Dashboard -> Project Settings -> Environment Variables, add MONGODB_URI, JWT_SECRET, and FACE_SERVICE_URL, then click Redeploy."
        : "MONGODB_URI is not defined. Please configure MONGODB_URI inside .env.local and restart `npm run dev` from the project root."
    );
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(MONGODB_URI, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 10000,
      })
      .then((m) => m)
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
