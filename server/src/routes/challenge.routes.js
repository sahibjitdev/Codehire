import express from "express";
import rateLimit from "express-rate-limit";
import { customAlphabet } from "nanoid";
import {
  PERMISSIONS,
  DEPARTMENT_IDS,
  getDepartmentConfig,
  STARTER_TEMPLATES,
} from "@codehire/shared";
import {
  Challenge,
  ChallengeLink,
  CandidateSession,
  Submission,
  BiasReport,
} from "../models/index.js";
import { requireAuth, requirePermission, recordAudit } from "../middleware/auth.middleware.js";
import { forgeChallengeWithAI } from "../ai/dualBrain.service.js";
import { scanTextForBias } from "../services/biasShield.service.js";
import { emitToOrg, emitToPortalCode } from "../socket.js";

const router = express.Router();
router.use(requireAuth);

const generateShortCode = customAlphabet("23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz", 8);

const aiForgeLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.VITEST || process.env.NODE_ENV === "test" ? 500 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "AI Challenge Forge hourly limit reached (30/hr). Please try again shortly." },
});

// GET /api/challenges/templates — Built-in department blueprints
router.get("/templates", async (req, res) => {
  const dept = req.query.department;
  const templates =
    dept && dept !== "all"
      ? STARTER_TEMPLATES.filter((t) => t.department === dept)
      : STARTER_TEMPLATES;
  return res.json({ templates });
});

