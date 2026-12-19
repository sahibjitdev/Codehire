import jwt from "jsonwebtoken";
import { hasPermission, ROLES, DEPARTMENT_IDS } from "@codehire/shared";
import { User, AuditLog } from "../models/index.js";
import { getJwtSecret, emitToOrg } from "../socket.js";

export function signAuthToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      orgId: user.orgId.toString(),
      role: user.role,
      departmentType: user.departmentType,
    },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    const token = header.slice(7);
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ message: "Account no longer exists" });
    }

    req.user = user;
    req.orgId = user.orgId;

    const requestedDept = req.headers["x-department"] || req.query.department;
    const canSwitchAnyDept =
      user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ORG_ADMIN;

    if (canSwitchAnyDept && requestedDept && (DEPARTMENT_IDS.includes(requestedDept) || requestedDept === "all")) {
      req.activeDepartment = requestedDept;
    } else {
      req.activeDepartment = user.departmentType;
    }

    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired session token" });
  }
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (!hasPermission(req.user.role, permission)) {
      return res.status(403).json({
        message: `Role "${req.user.role}" does not have "${permission}" permission`,
      });
    }
    return next();
  };
}

export async function recordAudit(req, { action, entityType, entityId = "", metadata = {} }) {
  try {
    if (!req.orgId) return;
    const log = await AuditLog.create({
      orgId: req.orgId,
      actorId: req.user?._id || null,
      actorName: req.user?.name || "System",
      actorRole: req.user?.role || "system",
      action,
      entityType,
      entityId: String(entityId),
      metadata,
      ipAddress: req.ip || "",
    });
    emitToOrg(req.orgId, "audit:new", { log });
  } catch (err) {
    console.warn("Audit log error:", err.message);
  }
}
