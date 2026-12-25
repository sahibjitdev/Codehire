import express from "express";
import { PERMISSIONS, DEPARTMENT_IDS, getDepartmentConfig } from "@codehire/shared";
import {
  Challenge,
  CandidateSession,
  Submission,
  AiConsensus,
  HumanEvaluation,
  SkillDna,
  Notification,
  Integration,
} from "../models/index.js";
import { requireAuth, requirePermission, recordAudit } from "../middleware/auth.middleware.js";
import { computePipelineFairnessAudit } from "../services/biasShield.service.js";
import { dispatchWebhookUrl, validateSafeWebhookTarget } from "../services/webhook.service.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/analytics/overview
router.get("/overview", async (req, res) => {
  const dept = req.activeDepartment;
  const deptFilter =
    dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)
      ? { orgId: req.orgId, departmentType: dept }
      : { orgId: req.orgId };

  const challenges = await Challenge.find(deptFilter);
  const challengeIds = challenges.map((c) => c._id);
  const sessionFilter = deptFilter.departmentType
    ? { orgId: req.orgId, challengeId: { $in: challengeIds } }
    : { orgId: req.orgId };

  const [submissions, consensuses, humanOverrides, skillDnas, sessionsCount, liveSessions] =
    await Promise.all([
      Submission.find(deptFilter).sort({ submittedAt: -1 }),
      AiConsensus.find(deptFilter),
      HumanEvaluation.find({ orgId: req.orgId, overridesAi: true }),
      SkillDna.find(deptFilter),
      CandidateSession.countDocuments(sessionFilter),
      CandidateSession.find({ ...sessionFilter, completedAt: null })
        .populate("challengeId", "title departmentType timeLimitMinutes")
        .sort({ startedAt: -1 })
        .limit(15),
    ]);

  const activeChallenges = challenges.filter((c) => c.status === "active").length;
  const pendingReviews = submissions.filter((s) => s.requiresHumanReview).length;
  const evaluated = submissions.filter((s) => s.finalScore > 0);
  const avgConsensusScore = evaluated.length
    ? Math.round(evaluated.reduce((sum, s) => sum + s.finalScore, 0) / evaluated.length)
    : 0;

  const agreementCount = consensuses.filter((c) => !c.hasDisagreement).length;
  const dualAiAgreementRate = consensuses.length
    ? Math.round((agreementCount / consensuses.length) * 100)
    : 100;

  const completionRate =
    sessionsCount > 0 ? Math.min(100, Math.round((submissions.length / sessionsCount) * 100)) : 0;

  const funnel = [
    { stage: "Started Link", count: Math.max(sessionsCount, submissions.length) },
    { stage: "Submitted Work", count: submissions.length },
    { stage: "AI Evaluated", count: evaluated.length },
    {
      stage: "Shortlisted",
      count: submissions.filter(
        (s) => s.pipelineStage === "shortlisted" || s.pipelineStage === "hired"
      ).length,
    },
    {
      stage: "Hired",
      count: submissions.filter((s) => s.pipelineStage === "hired").length,
    },
  ];

  const aiComparisonSeries = consensuses.slice(0, 25).map((c, idx) => ({
    label: `#${idx + 1}`,
    gemini: c.geminiScore,
    claude: c.claudeScore,
    consensus: c.consensusScore,
    delta: c.disagreementDelta,
  }));

  const dnaAxes = [
    "problemDecomposition",
    "communicationClarity",
    "edgeCaseAwareness",
    "timePressurePerformance",
    "learningVelocity",
    "creativityScore",
    "technicalDepth",
  ];
  const talentPoolDna = dnaAxes.map((axis) => ({
    axis: axis.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
    key: axis,
    avgScore: skillDnas.length
      ? Math.round(skillDnas.reduce((s, d) => s + (d[axis] || 0), 0) / skillDnas.length)
      : 0,
  }));

  const sourceMap = {};
  for (const sub of evaluated) {
    const src = sub.sourceChannel || "direct_email";
    if (!sourceMap[src]) sourceMap[src] = { source: src, submissions: 0, totalScore: 0 };
    sourceMap[src].submissions += 1;
    sourceMap[src].totalScore += sub.finalScore;
  }
  const sourceEffectiveness = Object.values(sourceMap).map((s) => ({
    source: s.source.replace("_", " "),
    submissions: s.submissions,
    avgScore: Math.round(s.totalScore / s.submissions),
  }));

  const deptLabel = dept && dept !== "all" ? getDepartmentConfig(dept).name : "All 15 Departments";
  const talentPoolInsights =
    submissions.length === 0
      ? [
          `No candidate submissions recorded in ${deptLabel} yet — create a challenge and share its /c/:code link to begin collecting live Skill DNA.`,
        ]
      : [
          `Average Dual-AI Consensus score for ${deptLabel} is ${avgConsensusScore}/100 across ${submissions.length} blind submission(s).`,
          `Zero-Registration completion rate is ${completionRate}% (${submissions.length} completed of ${sessionsCount} sessions started).`,
          `Gemini and Claude reached independent consensus on ${dualAiAgreementRate}% of evaluated submissions (${humanOverrides.length} human override(s)).`,
        ];

  return res.json({
    kpis: {
      activeChallenges,
      totalChallenges: challenges.length,
      totalSubmissions: submissions.length,
      pendingReviews,
      avgConsensusScore,
      dualAiAgreementRate,
      completionRate,
      humanOverrideCount: humanOverrides.length,
      liveActiveSessionsCount: liveSessions.length,
    },
    funnel,
    aiComparisonSeries,
    talentPoolDna,
    sourceEffectiveness,
    talentPoolInsights,
    liveSessions,
    recentSubmissions: submissions.slice(0, 8),
  });
});

