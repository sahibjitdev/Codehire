/**
 * Real-Time Asynchronous Dual-AI Evaluation Job Queue Processor
 * Streams live stage-by-stage updates over Socket.IO to both the recruiter workspace
 * AND the candidate's live zero-auth portal session, plus dispatches outbound webhooks.
 */

import {
  Submission,
  CandidateSession,
  Challenge,
  Organization,
  AiEvaluation,
  AiConsensus,
  Notification,
} from "../models/index.js";
import { runDualBrainEvaluation } from "../ai/dualBrain.service.js";
import { generateAndEnrichSkillDna } from "./skillDna.service.js";
import { dispatchOrgWebhooks } from "./webhook.service.js";
import { sendTransactionalEmail } from "./mailer.service.js";
import { emitToOrg, emitToSession } from "../socket.js";

const pendingQueue = [];
const queuedIds = new Set();
let activeWorkers = 0;
const MAX_CONCURRENCY = 3;
let recoveryTimer = null;

async function processJob({ submissionId }) {
  const submission = await Submission.findById(submissionId);
  if (!submission) return;

  const [challenge, session, org] = await Promise.all([
    Challenge.findById(submission.challengeId),
    CandidateSession.findById(submission.sessionId),
    Organization.findById(submission.orgId),
  ]);
  if (!challenge) return;

  const sessionToken = session?.sessionToken;
  const disagreementThreshold = org?.settings?.disagreementThreshold ?? 15;

  submission.status = "evaluating";
  await submission.save();

  const progressPayload = {
    submissionId: submission._id.toString(),
    challengeId: challenge._id.toString(),
    candidateAlias: submission.candidateAlias,
    status: "evaluating",
    step: "Running parallel Google Gemini + Anthropic Claude evaluation...",
  };
  emitToOrg(submission.orgId, "evaluation:progress", progressPayload);
  emitToSession(sessionToken, "portal:evaluation_progress", progressPayload);

  const { geminiEval, claudeEval, consensus } = await runDualBrainEvaluation({
    challenge,
    submission,
    disagreementThreshold,
  });

  const [savedGemini, savedClaude] = await Promise.all([
    AiEvaluation.findOneAndUpdate(
      { submissionId: submission._id, provider: "gemini" },
      { ...geminiEval, submissionId: submission._id },
      { upsert: true, new: true }
    ),
    AiEvaluation.findOneAndUpdate(
      { submissionId: submission._id, provider: "claude" },
      { ...claudeEval, submissionId: submission._id },
      { upsert: true, new: true }
    ),
  ]);

  const savedConsensus = await AiConsensus.findOneAndUpdate(
    { submissionId: submission._id },
    {
      ...consensus,
      submissionId: submission._id,
      orgId: submission.orgId,
      departmentType: submission.departmentType,
    },
    { upsert: true, new: true }
  );

  emitToSession(sessionToken, "portal:evaluation_progress", {
    submissionId: submission._id.toString(),
    status: "evaluating",
    step: "Generating 7-axis Skill DNA fingerprint...",
  });

  const skillDna = await generateAndEnrichSkillDna({
    submission,
    challenge,
    consensus: savedConsensus,
    geminiEval: savedGemini,
    claudeEval: savedClaude,
  });

  submission.finalScore = savedConsensus.consensusScore;
  submission.finalRecommendation = savedConsensus.finalRecommendation;
  submission.requiresHumanReview = savedConsensus.requiresHumanReview;
  submission.status = savedConsensus.requiresHumanReview ? "needs_review" : "evaluated";
  submission.pipelineStage =
    savedConsensus.consensusScore >= 75 && !savedConsensus.requiresHumanReview
      ? "shortlisted"
      : "evaluated";
  await submission.save();

  const evaluatedSubs = await Submission.find({
    challengeId: challenge._id,
    finalScore: { $gt: 0 },
  }).select("finalScore");

  const avgScore = evaluatedSubs.length
    ? Math.round(evaluatedSubs.reduce((s, item) => s + item.finalScore, 0) / evaluatedSubs.length)
    : savedConsensus.consensusScore;

  await Challenge.findByIdAndUpdate(challenge._id, {
    "stats.submittedCount": evaluatedSubs.length,
    "stats.avgConsensusScore": avgScore,
  });

  const notif = await Notification.create({
    orgId: submission.orgId,
    departmentType: submission.departmentType,
    eventType: savedConsensus.requiresHumanReview ? "ai_disagreement" : "ai_eval_complete",
    priority: savedConsensus.requiresHumanReview ? "critical" : "high",
    title: savedConsensus.requiresHumanReview
      ? `⚠️ Dual-AI Disagreement on ${submission.candidateAlias}`
      : `✅ Consensus Ready: ${submission.candidateAlias} (${savedConsensus.consensusScore}/100)`,
    message: savedConsensus.requiresHumanReview
      ? `Gemini scored ${savedConsensus.geminiScore} vs Claude ${savedConsensus.claudeScore} (Δ ${savedConsensus.disagreementDelta}) on "${challenge.title}". Human calibration required.`
      : `Consensus score ${savedConsensus.consensusScore}/100 (${savedConsensus.finalRecommendation.replace("_", " ")}) · Skill DNA: ${skillDna.archetype}.`,
    linkUrl: `/submissions/${submission._id}`,
  });

  const completePayload = {
    submissionId: submission._id.toString(),
    challengeId: challenge._id.toString(),
    candidateAlias: submission.candidateAlias,
    status: submission.status,
    pipelineStage: submission.pipelineStage,
    consensusScore: savedConsensus.consensusScore,
    geminiScore: savedConsensus.geminiScore,
    claudeScore: savedConsensus.claudeScore,
    requiresHumanReview: savedConsensus.requiresHumanReview,
    archetype: skillDna.archetype,
    notification: notif,
  };

  emitToOrg(submission.orgId, "evaluation:complete", completePayload);
  emitToOrg(submission.orgId, "submission:changed", completePayload);
  emitToOrg(submission.orgId, "challenge:changed", { challengeId: challenge._id.toString() });
  emitToSession(sessionToken, "portal:evaluation_complete", {
    submissionId: submission._id.toString(),
    candidateAlias: submission.candidateAlias,
    status: submission.status,
    archetype: skillDna.archetype,
    completedAt: new Date().toISOString(),
  });

  await dispatchOrgWebhooks(
    submission.orgId,
    savedConsensus.requiresHumanReview ? "evaluation.disagreement" : "evaluation.completed",
    {
      submissionId: submission._id.toString(),
      candidateAlias: submission.candidateAlias,
      challengeTitle: challenge.title,
      consensusScore: savedConsensus.consensusScore,
      requiresHumanReview: savedConsensus.requiresHumanReview,
      summary: `${submission.candidateAlias} scored ${savedConsensus.consensusScore}/100 on "${challenge.title}"`,
    }
  );

  if (session?.notifyResults && session?.email) {
    sendTransactionalEmail({
      to: session.email,
      subject: `Your "${challenge.title}" Challenge Evaluation Is Complete`,
      text: `Thank you for completing "${challenge.title}" (${submission.candidateAlias}). Your anonymized work sample has completed Dual-AI Consensus review and has been shared with the hiring team.`,
      html: `<p>Thank you for completing <strong>${challenge.title}</strong> (Blind ID: <code>${submission.candidateAlias}</code>).</p><p>Your anonymized work sample has completed Dual-AI Consensus evaluation and Skill DNA profiling (${skillDna.archetype}) and is now with the hiring team.</p>`,
    }).catch(() => {});
  }

  return { submission, savedGemini, savedClaude, savedConsensus, skillDna };
}