// POST /api/challenges/forge — Challenge Forge AI Challenge Generator
router.post("/forge", aiForgeLimiter, requirePermission(PERMISSIONS.USE_CHALLENGE_FORGE), async (req, res) => {
  const {
    roleDescription,
    departmentType = req.activeDepartment !== "all" ? req.activeDepartment : "engineering",
    difficulty = "senior",
    timeLimitMinutes = 45,
  } = req.body || {};

  if (!roleDescription || String(roleDescription).trim().length < 5) {
    return res.status(400).json({ message: "Provide a role description or hiring prompt" });
  }

  try {
    const forged = await forgeChallengeWithAI({
      roleDescription,
      departmentType,
      difficulty,
      timeLimitMinutes: Number(timeLimitMinutes) || 45,
    });

    const combinedText = [
      forged.title,
      forged.description,
      ...(forged.sections || []).map((s) => `${s.title} ${s.instructions}`),
    ].join(" ");
    const biasCheck = scanTextForBias(combinedText);

    await recordAudit(req, {
      action: "CHALLENGE_FORGE_GENERATE",
      entityType: "ChallengeForge",
      metadata: { departmentType, difficulty },
    });

    return res.json({ forged, biasCheck });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/challenges/scan-bias
router.post("/scan-bias", async (req, res) => {
  const { text = "", challengeId = null, saveReport = false } = req.body || {};
  const result = scanTextForBias(text);

  if (saveReport) {
    await BiasReport.create({
      orgId: req.orgId,
      departmentType: req.activeDepartment || "all",
      challengeId,
      reportType: "language_scan",
      inclusivityScore: result.inclusivityScore,
      flaggedPhrases: result.flaggedPhrases,
      recommendations: result.recommendations,
      summary: result.summary,
    });
    emitToOrg(req.orgId, "bias:changed", { inclusivityScore: result.inclusivityScore });
  }

  return res.json(result);
});

// GET /api/challenges — Supports strict department scoping, search & pagination
router.get("/", async (req, res) => {
  const filter = { orgId: req.orgId };
  const dept = req.activeDepartment;
  if (dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)) {
    filter.departmentType = dept;
  }
  if (req.query.status && req.query.status !== "all") {
    filter.status = req.query.status;
  }
  if (req.query.search) {
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { roleTitle: { $regex: escaped, $options: "i" } },
    ];
  }

  const challenges = await Challenge.find(filter).sort({ createdAt: -1 });
  const challengeIds = challenges.map((c) => c._id);
  const links = await ChallengeLink.find({ challengeId: { $in: challengeIds } }).sort({ createdAt: 1 });

  const linkMap = {};
  for (const l of links) {
    const key = l.challengeId.toString();
    if (!linkMap[key]) linkMap[key] = [];
    linkMap[key].push(l);
  }

  const enriched = challenges.map((c) => {
    const allLinks = linkMap[c._id.toString()] || [];
    const activeLink = allLinks.find((l) => l.isActive) || allLinks[0];
    return {
      ...c.toObject(),
      links: allLinks,
      primaryShortCode: activeLink?.shortCode || null,
    };
  });

  return res.json({ challenges: enriched });
});

// POST /api/challenges
router.post("/", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  try {
    const {
      title,
      roleTitle,
      description,
      departmentType = req.user.departmentType,
      challengeType,
      difficulty = "mid",
      timeLimitMinutes = 45,
      rubric,
      sections = [],
      variants = [],
      settings = {},
      status = "active",
    } = req.body || {};

    if (!title) {
      return res.status(400).json({ message: "Challenge title is required" });
    }

    const deptCfg = getDepartmentConfig(departmentType);
    const finalRubric = Array.isArray(rubric) && rubric.length ? rubric : deptCfg.defaultRubric;
    const finalType = challengeType || deptCfg.challengeTypes[0].id;
    const finalSections =
      Array.isArray(sections) && sections.length
        ? sections.map((s, idx) => ({ ...s, order: idx + 1 }))
        : [
            {
              order: 1,
              type: deptCfg.challengeTypes[0].renderer,
              title: `${title} — Work Sample`,
              instructions: description || "Complete the practical deliverable below.",
              config: {},
              testCases: [],
            },
          ];

    const combinedText = [
      title,
      description,
      ...finalSections.map((s) => `${s.title} ${s.instructions}`),
    ].join(" ");
    const bias = scanTextForBias(combinedText);

    const challenge = await Challenge.create({
      orgId: req.orgId,
      createdBy: req.user._id,
      departmentType,
      title,
      roleTitle: roleTitle || title,
      description,
      challengeType: finalType,
      difficulty,
      timeLimitMinutes: Number(timeLimitMinutes) || 45,
      rubric: finalRubric,
      sections: finalSections,
      variants,
      settings,
      biasScan: {
        inclusivityScore: bias.inclusivityScore,
        flaggedCount: bias.flaggedPhrases.length,
        lastScannedAt: new Date(),
      },
      status,
    });

    const link = await ChallengeLink.create({
      challengeId: challenge._id,
      orgId: req.orgId,
      shortCode: generateShortCode(),
      label: "Primary Candidate Link",
      sourceChannel: "direct_email",
    });

    const payload = {
      ...challenge.toObject(),
      links: [link],
      primaryShortCode: link.shortCode,
    };

    emitToOrg(req.orgId, "challenge:changed", { action: "created", challenge: payload });

    await recordAudit(req, {
      action: "CREATE_CHALLENGE",
      entityType: "Challenge",
      entityId: challenge._id,
      metadata: { title, departmentType, shortCode: link.shortCode },
    });

    return res.status(201).json({ challenge: payload, link });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// GET /api/challenges/:id — Detail + links + active live candidate sessions + submissions
router.get("/:id", async (req, res) => {
  const challenge = await Challenge.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!challenge) return res.status(404).json({ message: "Challenge not found" });

  const [links, submissions, activeSessions] = await Promise.all([
    ChallengeLink.find({ challengeId: challenge._id }).sort({ createdAt: -1 }),
    Submission.find({ challengeId: challenge._id }).sort({ submittedAt: -1 }),
    CandidateSession.find({
      challengeId: challenge._id,
      completedAt: null,
    })
      .select("candidateAlias sourceChannel timeRemainingSeconds isPaused lastSavedAt startedAt telemetry")
      .sort({ startedAt: -1 })
      .limit(25),
  ]);

  return res.json({ challenge, links, submissions, activeSessions });
});

// PUT /api/challenges/:id
router.put("/:id", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const challenge = await Challenge.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!challenge) return res.status(404).json({ message: "Challenge not found" });

  const updatable = [
    "title",
    "roleTitle",
    "description",
    "departmentType",
    "challengeType",
    "difficulty",
    "timeLimitMinutes",
    "rubric",
    "sections",
    "variants",
    "settings",
    "status",
  ];
  for (const key of updatable) {
    if (req.body[key] !== undefined) challenge[key] = req.body[key];
  }

  const combinedText = [
    challenge.title,
    challenge.description,
    ...(challenge.sections || []).map((s) => `${s.title} ${s.instructions}`),
  ].join(" ");
  const bias = scanTextForBias(combinedText);
  challenge.biasScan = {
    inclusivityScore: bias.inclusivityScore,
    flaggedCount: bias.flaggedPhrases.length,
    lastScannedAt: new Date(),
  };

  await challenge.save();

  const links = await ChallengeLink.find({ challengeId: challenge._id });
  emitToOrg(req.orgId, "challenge:changed", { action: "updated", challengeId: challenge._id.toString() });
  for (const l of links) {
    emitToPortalCode(l.shortCode, "portal:challenge_updated", {
      status: challenge.status,
      title: challenge.title,
      timeLimitMinutes: challenge.timeLimitMinutes,
    });
  }

  await recordAudit(req, {
    action: "UPDATE_CHALLENGE",
    entityType: "Challenge",
    entityId: challenge._id,
    metadata: { status: challenge.status },
  });

  return res.json({ challenge });
});

