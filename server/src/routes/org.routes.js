import express from "express";
import bcrypt from "bcryptjs";
import { PERMISSIONS, DEPARTMENT_IDS, DEPARTMENT_LIST, ROLES } from "@codehire/shared";
import {
  Organization,
  Department,
  Branding,
  User,
  AuditLog,
  Challenge,
  Submission,
  CandidateSession,
  SkillDna,
} from "../models/index.js";
import {
  requireAuth,
  requirePermission,
  recordAudit,
  canManageRole,
  isOrgWideAdmin,
} from "../middleware/auth.middleware.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/org — Organization details + branding + 15 department live metrics
router.get("/", async (req, res) => {
  const [organization, branding, departments, challengeCounts, submissionCounts] = await Promise.all([
    Organization.findById(req.orgId),
    Branding.findOne({ orgId: req.orgId }),
    Department.find({ orgId: req.orgId }),
    Challenge.aggregate([
      { $match: { orgId: req.orgId } },
      { $group: { _id: "$departmentType", count: { $sum: 1 } } },
    ]),
    Submission.aggregate([
      { $match: { orgId: req.orgId } },
      { $group: { _id: "$departmentType", count: { $sum: 1 }, avgScore: { $avg: "$finalScore" } } },
    ]),
  ]);

  const chMap = Object.fromEntries(challengeCounts.map((c) => [c._id, c.count]));
  const subMap = Object.fromEntries(
    submissionCounts.map((s) => [s._id, { count: s.count, avgScore: Math.round(s.avgScore || 0) }])
  );

  const enrichedDepartments = DEPARTMENT_LIST.map((cfg) => {
    const doc = departments.find((d) => d.type === cfg.id);
    return {
      ...cfg,
      dbId: doc?._id,
      teamBenchmarkDna: doc?.teamBenchmarkDna,
      challengeCount: chMap[cfg.id] || 0,
      submissionCount: subMap[cfg.id]?.count || 0,
      avgScore: subMap[cfg.id]?.avgScore || 0,
    };
  });

  return res.json({ organization, branding, departments: enrichedDepartments });
});

// PUT /api/org/settings
router.put("/settings", requirePermission(PERMISSIONS.MANAGE_ORG), async (req, res) => {
  const { name, domain, settings } = req.body || {};
  const org = await Organization.findById(req.orgId);
  if (!org) return res.status(404).json({ message: "Organization not found" });

  if (name) org.name = name;
  if (domain !== undefined) org.domain = domain;
  if (settings) {
    const baseSettings = org.settings?.toObject
      ? org.settings.toObject()
      : org.settings || {};
    org.settings = { ...baseSettings, ...settings };
  }
  await org.save();

  emitToOrg(req.orgId, "org:changed", { organization: org });

  await recordAudit(req, {
    action: "UPDATE_ORG_SETTINGS",
    entityType: "Organization",
    entityId: org._id,
    metadata: settings,
  });

  return res.json({ organization: org });
});

// GET & PUT /api/org/branding
router.get("/branding", async (req, res) => {
  let branding = await Branding.findOne({ orgId: req.orgId });
  if (!branding) {
    branding = await Branding.create({ orgId: req.orgId });
  }
  return res.json({ branding });
});

router.put("/branding", requirePermission(PERMISSIONS.MANAGE_BRANDING), async (req, res) => {
  const branding = await Branding.findOneAndUpdate(
    { orgId: req.orgId },
    { ...req.body, orgId: req.orgId },
    { upsert: true, new: true }
  );

  emitToOrg(req.orgId, "branding:changed", { branding });

  await recordAudit(req, {
    action: "UPDATE_BRANDING",
    entityType: "Branding",
    entityId: branding._id,
  });
  return res.json({ branding });
});

// PUT /api/org/departments/:type/benchmark
router.put("/departments/:type/benchmark", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const { type } = req.params;
  if (!DEPARTMENT_IDS.includes(type)) {
    return res.status(400).json({ message: "Invalid department" });
  }
  const dept = await Department.findOneAndUpdate(
    { orgId: req.orgId, type },
    { teamBenchmarkDna: req.body.teamBenchmarkDna },
    { upsert: true, new: true }
  );

  emitToOrg(req.orgId, "org:changed", { departmentType: type });

  return res.json({ department: dept });
});

// GET /api/org/team
router.get("/team", async (req, res) => {
  const members = await User.find({ orgId: req.orgId }).sort({ createdAt: 1 });
  return res.json({ members: members.map((m) => m.toSafeJSON()) });
});

