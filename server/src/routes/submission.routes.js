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
import { requireAuth, requirePermission, recordAudit } from "../middleware/auth.middleware.js";
import { enqueueSubmissionEvaluation } from "../services/evalQueue.service.js";
import { dispatchOrgWebhooks } from "../services/webhook.service.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();
router.use(requireAuth);

// GET /api/submissions/export.csv — Real CSV report download
router.get("/export.csv", async (req, res) => {
  const filter = { orgId: req.orgId };
  const dept = req.query.department || req.activeDepartment;
  if (dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)) {
    filter.departmentType = dept;
  }

  const submissions = await Submission.find(filter)
    .populate("challengeId", "title difficulty")
    .sort({ submittedAt: -1 });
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
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    rows.push(
      [
        escape(s.candidateAlias),
        escape(s.departmentType),
        escape(s.challengeId?.title || ""),
        escape(s.pipelineStage),
        s.finalScore || 0,
        c?.geminiScore ?? "",
        c?.claudeScore ?? "",
        escape(s.finalRecommendation),
        s.requiresHumanReview,
        escape(d?.archetype || ""),
        d?.predictiveTeamFit?.compatibilityScore ?? "",
        Math.max(1, Math.round((s.timeTakenSeconds || 0) / 60)),
        escape(s.submittedAt?.toISOString() || ""),
      ].join(",")
    );
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="codehire-submissions-${Date.now()}.csv"`);
  return res.send(rows.join("\n"));
});

// GET /api/submissions
router.get("/", async (req, res) => {
  const filter = { orgId: req.orgId };
  const dept = req.query.department || req.activeDepartment;
  if (dept && dept !== "all" && DEPARTMENT_IDS.includes(dept)) {
    filter.departmentType = dept;
  }
  if (req.query.challengeId) {
    filter.challengeId = req.query.challengeId;
  }
  if (req.query.requiresHumanReview === "true") {
    filter.requiresHumanReview = true;
  }
  if (req.query.stage) {
    filter.pipelineStage = req.query.stage;
  }

  const submissions = await Submission.find(filter)
    .populate("challengeId", "title roleTitle difficulty departmentType challengeType timeLimitMinutes")
    .sort({ submittedAt: -1 })
    .limit(100);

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

  return res.json({ submissions: items });
});

// GET /api/submissions/:id
router.get("/:id", async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });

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

// POST /api/submissions/:id/evaluate — Human Review & AI Override (broadcasts real-time!)
router.post("/:id/evaluate", requirePermission(PERMISSIONS.EVALUATE_SUBMISSIONS), async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });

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

  const submission = await Submission.findOneAndUpdate(
    { _id: req.params.id, orgId: req.orgId },
    { pipelineStage },
    { new: true }
  );
  if (!submission) return res.status(404).json({ message: "Submission not found" });

  emitToOrg(req.orgId, "submission:changed", {
    submissionId: submission._id.toString(),
    challengeId: submission.challengeId.toString(),
    pipelineStage,
  });

  dispatchOrgWebhooks(req.orgId, "candidate.stage_changed", {
    submissionId: submission._id.toString(),
    candidateAlias: submission.candidateAlias,
    pipelineStage,
    summary: `${submission.candidateAlias} moved to ${pipelineStage.toUpperCase()}`,
  });

  await recordAudit(req, {
    action: "SUBMISSION_STAGE_CHANGED",
    entityType: "Submission",
    entityId: submission._id,
    metadata: { pipelineStage },
  });

  return res.json({ submission });
});

// POST /api/submissions/:id/reevaluate
router.post("/:id/reevaluate", requirePermission(PERMISSIONS.EVALUATE_SUBMISSIONS), async (req, res) => {
  const submission = await Submission.findOne({ _id: req.params.id, orgId: req.orgId });
  if (!submission) return res.status(404).json({ message: "Submission not found" });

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