function drainQueue() {
  while (activeWorkers < MAX_CONCURRENCY && pendingQueue.length > 0) {
    const job = pendingQueue.shift();
    activeWorkers += 1;
    processJob(job)
      .then((res) => job.resolve(res))
      .catch((err) => {
        console.error("Evaluation queue worker error:", err);
        job.reject(err);
      })
      .finally(() => {
        queuedIds.delete(job.submissionId.toString());
        activeWorkers -= 1;
        drainQueue();
      });
  }
}

export function enqueueSubmissionEvaluation(submissionId, { waitForCompletion = false } = {}) {
  const key = submissionId.toString();
  if (queuedIds.has(key) && !waitForCompletion) {
    return Promise.resolve({ queued: true, deduplicated: true, submissionId: key });
  }
  queuedIds.add(key);

  const promise = new Promise((resolve, reject) => {
    pendingQueue.push({ submissionId, resolve, reject });
    drainQueue();
  });

  if (waitForCompletion) return promise;
  promise.catch(() => {});
  return Promise.resolve({ queued: true, submissionId: key });
}

/**
 * Recovers submissions left in "submitted" or stale "evaluating" states across server restarts.
 */
export async function recoverOrphanedEvaluations({ staleCutoffMs = 0 } = {}) {
  const query =
    staleCutoffMs > 0
      ? {
          status: { $in: ["submitted", "evaluating"] },
          updatedAt: { $lt: new Date(Date.now() - staleCutoffMs) },
        }
      : { status: { $in: ["submitted", "evaluating"] } };

  const orphans = await Submission.find(query).select("_id").limit(50);
  for (const doc of orphans) {
    enqueueSubmissionEvaluation(doc._id);
  }
  return orphans.length;
}

export function startEvaluationRecoveryLoop(intervalMs = 60000) {
  if (recoveryTimer) return;
  recoveryTimer = setInterval(() => {
    recoverOrphanedEvaluations({ staleCutoffMs: 60000 }).catch(() => {});
  }, intervalMs);
  recoveryTimer.unref?.();
}

