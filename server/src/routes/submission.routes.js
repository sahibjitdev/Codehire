import express from "express";
import { PERMISSIONS, DEPARTMENT_IDS } from "@codehire/shared";
import {
  Submission,
  Challenge,
  AiEvaluation,
  AiConsensus,
  HumanEvaluation,
  SkillDna,
  Department,
  Notification,
} from "../models/index.js";
import {
  requireAuth,
  requirePermission,
  recordAudit,
  isOrgWideAdmin,
} from "../middleware/auth.middleware.js";
import { enqueueSubmissionEvaluation } from "../services/evalQueue.service.js";
import { dispatchOrgWebhooks } from "../services/webhook.service.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();
router.use(requireAuth);

/**
 * Prevents CSV Formula Injection (=, +, -, @, tab, CR) when opened in Excel / Google Sheets.
 */
function sanitizeCsvCell(val) {
  let str = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function assertDepartmentAccess(req, submission) {
  if (isOrgWideAdmin(req.user.role)) return true;
  return submission.departmentType === req.user.departmentType;
}

// GET /api/submissions/export.csv — Formula-Injection-Safe CSV Export
router.get("/export.csv", async (req, res) => {
  const filter = { orgId: req.orgId };
  const dept = req.activeDepartment;
  if (dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)) {
    filter.departmentType = dept;
  }

  const submissions = await Submission.find(filter)
    .populate("challengeId", "title difficulty")
    .sort({ submittedAt: -1 })
    .limit(1000);
  const subIds = submissions.map((s) => s._id);
  const [consensuses, dnas] = await Promise.all([
    AiConsensus.find({ submissionId: { $in: subIds } }),
    SkillDna.find({ submissionId: { $in: subIds } }),
  ]);

  const cMap = Object.fromEntries(consensuses.map((c) => [c.submissionId.toString(), c]));
  const dMap = Object.fromEntries(dnas.map((d) => [d.submissionId.toString(), d]));

  const rows = [
    [
      "Candidate_Alias",
      "Department",
      "Challenge",
      "Pipeline_Stage",
      "Final_Score",
      "Gemini_Score",
      "Claude_Score",
      "Recommendation",
      "Requires_Human_Review",
      "Skill_DNA_Archetype",
      "Team_Fit_Pct",
      "Time_Minutes",
      "Submitted_At",
    ].join(","),
  ];

  for (const s of submissions) {
    const c = cMap[s._id.toString()];
    const d = dMap[s._id.toString()];
    rows.push(
      [
        sanitizeCsvCell(s.candidateAlias),
        sanitizeCsvCell(s.departmentType),
        sanitizeCsvCell(s.challengeId?.title || ""),
        sanitizeCsvCell(s.pipelineStage),
        Number(s.finalScore || 0),
        c?.geminiScore ?? "",
        c?.claudeScore ?? "",
        sanitizeCsvCell(s.finalRecommendation),
        Boolean(s.requiresHumanReview),
        sanitizeCsvCell(d?.archetype || ""),
        d?.predictiveTeamFit?.compatibilityScore ?? "",
        Math.max(1, Math.round((s.timeTakenSeconds || 0) / 60)),
        sanitizeCsvCell(s.submittedAt?.toISOString() || ""),
      ].join(",")
    );
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="codehire-submissions-${Date.now()}.csv"`
  );
  return res.send(rows.join("\n"));
});

// POST /api/submissions/compare — Side-by-Side Blind Candidate & Skill DNA Matrix (2-4 candidates)
router.post("/compare", async (req, res) => {
  const { submissionIds = [] } = req.body || {};
  if (!Array.isArray(submissionIds) || submissionIds.length < 2 || submissionIds.length > 4) {
    return res.status(400).json({ message: "Select between 2 and 4 submissions to compare" });
  }

  const filter = { _id: { $in: submissionIds }, orgId: req.orgId };
  if (req.activeDepartment && req.activeDepartment !== "all") {
    filter.departmentType = req.activeDepartment;
  }

  const submissions = await Submission.find(filter).populate(
    "challengeId",
    "title roleTitle difficulty departmentType"
  );

  if (submissions.length < 2) {
    return res.status(404).json({ message: "Not enough accessible submissions found to compare" });
  }

  const ids = submissions.map((s) => s._id);
  const [consensuses, dnas] = await Promise.all([
    AiConsensus.find({ submissionId: { $in: ids } }),
    SkillDna.find({ submissionId: { $in: ids } }),
  ]);

  const cMap = Object.fromEntries(consensuses.map((c) => [c.submissionId.toString(), c]));
  const dMap = Object.fromEntries(dnas.map((d) => [d.submissionId.toString(), d]));

  const compared = submissions.map((s) => ({
    submission: {
      _id: s._id,
      candidateAlias: s.candidateAlias,
      departmentType: s.departmentType,
      pipelineStage: s.pipelineStage,
      finalScore: s.finalScore,
      finalRecommendation: s.finalRecommendation,
      requiresHumanReview: s.requiresHumanReview,
      timeTakenSeconds: s.timeTakenSeconds,
      challenge: s.challengeId,
    },
    consensus: cMap[s._id.toString()] || null,
    skillDna: dMap[s._id.toString()] || null,
  }));

  compared.sort((a, b) => (b.submission.finalScore || 0) - (a.submission.finalScore || 0));

  return res.json({ compared });
});

// GET /api/submissions — Supports strict department isolation, search, minScore, sort & pagination
router.get("/", async (req, res) => {
  const filter = { orgId: req.orgId };
  const dept = req.activeDepartment;
  if (dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)) {
    filter.departmentType = dept;
  }
  if (req.query.challengeId) {
    filter.challengeId = req.query.challengeId;
  }
  if (req.query.requiresHumanReview === "true") {
    filter.requiresHumanReview = true;
  }
  if (req.query.stage && req.query.stage !== "all") {
    filter.pipelineStage = req.query.stage;
  }
  if (req.query.minScore && Number(req.query.minScore) > 0) {
    filter.finalScore = { $gte: Number(req.query.minScore) };
  }
  if (req.query.search) {
    const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.candidateAlias = { $regex: escaped, $options: "i" };
  }

  const page = Math.max(1, parseInt(req.query.page || "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || "25", 10)));
  const skip = (page - 1) * limit;

  const sortField = req.query.sort === "score" ? "finalScore" : "submittedAt";
  const sortOrder = req.query.order === "asc" ? 1 : -1;

  const [submissions, total] = await Promise.all([
    Submission.find(filter)
      .populate("challengeId", "title roleTitle difficulty departmentType challengeType timeLimitMinutes")
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit),
    Submission.countDocuments(filter),
  ]);

  const subIds = submissions.map((s) => s._id);
  const [consensuses, dnas] = await Promise.all([
    AiConsensus.find({ submissionId: { $in: subIds } }),
    SkillDna.find({ submissionId: { $in: subIds } }).select(
      "submissionId archetype predictiveTeamFit enrichmentGeneration"
    ),
  ]);

  const consensusMap = Object.fromEntries(consensuses.map((c) => [c.submissionId.toString(), c]));
  const dnaMap = Object.fromEntries(dnas.map((d) => [d.submissionId.toString(), d]));

  const items = submissions.map((sub) => ({
    ...sub.toObject(),
    consensus: consensusMap[sub._id.toString()] || null,
    skillDnaSummary: dnaMap[sub._id.toString()] || null,
  }));

  return res.json({
    submissions: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

// GET /api/submissions/:id
router.get("/:id", async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });
  if (!assertDepartmentAccess(req, submission)) {
    return res.status(403).json({ message: "Access restricted to your assigned department" });
  }

  const [challenge, aiEvaluations, consensus, skillDna, humanEvaluations, departmentDoc] =
    await Promise.all([
      Challenge.findById(submission.challengeId),
      AiEvaluation.find({ submissionId: submission._id }),
      AiConsensus.findOne({ submissionId: submission._id }),
      SkillDna.findOne({ submissionId: submission._id }),
      HumanEvaluation.find({ submissionId: submission._id })
        .populate("evaluatorId", "name role departmentType")
        .sort({ createdAt: -1 }),
      Department.findOne({ orgId: req.orgId, type: submission.departmentType }),
    ]);

  const safeSubmission = submission.toObject();
  safeSubmission.sections = (safeSubmission.sections || []).map((s) => ({
    sectionId: s.sectionId,
    sectionTitle: s.sectionTitle,
    sectionType: s.sectionType,
    content: s.anonymizedContent || s.rawContent,
    structuredPayload: s.structuredPayload,
    executionResults: s.executionResults,
  }));

  return res.json({
    submission: safeSubmission,
    challenge,
    geminiEvaluation: aiEvaluations.find((e) => e.provider === "gemini") || null,
    claudeEvaluation: aiEvaluations.find((e) => e.provider === "claude") || null,
    consensus,
    skillDna,
    teamBenchmarkDna: departmentDoc?.teamBenchmarkDna || null,
    humanEvaluations,
  });
});

// POST /api/submissions/:id/evaluate
router.post("/:id/evaluate", requirePermission(PERMISSIONS.EVALUATE_SUBMISSIONS), async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });
  if (!assertDepartmentAccess(req, submission)) {
    return res.status(403).json({ message: "Access restricted to your assigned department" });
  }

  const {
    overallScore,
    dimensionScores = [],
    notes = "",
    decision = "shortlist",
    overridesAi = false,
    overrideReason = "",
  } = req.body || {};

  const numericScore = Math.max(0, Math.min(100, Number(overallScore ?? submission.finalScore)));

  const evaluation = await HumanEvaluation.create({
    submissionId: submission._id,
    orgId: req.orgId,
    evaluatorId: req.user._id,
    overallScore: numericScore,
    dimensionScores,
    notes,
    decision,
    overridesAi: Boolean(overridesAi),
    overrideReason,
  });

  if (overridesAi) {
    submission.finalScore = numericScore;
  }
  submission.requiresHumanReview = false;
  submission.status = "evaluated";
  submission.pipelineStage =
    decision === "hire"
      ? "hired"
      : decision === "shortlist"
        ? "shortlisted"
        : decision === "reject"
          ? "rejected"
          : "evaluated";
  await submission.save();

  let notif = null;
  if (overridesAi) {
    notif = await Notification.create({
      orgId: req.orgId,
      departmentType: submission.departmentType,
      eventType: "human_override",
      priority: "medium",
      title: `Human Calibration Override on ${submission.candidateAlias}`,
      message: `${req.user.name} calibrated final score to ${numericScore}/100 (${decision.toUpperCase()}).`,
      linkUrl: `/submissions/${submission._id}`,
    });
  }

  emitToOrg(req.orgId, "submission:changed", {
    submissionId: submission._id.toString(),
    challengeId: submission.challengeId.toString(),
    pipelineStage: submission.pipelineStage,
    finalScore: submission.finalScore,
    notification: notif,
  });

  dispatchOrgWebhooks(req.orgId, "candidate.evaluated", {
    submissionId: submission._id.toString(),
    candidateAlias: submission.candidateAlias,
    decision,
    finalScore: submission.finalScore,
    summary: `${req.user.name} marked ${submission.candidateAlias} as ${decision.toUpperCase()} (${submission.finalScore}/100)`,
  });

  await recordAudit(req, {
    action: overridesAi ? "HUMAN_OVERRIDE_AI_SCORE" : "HUMAN_EVALUATION_SUBMITTED",
    entityType: "Submission",
    entityId: submission._id,
    metadata: { overallScore: numericScore, decision, overridesAi },
  });

  return res.status(201).json({ evaluation, submission });
});

// PATCH /api/submissions/:id/stage
router.patch("/:id/stage", requirePermission(PERMISSIONS.EVALUATE_SUBMISSIONS), async (req, res) => {
  const { pipelineStage } = req.body || {};
  if (!["challenged", "evaluated", "shortlisted", "hired", "rejected"].includes(pipelineStage)) {
    return res.status(400).json({ message: "Invalid pipeline stage" });
  }

  const existing = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!existing) return res.status(404).json({ message: "Submission not found" });
  if (!assertDepartmentAccess(req, existing)) {
    return res.status(403).json({ message: "Access restricted to your assigned department" });
  }

  existing.pipelineStage = pipelineStage;
  await existing.save();

  emitToOrg(req.orgId, "submission:changed", {
    submissionId: existing._id.toString(),
    challengeId: existing.challengeId.toString(),
    pipelineStage,
  });

  dispatchOrgWebhooks(req.orgId, "candidate.stage_changed", {
    submissionId: existing._id.toString(),
    candidateAlias: existing.candidateAlias,
    pipelineStage,
    summary: `${existing.candidateAlias} moved to ${pipelineStage.toUpperCase()}`,
  });

  await recordAudit(req, {
    action: "SUBMISSION_STAGE_CHANGED",
    entityType: "Submission",
    entityId: existing._id,
    metadata: { pipelineStage },
  });

  return res.json({ submission: existing });
});

// POST /api/submissions/:id/reevaluate
router.post("/:id/reevaluate", requirePermission(PERMISSIONS.EVALUATE_SUBMISSIONS), async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });
  if (!assertDepartmentAccess(req, submission)) {
    return res.status(403).json({ message: "Access restricted to your assigned department" });
  }

  await enqueueSubmissionEvaluation(submission._id, { waitForCompletion: true });
  return res.json({ reevaluated: true });
});

// DELETE /api/submissions/:id
router.delete("/:id", requirePermission(PERMISSIONS.MANAGE_ORG), async (req, res) => {
  const deleted = await Submission.findOneAndDelete({ _id: req.params.id, orgId: req.orgId });
  if (!deleted) return res.status(404).json({ message: "Submission not found" });

  await Promise.all([
    AiEvaluation.deleteMany({ submissionId: deleted._id }),
    AiConsensus.deleteMany({ submissionId: deleted._id }),
    HumanEvaluation.deleteMany({ submissionId: deleted._id }),
    SkillDna.deleteMany({ submissionId: deleted._id }),
  ]);

  emitToOrg(req.orgId, "submission:changed", {
    deleted: true,
    submissionId: req.params.id,
    challengeId: deleted.challengeId.toString(),
  });

  await recordAudit(req, {
    action: "DELETE_SUBMISSION",
    entityType: "Submission",
    entityId: req.params.id,
    metadata: { candidateAlias: deleted.candidateAlias },
  });

  return res.json({ deleted: true });
});

export default router;
