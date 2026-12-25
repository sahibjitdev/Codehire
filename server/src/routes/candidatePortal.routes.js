/**
 * Real-Time Zero-Registration Candidate Portal Public Router (/api/portal/*)
 * Streams live candidate session starts, autosaves, code runs, simulations, and submissions
 * directly to the organization's real-time workspace over Socket.IO.
 */

import express from "express";
import crypto from "node:crypto";
import { nanoid } from "nanoid";
import {
  Challenge,
  ChallengeLink,
  CandidateSession,
  Submission,
  Branding,
  Organization,
  Notification,
} from "../models/index.js";
import { anonymizeSubmissionSections } from "../services/anonymizer.service.js";
import { runSandboxedCode } from "../services/codeExecutor.service.js";
import { evaluateAntiFraud } from "../services/fraudDetection.service.js";
import { simulateTeamTurnWithAI } from "../ai/dualBrain.service.js";
import { enqueueSubmissionEvaluation } from "../services/evalQueue.service.js";
import { dispatchOrgWebhooks } from "../services/webhook.service.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();

function sanitizeChallengeForCandidate(challengeDoc) {
  const obj = challengeDoc.toObject();
  obj.sections = (obj.sections || []).map((sec) => ({
    _id: sec._id,
    order: sec.order,
    type: sec.type,
    title: sec.title,
    instructions: sec.instructions,
    weight: sec.weight,
    config: sec.config || {},
    testCases: (sec.testCases || []).map((tc) => ({
      _id: tc._id,
      input: tc.isHidden ? "[Hidden Edge Case]" : tc.input,
      expectedOutput: tc.isHidden ? "[Hidden]" : tc.expectedOutput,
      isHidden: Boolean(tc.isHidden),
    })),
  }));
  return obj;
}

function buildAnonymousHash({ email, fingerprint, shortCode }) {
  const seed = (email && email.trim().toLowerCase()) || fingerprint || `${shortCode}-${Date.now()}`;
  return crypto.createHash("sha256").update(`codehire_dna_${seed}`).digest("hex").slice(0, 16);
}

