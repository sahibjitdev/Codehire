import jwt from "jsonwebtoken";
import { hasPermission, ROLES, DEPARTMENT_IDS } from "@codehire/shared";
import { User, AuditLog } from "../models/index.js";
import { getJwtSecret, emitToOrg } from "../socket.js";

const ROLE_RANK = {
  [ROLES.SUPER_ADMIN]: 5,
  [ROLES.ORG_ADMIN]: 4,
  [ROLES.DEPT_HEAD]: 3,
  [ROLES.HIRING_MGR]: 2,
  [ROLES.EVALUATOR]: 1,
  [ROLES.CANDIDATE]: 0,
};

export function isOrgWideAdmin(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.ORG_ADMIN;
}

export function canManageRole(actorRole, targetRole) {
  const actorRank = ROLE_RANK[actorRole] ?? 0;
  const targetRank = ROLE_RANK[targetRole] ?? 99;
  if (actorRole === ROLES.SUPER_ADMIN || actorRole === ROLES.ORG_ADMIN) {
    return targetRole !== ROLES.SUPER_ADMIN || actorRole === ROLES.SUPER_ADMIN;
  }
  // Dept heads can only manage roles strictly below dept_head (hiring_mgr, evaluator)
  return actorRank > targetRank;
}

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

    // Query param takes precedence over header ONLY for org-wide admins;
    // department-scoped roles are strictly locked to their assigned departmentType.
    const requestedDept = req.query.department || req.headers["x-department"];

    if (
      isOrgWideAdmin(user.role) &&
      requestedDept &&
      (DEPARTMENT_IDS.includes(requestedDept) || requestedDept === "all")
    ) {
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
