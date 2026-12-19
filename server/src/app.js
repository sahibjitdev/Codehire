import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth.routes.js";
import orgRoutes from "./routes/org.routes.js";
import challengeRoutes from "./routes/challenge.routes.js";
import candidatePortalRoutes from "./routes/candidatePortal.routes.js";
import submissionRoutes from "./routes/submission.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import { getDbStatus } from "./config/db.js";
import { DEPARTMENT_IDS } from "@codehire/shared";

export function createApp(allowedOrigins = []) {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (/^http:\/\/localhost:\d+$/.test(origin)) return callback(null, true);
        if (/\.vercel\.app$/.test(origin) || /\.codehire\.cloud$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "4mb" }));

  const portalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      version: "2.0.0",
      philosophy: "Judge the work, not the resume.",
      departmentsSupported: DEPARTMENT_IDS.length,
      db: getDbStatus(),
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/org", orgRoutes);
  app.use("/api/challenges", challengeRoutes);
  app.use("/api/portal", portalLimiter, candidatePortalRoutes);
  app.use("/api/submissions", submissionRoutes);
  app.use("/api/analytics", analyticsRoutes);

  app.use((_req, res) => {
    res.status(404).json({ message: "API endpoint not found" });
  });

  app.use((err, _req, res, _next) => {
    console.error("Unhandled API error:", err.message);
    res.status(500).json({ message: err.message || "Internal server error" });
  });

  return app;
}
