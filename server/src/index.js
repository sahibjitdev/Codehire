import http from "node:http";
import dotenv from "dotenv";
import { connectDB } from "./config/db.js";
import { createApp } from "./app.js";
import { initSocket } from "./socket.js";

dotenv.config();

const PORT = Number(process.env.PORT || 5000);
const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:4173",
  process.env.CLIENT_URL,
].filter(Boolean);

async function bootstrap() {
  await connectDB();

  const app = createApp(ALLOWED_ORIGINS);
  const httpServer = http.createServer(app);
  initSocket(httpServer, ALLOWED_ORIGINS);

  httpServer.listen(PORT, () => {
    console.log(`⚡ CodeHire Real-Time API + WebSockets running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("Failed to bootstrap CodeHire server:", err);
  process.exit(1);
});
