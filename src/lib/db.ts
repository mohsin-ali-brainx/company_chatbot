import mongoose from 'mongoose';

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not defined');
  }
  return uri;
}

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };
global.mongooseCache = cached;

const CONNECT_OPTIONS = {
  bufferCommands: false,
  serverSelectionTimeoutMS: 5000,
};

export function isDatabaseConnectionError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    error.name === 'MongooseServerSelectionError' ||
    error.name === 'MongoServerSelectionError' ||
    error.message.includes('ECONNREFUSED') ||
    error.message.includes('MongoServerSelectionError')
  );
}

export function getDatabaseErrorMessage(): string {
  return 'Database is unavailable. Start MongoDB on localhost:27017 or update MONGODB_URI in .env.local.';
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(getMongoUri(), CONNECT_OPTIONS)
      .then((connection) => {
        cached.conn = connection;
        return connection;
      })
      .catch(async (error) => {
        cached.promise = null;
        cached.conn = null;
        await mongoose.disconnect().catch(() => undefined);
        throw error;
      });
  }

  return cached.promise;
}
