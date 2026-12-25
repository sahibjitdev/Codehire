import mongoose from "mongoose";

const DEFAULT_LOCAL_URI = "mongodb://127.0.0.1:27017/codehire_v2";

export async function connectDB(overrideUri, { maxRetries = 3 } = {}) {
  if (mongoose.connection.readyState === 1) {
    return { uri: mongoose.connection.host };
  }

  const uri = overrideUri || process.env.MONGO_URI || DEFAULT_LOCAL_URI;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 20000,
        socketTimeoutMS: 45000,
      });
      console.log(
        `✅ MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`
      );
      return { uri };
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        const backoffMs = attempt * 2000;
        console.warn(
          `⚠️ MongoDB connection attempt ${attempt}/${maxRetries} failed (${err.message}). Retrying in ${backoffMs}ms...`
        );
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
      }
    }
  }

  throw lastErr;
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
