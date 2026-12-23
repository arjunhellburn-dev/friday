import mongoose from 'mongoose';
import { env } from '../config/env';

let connected = false;

export async function connectDatabase(): Promise<boolean> {
  if (!env.mongoUri) {
    console.log('[DB] MONGO_URI not set — running with Demo Store for data.');
    connected = false;
    return false;
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
    });
    connected = true;
    console.log('[DB] Connected to F.R.I.D.A.Y MongoDB');
    return true;
  } catch (err) {
    console.error('[DB] Failed to connect to MongoDB:', err);
    connected = false;
    return false;
  }
}

export function isDbConnected(): boolean {
  return connected && mongoose.connection.readyState === 1;
}
