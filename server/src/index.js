import http from "node:http";
import dotenv from "dotenv";
import { connectDB, disconnectDB } from "./config/db.js";
import { buildAllowedOrigins } from "./config/origins.js";
import { createApp } from "./app.js";
import { initSocket, assertProductionJwtSecret } from "./socket.js";
import {
  recoverOrphanedEvaluations,
  startEvaluationRecoveryLoop,
} from "./services/evalQueue.service.js";

dotenv.config();

const PORT = Number(process.env.PORT || 5000);

async function bootstrap() {
  assertProductionJwtSecret();
  await connectDB();

  const allowedOrigins = buildAllowedOrigins();
  const app = createApp(allowedOrigins);
  const httpServer = http.createServer(app);
  const io = initSocket(httpServer, allowedOrigins);

  const recovered = await recoverOrphanedEvaluations();
  if (recovered > 0) {
    console.log(`🔄 Recovered ${recovered} in-flight evaluation job(s) from database`);
  }
  startEvaluationRecoveryLoop();

  httpServer.listen(PORT, () => {
    console.log(`⚡ CodeHire Real-Time API + WebSockets running on http://localhost:${PORT}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n🛑 Received ${signal} — shutting down gracefully...`);
    io.close();
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("Failed to bootstrap CodeHire server:", err);
  process.exit(1);
});