// POST /api/org/team/invite
router.post("/team/invite", requirePermission(PERMISSIONS.INVITE_USERS), async (req, res) => {
  const { name, email, role = ROLES.EVALUATOR, departmentType = "engineering", password } = req.body || {};
  if (!name || !email) {
    return res.status(400).json({ message: "Name and email are required" });
  }
  if (!password || String(password).length < 8) {
    return res.status(400).json({ message: "Initial password (min 8 characters) is required" });
  }
  if (!DEPARTMENT_IDS.includes(departmentType)) {
    return res.status(400).json({ message: "Invalid department" });
  }
  if (!canManageRole(req.user.role, role)) {
    return res.status(403).json({
      message: `Your role (${req.user.role}) cannot assign the "${role}" role`,
    });
  }
  if (!isOrgWideAdmin(req.user.role) && departmentType !== req.user.departmentType) {
    return res.status(403).json({
      message: "Department Heads can only invite members into their own department",
    });
  }
  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) {
    return res.status(409).json({ message: "User with this email already exists" });
  }

  const deptDoc = await Department.findOne({ orgId: req.orgId, type: departmentType });
  const passwordHash = await bcrypt.hash(password, 10);
  const created = await User.create({
    orgId: req.orgId,
    departmentId: deptDoc?._id || null,
    departmentType,
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
  });

  emitToOrg(req.orgId, "team:changed", { action: "added", member: created.toSafeJSON() });

  await recordAudit(req, {
    action: "INVITE_TEAM_MEMBER",
    entityType: "User",
    entityId: created._id,
    metadata: { email, role, departmentType },
  });

  return res.status(201).json({ member: created.toSafeJSON() });
});

// PATCH /api/org/team/:userId
router.patch("/team/:userId", requirePermission(PERMISSIONS.INVITE_USERS), async (req, res) => {
  const { role, departmentType } = req.body || {};
  const member = await User.findOne({ _id: req.params.userId, orgId: req.orgId });
  if (!member) return res.status(404).json({ message: "Team member not found" });

  if (!canManageRole(req.user.role, member.role)) {
    return res.status(403).json({ message: "Cannot modify a user with equal or higher role rank" });
  }
  if (role && !canManageRole(req.user.role, role)) {
    return res.status(403).json({
      message: `Your role (${req.user.role}) cannot promote users to "${role}"`,
    });
  }
  if (!isOrgWideAdmin(req.user.role) && departmentType && departmentType !== req.user.departmentType) {
    return res.status(403).json({ message: "Cannot reassign members outside your department" });
  }

  if (role) member.role = role;
  if (departmentType && DEPARTMENT_IDS.includes(departmentType)) {
    member.departmentType = departmentType;
  }
  await member.save();

  emitToOrg(req.orgId, "team:changed", { action: "updated", member: member.toSafeJSON() });

  await recordAudit(req, {
    action: "UPDATE_MEMBER_ROLE",
    entityType: "User",
    entityId: member._id,
    metadata: { role, departmentType },
  });

  return res.json({ member: member.toSafeJSON() });
});

// DELETE /api/org/team/:userId — Remove team member
router.delete("/team/:userId", requirePermission(PERMISSIONS.INVITE_USERS), async (req, res) => {
  if (String(req.params.userId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot remove your own active account" });
  }
  const target = await User.findOne({ _id: req.params.userId, orgId: req.orgId });
  if (!target) return res.status(404).json({ message: "Team member not found" });
  if (!canManageRole(req.user.role, target.role)) {
    return res.status(403).json({ message: "Cannot remove a user with equal or higher role rank" });
  }
  const deleted = await User.findOneAndDelete({ _id: req.params.userId, orgId: req.orgId });

  emitToOrg(req.orgId, "team:changed", { action: "removed", userId: req.params.userId });

  await recordAudit(req, {
    action: "REMOVE_TEAM_MEMBER",
    entityType: "User",
    entityId: req.params.userId,
    metadata: { email: deleted.email },
  });

  return res.json({ removed: true });
});

// GET /api/org/audit-logs
router.get("/audit-logs", async (req, res) => {
  const logs = await AuditLog.find({ orgId: req.orgId }).sort({ createdAt: -1 }).limit(100);
  return res.json({ logs });
});

// DELETE /api/org/gdpr/:anonymousHash
router.delete("/gdpr/:anonymousHash", requirePermission(PERMISSIONS.MANAGE_ORG), async (req, res) => {
  const { anonymousHash } = req.params;
  const [sessions, submissions, dnas] = await Promise.all([
    CandidateSession.deleteMany({ orgId: req.orgId, anonymousCandidateHash: anonymousHash }),
    Submission.deleteMany({ orgId: req.orgId, anonymousCandidateHash: anonymousHash }),
    SkillDna.deleteMany({ orgId: req.orgId, anonymousCandidateHash: anonymousHash }),
  ]);

  emitToOrg(req.orgId, "submission:changed", { gdprErased: anonymousHash });

  await recordAudit(req, {
    action: "GDPR_CANDIDATE_ERASURE",
    entityType: "CandidateHash",
    entityId: anonymousHash,
    metadata: { deletedSubmissions: submissions.deletedCount },
  });

  return res.json({
    erased: true,
    deletedSessions: sessions.deletedCount,
    deletedSubmissions: submissions.deletedCount,
    deletedSkillDna: dnas.deletedCount,
  });
});

export default router;
