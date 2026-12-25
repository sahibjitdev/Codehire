import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import { isOriginAllowed } from "./config/origins.js";
import { CandidateSession } from "./models/index.js";

let io = null;

// Track live presence per org: orgId -> Map(socketId -> { userId, role, departmentType })
const orgPresence = new Map();
// Track verified live candidate sessions per org: orgId -> Map(socketId -> { sessionToken, candidateAlias, challengeId })
const candidatePresence = new Map();

export function assertProductionJwtSecret() {
  if (process.env.NODE_ENV === "production") {
    const secret = process.env.JWT_SECRET || "";
    if (secret.length < 32) {
      throw new Error(
        "FATAL: JWT_SECRET must be set to at least 32 characters in production."
      );
    }
  }
}

export function getJwtSecret() {
  assertProductionJwtSecret();
  return process.env.JWT_SECRET || "codehire_v2_dev_secret_change_in_prod_32b";
}

function broadcastPresence(orgId) {
  if (!io || !orgId) return;
  const key = orgId.toString();
  const members = Array.from(orgPresence.get(key)?.values() || []);
  const liveCandidates = Array.from(candidatePresence.get(key)?.values() || []);
  io.to(`org:${key}`).emit("presence:update", {
    onlineMembersCount: new Set(members.map((m) => m.userId)).size,
    liveCandidatesCount: new Set(liveCandidates.map((c) => c.sessionToken)).size,
    liveCandidates,
  });
}

export function initSocket(httpServer, allowedOrigins = []) {
  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, allowedOrigins)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by Socket.IO CORS`));
      },
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      socket.isCandidate = true;
      return next();
    }
    try {
      const payload = jwt.verify(token, getJwtSecret());
      socket.user = payload;
      return next();
    } catch {
      return next(new Error("Invalid authentication token"));
    }
  });

  io.on("connection", (socket) => {
    let lastHeartbeatAt = 0;

    if (socket.user?.orgId) {
      const orgKey = socket.user.orgId.toString();
      socket.join(`org:${orgKey}`);
      socket.join(`user:${socket.user.userId}`);

      if (!orgPresence.has(orgKey)) orgPresence.set(orgKey, new Map());
      orgPresence.get(orgKey).set(socket.id, {
        userId: socket.user.userId,
        role: socket.user.role,
        departmentType: socket.user.departmentType,
      });
      broadcastPresence(orgKey);
    }

    // Verify candidate sessionToken against MongoDB before joining session room or broadcasting org presence
    socket.on("subscribe:portal", async ({ shortCode, sessionToken } = {}) => {
      if (typeof shortCode === "string" && /^[a-zA-Z0-9_-]{4,24}$/.test(shortCode)) {
        socket.join(`portal:${shortCode}`);
      }
      if (typeof sessionToken === "string" && sessionToken.length >= 16) {
        try {
          const verified = await CandidateSession.findOne({ sessionToken }).select(
            "orgId challengeId candidateAlias completedAt"
          );
          if (!verified) return;

          socket.join(`session:${sessionToken}`);
          socket.verifiedCandidate = {
            orgKey: verified.orgId.toString(),
            candidateAlias: verified.candidateAlias,
            challengeId: verified.challengeId.toString(),
            sessionToken,
          };

          if (!verified.completedAt) {
            const orgKey = verified.orgId.toString();
            if (!candidatePresence.has(orgKey)) candidatePresence.set(orgKey, new Map());
            candidatePresence.get(orgKey).set(socket.id, {
              sessionToken,
              candidateAlias: verified.candidateAlias,
              challengeId: verified.challengeId.toString(),
              connectedAt: new Date().toISOString(),
            });
            broadcastPresence(orgKey);
          }
        } catch {
          // ignore malformed lookup
        }
      }
    });

    // Rate-limited (max 1 per 3s) & verified candidate heartbeat
    socket.on("candidate:heartbeat", (payload = {}) => {
      const now = Date.now();
      if (!socket.verifiedCandidate || now - lastHeartbeatAt < 3000) return;
      lastHeartbeatAt = now;

      io.to(`org:${socket.verifiedCandidate.orgKey}`).emit("session:heartbeat", {
        candidateAlias: socket.verifiedCandidate.candidateAlias,
        challengeId: socket.verifiedCandidate.challengeId,
        currentSection: Number(payload.currentSection) || 1,
        timeRemainingSeconds: Math.max(0, Number(payload.timeRemainingSeconds) || 0),
        isPaused: Boolean(payload.isPaused),
      });
    });

    socket.on("disconnect", () => {
      if (socket.user?.orgId) {
        const orgKey = socket.user.orgId.toString();
        orgPresence.get(orgKey)?.delete(socket.id);
        broadcastPresence(orgKey);
      }
      if (socket.verifiedCandidate?.orgKey) {
        const orgKey = socket.verifiedCandidate.orgKey;
        candidatePresence.get(orgKey)?.delete(socket.id);
        broadcastPresence(orgKey);
      }
    });
  });

  return io;
}

export function emitToOrg(orgId, event, payload) {
  if (!io || !orgId) return;
  io.to(`org:${orgId.toString()}`).emit(event, payload);
}

export function emitToSession(sessionToken, event, payload) {
  if (!io || !sessionToken) return;
  io.to(`session:${sessionToken}`).emit(event, payload);
}

export function emitToPortalCode(shortCode, event, payload) {
  if (!io || !shortCode) return;
  io.to(`portal:${shortCode}`).emit(event, payload);
}
