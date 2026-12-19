import mongoose from "mongoose";

const DEFAULT_LOCAL_URI = "mongodb://127.0.0.1:27017/codehire_v2";

export async function connectDB(overrideUri) {
  if (mongoose.connection.readyState === 1) {
    return { uri: mongoose.connection.host };
  }

  const uri = overrideUri || process.env.MONGO_URI || DEFAULT_LOCAL_URI;
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });
  console.log(`✅ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
  return { uri };
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDbStatus() {
  return {
    connected: mongoose.connection.readyState === 1,
    name: mongoose.connection.name,
  };
}
