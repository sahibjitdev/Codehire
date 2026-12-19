import { Server } from "socket.io";
import jwt from "jsonwebtoken";

let io = null;

// Track live presence per org: orgId -> Map(socketId -> { userId, role, departmentType })
const orgPresence = new Map();
// Track live candidate sessions per org: orgId -> Map(socketId -> { sessionToken, candidateAlias, challengeId })
const candidatePresence = new Map();

export function getJwtSecret() {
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
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        if (/^http:\/\/localhost:\d+$/.test(origin)) return callback(null, true);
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

    // Candidate subscribes to their portal link & active session for real-time status & evaluation streaming
    socket.on("subscribe:portal", ({ shortCode, sessionToken, orgId, candidateAlias, challengeId } = {}) => {
      if (typeof shortCode === "string" && shortCode.length >= 4) {
        socket.join(`portal:${shortCode}`);
      }
      if (typeof sessionToken === "string" && sessionToken.length >= 12) {
        socket.join(`session:${sessionToken}`);
      }
      if (orgId && sessionToken) {
        const orgKey = orgId.toString();
        socket.candidateOrgKey = orgKey;
        if (!candidatePresence.has(orgKey)) candidatePresence.set(orgKey, new Map());
        candidatePresence.get(orgKey).set(socket.id, {
          sessionToken,
          candidateAlias: candidateAlias || "Active Candidate",
          challengeId: challengeId || "",
          connectedAt: new Date().toISOString(),
        });
        broadcastPresence(orgKey);
      }
    });

    // Live candidate heartbeat (current section & timer)
    socket.on("candidate:heartbeat", (payload = {}) => {
      if (socket.candidateOrgKey) {
        io.to(`org:${socket.candidateOrgKey}`).emit("session:heartbeat", payload);
      }
    });

    socket.on("disconnect", () => {
      if (socket.user?.orgId) {
        const orgKey = socket.user.orgId.toString();
        orgPresence.get(orgKey)?.delete(socket.id);
        broadcastPresence(orgKey);
      }
      if (socket.candidateOrgKey) {
        const orgKey = socket.candidateOrgKey;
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