// GET /api/analytics/bias-shield
router.get("/bias-shield", async (req, res) => {
  const dept = req.activeDepartment;
  const filter =
    dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)
      ? { orgId: req.orgId, departmentType: dept }
      : { orgId: req.orgId };

  const [challenges, submissions, consensuses] = await Promise.all([
    Challenge.find(filter),
    Submission.find(filter),
    AiConsensus.find(filter),
  ]);

  const audit = computePipelineFairnessAudit({ challenges, submissions, consensuses });
  return res.json({ audit });
});

// GET & PATCH /api/analytics/notifications
router.get("/notifications", async (req, res) => {
  const notifications = await Notification.find({ orgId: req.orgId })
    .sort({ createdAt: -1 })
    .limit(35);
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return res.json({ notifications, unreadCount });
});

router.patch("/notifications/read-all", async (req, res) => {
  await Notification.updateMany({ orgId: req.orgId, isRead: false }, { isRead: true });
  return res.json({ ok: true });
});

// GET, PUT & POST /test for Real Outbound Webhook Integrations
const DEFAULT_INTEGRATIONS = [
  { provider: "greenhouse", category: "ATS", label: "Greenhouse ATS" },
  { provider: "lever", category: "ATS", label: "Lever ATS" },
  { provider: "workday", category: "HCM", label: "Workday HCM" },
  { provider: "slack", category: "Communication", label: "Slack Incoming Webhook" },
  { provider: "microsoft_teams", category: "Communication", label: "Microsoft Teams Webhook" },
  { provider: "google_calendar", category: "Scheduling", label: "Google Calendar" },
  { provider: "outlook", category: "Scheduling", label: "Microsoft Outlook" },
  { provider: "zapier", category: "Automation", label: "Zapier Catch Hook" },
  { provider: "jira", category: "Project Mgmt", label: "Atlassian Jira" },
  { provider: "github", category: "Code", label: "GitHub Repositories" },
];

router.get("/integrations", async (req, res) => {
  const saved = await Integration.find({ orgId: req.orgId });
  const map = Object.fromEntries(saved.map((i) => [i.provider, i]));

  const integrations = DEFAULT_INTEGRATIONS.map((item) => ({
    ...item,
    isConnected: Boolean(map[item.provider]?.isConnected),
    webhookUrl: map[item.provider]?.webhookUrl || "",
    lastSyncedAt: map[item.provider]?.lastSyncedAt || null,
  }));

  return res.json({ integrations });
});

router.put("/integrations/:provider", requirePermission(PERMISSIONS.MANAGE_INTEGRATIONS), async (req, res) => {
  const { provider } = req.params;
  const { isConnected, webhookUrl = "", config = {} } = req.body || {};

  let safeUrl = "";
  if (webhookUrl && String(webhookUrl).trim()) {
    try {
      safeUrl = await validateSafeWebhookTarget(String(webhookUrl).trim());
    } catch (err) {
      return res.status(400).json({ message: err.message });
    }
  }

  const doc = await Integration.findOneAndUpdate(
    { orgId: req.orgId, provider },
    {
      orgId: req.orgId,
      provider,
      isConnected: Boolean(isConnected),
      webhookUrl: safeUrl,
      config,
      lastSyncedAt: isConnected ? new Date() : null,
    },
    { upsert: true, new: true }
  );

  emitToOrg(req.orgId, "integration:changed", { provider, isConnected: doc.isConnected });

  await recordAudit(req, {
    action: isConnected ? "CONNECT_INTEGRATION" : "DISCONNECT_INTEGRATION",
    entityType: "Integration",
    entityId: provider,
    metadata: { hasWebhookUrl: Boolean(webhookUrl) },
  });

  return res.json({ integration: doc });
});

// POST /api/analytics/integrations/:provider/test — Fires a real HTTP webhook request
router.post("/integrations/:provider/test", requirePermission(PERMISSIONS.MANAGE_INTEGRATIONS), async (req, res) => {
  const { provider } = req.params;
  const doc = await Integration.findOne({ orgId: req.orgId, provider });
  const targetUrl = req.body?.webhookUrl || doc?.webhookUrl;

  if (!targetUrl) {
    return res.status(400).json({ message: "Configure a valid Webhook URL first to send a live test payload." });
  }

  try {
    await validateSafeWebhookTarget(targetUrl);
  } catch (err) {
    return res.status(400).json({ message: err.message });
  }

  const delivery = await dispatchWebhookUrl(targetUrl, "integration.ping", {
    provider,
    summary: `Live webhook connectivity check from CodeHire (${provider})`,
  });

  if (delivery.ok && doc) {
    doc.lastSyncedAt = new Date();
    await doc.save();
  }

  return res.json(delivery);
});

export default router;