// GET /api/portal/:shortCode
router.get("/:shortCode", async (req, res) => {
  try {
    const link = await ChallengeLink.findOne({ shortCode: req.params.shortCode, isActive: true });
    if (!link) {
      return res.status(404).json({ message: "Challenge link not found or inactive" });
    }
    if (link.expiresAt && new Date() > link.expiresAt) {
      return res.status(410).json({ message: "This challenge link has expired" });
    }
    if (link.maxUses > 0 && link.usedCount >= link.maxUses) {
      return res.status(410).json({ message: "This challenge link has reached its maximum attempts" });
    }

    const challenge = await Challenge.findById(link.challengeId);
    if (!challenge || challenge.status === "archived" || challenge.status === "paused") {
      return res.status(404).json({ message: "This challenge is currently paused or closed" });
    }

    const [branding, org] = await Promise.all([
      Branding.findOne({ orgId: challenge.orgId }),
      Organization.findById(challenge.orgId).select("name slug"),
    ]);

    return res.json({
      challenge: sanitizeChallengeForCandidate(challenge),
      orgId: challenge.orgId.toString(),
      branding: branding || {
        companyDisplayName: org?.name || "Hiring Team",
        primaryColor: "#6366F1",
        secondaryColor: "#EC4899",
        welcomeMessage: "Show us how you solve real problems — zero registration required.",
        thankYouMessage: "Your anonymized response is now being evaluated in real time.",
      },
      organizationName: branding?.companyDisplayName || org?.name || "Organization",
      linkMeta: {
        shortCode: link.shortCode,
        sourceChannel: link.sourceChannel,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/portal/:shortCode/start
router.post("/:shortCode/start", async (req, res) => {
  try {
    const {
      name = "",
      email = "",
      notifyResults = false,
      fingerprint = "",
      existingSessionToken = "",
    } = req.body || {};

    const link = await ChallengeLink.findOne({ shortCode: req.params.shortCode, isActive: true });
    if (!link) return res.status(404).json({ message: "Invalid challenge link" });

    const challenge = await Challenge.findById(link.challengeId);
    if (!challenge || challenge.status !== "active") {
      return res.status(404).json({ message: "Challenge is not active" });
    }

    if (existingSessionToken) {
      const existing = await CandidateSession.findOne({
        sessionToken: existingSessionToken,
        challengeId: challenge._id,
      });
      if (existing && !existing.completedAt) {
        return res.json({
          sessionToken: existing.sessionToken,
          candidateAlias: existing.candidateAlias,
          timeRemainingSeconds: existing.timeRemainingSeconds,
          draftResponses: existing.draftResponses || {},
          resumed: true,
        });
      }
    }

    if (!challenge.settings?.allowRetakes && (email || fingerprint)) {
      const duplicateCheck = await CandidateSession.findOne({
        challengeLinkId: link._id,
        completedAt: { $ne: null },
        $or: [
          ...(email ? [{ email: email.trim().toLowerCase() }] : []),
          ...(fingerprint ? [{ fingerprint }] : []),
        ],
      });
      if (duplicateCheck) {
        return res.status(409).json({
          message: "A submission from this session has already been recorded for this single-attempt link.",
        });
      }
    }

    const sessionToken = nanoid(28);
    const anonymousCandidateHash = buildAnonymousHash({
      email,
      fingerprint,
      shortCode: link.shortCode,
    });
    const candidateAlias = `Candidate #${anonymousCandidateHash.slice(0, 4).toUpperCase()}`;

    const session = await CandidateSession.create({
      sessionToken,
      challengeLinkId: link._id,
      challengeId: challenge._id,
      orgId: challenge.orgId,
      name: String(name || "").trim(),
      email: String(email || "").trim().toLowerCase(),
      notifyResults: Boolean(notifyResults && email),
      anonymousCandidateHash,
      candidateAlias,
      fingerprint: String(fingerprint || ""),
      sourceChannel: link.sourceChannel,
      timeRemainingSeconds: (challenge.timeLimitMinutes || 45) * 60,
    });

    link.usedCount += 1;
    await link.save();

    await Challenge.findByIdAndUpdate(challenge._id, {
      $inc: { "stats.startedCount": 1 },
    });

    emitToOrg(challenge.orgId, "session:live", {
      event: "started",
      challengeId: challenge._id.toString(),
      challengeTitle: challenge.title,
      candidateAlias,
      sourceChannel: link.sourceChannel,
      timeRemainingSeconds: session.timeRemainingSeconds,
      startedAt: session.startedAt,
    });
    emitToOrg(challenge.orgId, "challenge:changed", { challengeId: challenge._id.toString() });

    return res.status(201).json({
      sessionToken: session.sessionToken,
      candidateAlias: session.candidateAlias,
      timeRemainingSeconds: session.timeRemainingSeconds,
      draftResponses: {},
      resumed: false,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// PATCH /api/portal/session/:sessionToken/autosave
router.patch("/session/:sessionToken/autosave", async (req, res) => {
  try {
    const session = await CandidateSession.findOne({ sessionToken: req.params.sessionToken });
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.completedAt) return res.status(400).json({ message: "Session already submitted" });

    const { draftResponses, timeRemainingSeconds, isPaused, telemetry, keystrokeSnapshots } = req.body || {};

    if (draftResponses !== undefined) session.draftResponses = draftResponses;
    if (typeof timeRemainingSeconds === "number") {
      session.timeRemainingSeconds = Math.max(0, Math.round(timeRemainingSeconds));
    }
    if (typeof isPaused === "boolean") session.isPaused = isPaused;
    if (telemetry) {
      const baseTel = session.telemetry?.toObject
        ? session.telemetry.toObject()
        : session.telemetry || {};
      session.telemetry = {
        ...baseTel,
        ...telemetry,
        autoSaveCount: (session.telemetry?.autoSaveCount || 0) + 1,
      };
    }
    if (Array.isArray(keystrokeSnapshots) && keystrokeSnapshots.length) {
      session.keystrokeSnapshots = keystrokeSnapshots.slice(-300);
    }

    session.lastSavedAt = new Date();
    await session.save();

    emitToOrg(session.orgId, "session:live", {
      event: "autosaved",
      challengeId: session.challengeId.toString(),
      candidateAlias: session.candidateAlias,
      timeRemainingSeconds: session.timeRemainingSeconds,
      isPaused: session.isPaused,
      lastSavedAt: session.lastSavedAt,
    });

    return res.json({ savedAt: session.lastSavedAt, timeRemainingSeconds: session.timeRemainingSeconds });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/portal/session/:sessionToken/run-code
router.post("/session/:sessionToken/run-code", async (req, res) => {
  try {
    const session = await CandidateSession.findOne({ sessionToken: req.params.sessionToken });
    if (!session) return res.status(404).json({ message: "Session not found" });

    const challenge = await Challenge.findById(session.challengeId);
    if (!challenge) return res.status(404).json({ message: "Challenge not found" });

    const { sectionId, code = "", language = "javascript" } = req.body || {};
    const section =
      challenge.sections.id(sectionId) ||
      challenge.sections.find((s) => s.type === "code") ||
      challenge.sections[0];

    const exec = await runSandboxedCode({
      code,
      language: section?.config?.language || language,
      testCases: section?.testCases || [],
      includeHidden: false,
    });

    return res.json(exec);
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/portal/session/:sessionToken/simulate
router.post("/session/:sessionToken/simulate", async (req, res) => {
  try {
    const session = await CandidateSession.findOne({ sessionToken: req.params.sessionToken });
    if (!session) return res.status(404).json({ message: "Session not found" });

    const challenge = await Challenge.findById(session.challengeId);
    if (!challenge) return res.status(404).json({ message: "Challenge not found" });

    const { sectionId, history = [], candidateMessage = "" } = req.body || {};
    const section =
      challenge.sections.id(sectionId) ||
      challenge.sections.find((s) => s.type === "simulation");

    const aiReply = await simulateTeamTurnWithAI({
      departmentType: challenge.departmentType,
      scenarioTitle: section?.config?.scenarioTitle || challenge.title,
      personas: section?.config?.personas || [],
      history,
      candidateMessage,
    });

    return res.json({ reply: aiReply });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/portal/session/:sessionToken/submit
router.post("/session/:sessionToken/submit", async (req, res) => {
  try {
    const session = await CandidateSession.findOne({ sessionToken: req.params.sessionToken });
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.completedAt) {
      const existingSub = await Submission.findOne({ sessionId: session._id });
      return res.json({
        submitted: true,
        submissionId: existingSub?._id,
        candidateAlias: session.candidateAlias,
      });
    }

    const challenge = await Challenge.findById(session.challengeId);
    if (!challenge) return res.status(404).json({ message: "Challenge not found" });

    const {
      sections: submittedSections = [],
      timeTakenSeconds = 0,
      telemetry = {},
      keystrokeTimeline = [],
      waitForEvaluation = false,
    } = req.body || {};

    const hydratedSections = [];
    for (const chSec of challenge.sections) {
      const incoming =
        submittedSections.find((s) => String(s.sectionId) === String(chSec._id)) ||
        submittedSections[chSec.order - 1] ||
        {};

      let executionResults = incoming.executionResults || [];
      if (chSec.type === "code" && (chSec.testCases || []).length > 0) {
        const verified = await runSandboxedCode({
          code: incoming.rawContent || "",
          language: chSec.config?.language || incoming.structuredPayload?.language || "javascript",
          testCases: chSec.testCases,
          includeHidden: true,
          clientResults: incoming.executionResults || [],
        });
        executionResults = verified.results;
      }

      hydratedSections.push({
        sectionId: chSec._id.toString(),
        sectionTitle: chSec.title,
        sectionType: chSec.type,
        rawContent: String(incoming.rawContent || ""),
        structuredPayload: incoming.structuredPayload || {},
        executionResults,
      });
    }

    const { sections: anonymizedSections, report: anonymizationReport } =
      anonymizeSubmissionSections(hydratedSections, {
        name: session.name,
        email: session.email,
      });

    const dupCount = session.fingerprint
      ? await CandidateSession.countDocuments({
          challengeLinkId: session.challengeLinkId,
          fingerprint: session.fingerprint,
          _id: { $ne: session._id },
          completedAt: { $ne: null },
        })
      : 0;

    const totalChars = anonymizedSections.reduce(
      (sum, s) => sum + (s.anonymizedContent?.length || 0),
      0
    );

    const { fraudFlags, fraudRiskScore } = evaluateAntiFraud({
      telemetry,
      timeTakenSeconds: Number(timeTakenSeconds) || 0,
      timeLimitMinutes: challenge.timeLimitMinutes,
      totalContentLength: totalChars,
      duplicateFingerprintCount: dupCount,
    });

    session.completedAt = new Date();
    const baseTel = session.telemetry?.toObject
      ? session.telemetry.toObject()
      : session.telemetry || {};
    session.telemetry = { ...baseTel, ...telemetry };
    await session.save();

    const submission = await Submission.create({
      sessionId: session._id,
      challengeId: challenge._id,
      orgId: challenge.orgId,
      departmentType: challenge.departmentType,
      candidateAlias: session.candidateAlias,
      anonymousCandidateHash: session.anonymousCandidateHash,
      sourceChannel: session.sourceChannel,
      sections: anonymizedSections,
      anonymizationReport,
      timeTakenSeconds: Number(timeTakenSeconds) || 600,
      keystrokeTimeline: Array.isArray(keystrokeTimeline)
        ? keystrokeTimeline.slice(0, 500)
        : session.keystrokeSnapshots || [],
      telemetry,
      fraudFlags,
      fraudRiskScore,
      status: "evaluating",
    });

    const notif = await Notification.create({
      orgId: challenge.orgId,
      departmentType: challenge.departmentType,
      eventType: "submission_received",
      priority: "high",
      title: `New Blind Submission: ${session.candidateAlias}`,
      message: `${session.candidateAlias} completed "${challenge.title}" — anonymized and evaluating live.`,
      linkUrl: `/submissions/${submission._id}`,
    });

    emitToOrg(challenge.orgId, "submission:new", {
      submissionId: submission._id.toString(),
      challengeId: challenge._id.toString(),
      candidateAlias: session.candidateAlias,
      challengeTitle: challenge.title,
      departmentType: challenge.departmentType,
      notification: notif,
    });
    emitToOrg(challenge.orgId, "submission:changed", { submissionId: submission._id.toString() });
    emitToOrg(challenge.orgId, "session:live", {
      event: "completed",
      challengeId: challenge._id.toString(),
      candidateAlias: session.candidateAlias,
    });

    dispatchOrgWebhooks(challenge.orgId, "submission.created", {
      submissionId: submission._id.toString(),
      candidateAlias: session.candidateAlias,
      challengeTitle: challenge.title,
      summary: `${session.candidateAlias} submitted "${challenge.title}"`,
    });

    await enqueueSubmissionEvaluation(submission._id, {
      waitForCompletion: Boolean(waitForEvaluation),
    });

    return res.status(201).json({
      submitted: true,
      submissionId: submission._id,
      candidateAlias: session.candidateAlias,
      anonymizationReport,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// GET /api/portal/session/:sessionToken/status
router.get("/session/:sessionToken/status", async (req, res) => {
  const session = await CandidateSession.findOne({ sessionToken: req.params.sessionToken });
  if (!session) return res.status(404).json({ message: "Session not found" });

  const submission = await Submission.findOne({ sessionId: session._id }).select(
    "status submittedAt candidateAlias anonymizationReport"
  );

  return res.json({
    completed: Boolean(session.completedAt),
    candidateAlias: session.candidateAlias,
    status: submission?.status || "in_progress",
    submittedAt: submission?.submittedAt || null,
    anonymized: true,
  });
});

export default router;