// DELETE /api/challenges/:id
router.delete("/:id", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const challenge = await Challenge.findOneAndDelete({ _id: req.params.id, orgId: req.orgId });
  if (!challenge) return res.status(404).json({ message: "Challenge not found" });

  const links = await ChallengeLink.find({ challengeId: challenge._id });
  for (const l of links) {
    emitToPortalCode(l.shortCode, "portal:challenge_updated", { status: "archived" });
  }
  await ChallengeLink.deleteMany({ challengeId: challenge._id });

  emitToOrg(req.orgId, "challenge:changed", { action: "deleted", challengeId: req.params.id });

  await recordAudit(req, {
    action: "DELETE_CHALLENGE",
    entityType: "Challenge",
    entityId: req.params.id,
    metadata: { title: challenge.title },
  });

  return res.json({ deleted: true });
});

// POST /api/challenges/:id/links
router.post("/:id/links", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const challenge = await Challenge.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!challenge) return res.status(404).json({ message: "Challenge not found" });

  const { label = "Campaign Link", sourceChannel = "linkedin", maxUses = 0 } = req.body || {};
  const link = await ChallengeLink.create({
    challengeId: challenge._id,
    orgId: req.orgId,
    shortCode: generateShortCode(),
    label,
    sourceChannel,
    maxUses: Number(maxUses) || 0,
  });

  if (challenge.status === "draft") {
    challenge.status = "active";
    await challenge.save();
  }

  emitToOrg(req.orgId, "challenge:changed", { action: "link_created", challengeId: challenge._id.toString() });

  return res.status(201).json({ link });
});

// PATCH /api/challenges/:id/links/:linkId — Enable / disable a specific invite link in real time
router.patch("/:id/links/:linkId", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const link = await ChallengeLink.findOneAndUpdate(
    { _id: req.params.linkId, challengeId: req.params.id, orgId: req.orgId },
    { isActive: Boolean(req.body.isActive) },
    { new: true }
  );
  if (!link) return res.status(404).json({ message: "Link not found" });

  emitToOrg(req.orgId, "challenge:changed", { action: "link_toggled", challengeId: req.params.id });
  emitToPortalCode(link.shortCode, "portal:challenge_updated", {
    status: link.isActive ? "active" : "paused",
  });

  return res.json({ link });
});

// POST /api/challenges/:id/duplicate
router.post("/:id/duplicate", requirePermission(PERMISSIONS.CREATE_CHALLENGE), async (req, res) => {
  const source = await Challenge.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!source) return res.status(404).json({ message: "Challenge not found" });

  const copy = await Challenge.create({
    orgId: req.orgId,
    createdBy: req.user._id,
    departmentType: source.departmentType,
    title: `${source.title} (Copy)`,
    roleTitle: source.roleTitle,
    description: source.description,
    challengeType: source.challengeType,
    difficulty: source.difficulty,
    timeLimitMinutes: source.timeLimitMinutes,
    rubric: source.rubric,
    sections: source.sections,
    variants: source.variants,
    settings: source.settings,
    status: "active",
  });

  const link = await ChallengeLink.create({
    challengeId: copy._id,
    orgId: req.orgId,
    shortCode: generateShortCode(),
    label: "Primary Candidate Link",
  });

  emitToOrg(req.orgId, "challenge:changed", { action: "duplicated", challengeId: copy._id.toString() });

  return res.status(201).json({ challenge: copy, link });
});

export default router;
