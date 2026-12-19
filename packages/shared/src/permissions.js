/**
 * 6-Tier Role Hierarchy & Granular Permission Matrix (Section 5 of Master Plan)
 */

export const ROLES = {
  SUPER_ADMIN: "super_admin",
  ORG_ADMIN: "org_admin",
  DEPT_HEAD: "dept_head",
  HIRING_MGR: "hiring_mgr",
  EVALUATOR: "evaluator",
  CANDIDATE: "candidate",
};

export const ROLE_LABELS = {
  super_admin: "Super Admin",
  org_admin: "Org Admin",
  dept_head: "Department Head",
  hiring_mgr: "Hiring Manager",
  evaluator: "Evaluator",
  candidate: "Candidate",
};

export const ROLE_BADGE_COLORS = {
  super_admin: "#EF4444",
  org_admin: "#F97316",
  dept_head: "#EAB308",
  hiring_mgr: "#10B981",
  evaluator: "#3B82F6",
  candidate: "#94A3B8",
};

export const PERMISSIONS = {
  PLATFORM_SETTINGS: "platform:settings",
  CREATE_ORG: "org:create",
  MANAGE_ORG: "org:manage",
  MANAGE_DEPARTMENTS: "department:manage",
  INVITE_USERS: "user:invite",
  CREATE_CHALLENGE: "challenge:create",
  USE_CHALLENGE_FORGE: "challenge:forge",
  VIEW_ALL_DEPT_SUBMISSIONS: "submission:view_all_dept",
  EVALUATE_SUBMISSIONS: "submission:evaluate",
  VIEW_ANALYTICS: "analytics:view",
  VIEW_OWN_ANALYTICS: "analytics:view_own",
  ACCESS_BIAS_SHIELD: "bias_shield:access",
  MANAGE_BRANDING: "branding:manage",
  MANAGE_INTEGRATIONS: "integration:manage",
};

const ROLE_PERMISSION_MAP = {
  super_admin: Object.values(PERMISSIONS),
  org_admin: [
    PERMISSIONS.MANAGE_ORG,
    PERMISSIONS.MANAGE_DEPARTMENTS,
    PERMISSIONS.INVITE_USERS,
    PERMISSIONS.CREATE_CHALLENGE,
    PERMISSIONS.USE_CHALLENGE_FORGE,
    PERMISSIONS.VIEW_ALL_DEPT_SUBMISSIONS,
    PERMISSIONS.EVALUATE_SUBMISSIONS,
    PERMISSIONS.VIEW_ANALYTICS,
    PERMISSIONS.ACCESS_BIAS_SHIELD,
    PERMISSIONS.MANAGE_BRANDING,
    PERMISSIONS.MANAGE_INTEGRATIONS,
  ],
  dept_head: [
    PERMISSIONS.INVITE_USERS,
    PERMISSIONS.CREATE_CHALLENGE,
    PERMISSIONS.USE_CHALLENGE_FORGE,
    PERMISSIONS.VIEW_ALL_DEPT_SUBMISSIONS,
    PERMISSIONS.EVALUATE_SUBMISSIONS,
    PERMISSIONS.VIEW_ANALYTICS,
    PERMISSIONS.ACCESS_BIAS_SHIELD,
  ],
  hiring_mgr: [
    PERMISSIONS.CREATE_CHALLENGE,
    PERMISSIONS.USE_CHALLENGE_FORGE,
    PERMISSIONS.EVALUATE_SUBMISSIONS,
    PERMISSIONS.VIEW_ANALYTICS,
  ],
  evaluator: [
    PERMISSIONS.EVALUATE_SUBMISSIONS,
    PERMISSIONS.VIEW_OWN_ANALYTICS,
  ],
  candidate: [],
};

export function hasPermission(role, permission) {
  const perms = ROLE_PERMISSION_MAP[role] || [];
  return perms.includes(permission);
}

