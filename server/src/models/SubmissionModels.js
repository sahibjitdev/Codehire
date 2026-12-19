import mongoose from "mongoose";
import { DEPARTMENT_IDS } from "@codehire/shared";

const candidateSessionSchema = new mongoose.Schema(
  {
    sessionToken: { type: String, required: true, unique: true, index: true },
    challengeLinkId: { type: mongoose.Schema.Types.ObjectId, ref: "ChallengeLink", required: true },
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge", required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    // Identity is strictly optional (Zero-Registration Philosophy)
    name: { type: String, default: "" },
    email: { type: String, default: "" },
    notifyResults: { type: Boolean, default: false },
    anonymousCandidateHash: { type: String, required: true, index: true },
    candidateAlias: { type: String, required: true }, // e.g. "Candidate #A7F2"
    fingerprint: { type: String, default: "" },
    sourceChannel: { type: String, default: "direct_email" },
    // Opt-in anonymized self-report strictly for Bias Shield aggregate equity metrics
    demographicCohort: { type: String, default: "prefer_not_to_say" },
    draftResponses: { type: mongoose.Schema.Types.Mixed, default: {} },
    keystrokeSnapshots: { type: Array, default: [] },
    telemetry: {
      tabSwitches: { type: Number, default: 0 },
      pasteCount: { type: Number, default: 0 },
      copyCount: { type: Number, default: 0 },
      typingWpm: { type: Number, default: 0 },
      pauseCount: { type: Number, default: 0 },
      autoSaveCount: { type: Number, default: 0 },
      midChallengeHintUsed: { type: Boolean, default: false },
    },
    timeRemainingSeconds: { type: Number, default: 2700 },
    isPaused: { type: Boolean, default: false },
    lastSavedAt: { type: Date, default: null },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const CandidateSession = mongoose.model("CandidateSession", candidateSessionSchema);

const sectionSubmissionSchema = new mongoose.Schema(
  {
    sectionId: { type: String, required: true },
    sectionTitle: { type: String, default: "" },
    sectionType: { type: String, required: true },
    rawContent: { type: String, default: "" },
    anonymizedContent: { type: String, default: "" },
    structuredPayload: { type: mongoose.Schema.Types.Mixed, default: {} },
    executionResults: { type: Array, default: [] },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: "CandidateSession", required: true, index: true },
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge", required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    departmentType: { type: String, enum: DEPARTMENT_IDS, required: true, index: true },
    candidateAlias: { type: String, required: true },
    anonymousCandidateHash: { type: String, required: true, index: true },
    sourceChannel: { type: String, default: "direct_email" },
    sections: [sectionSubmissionSchema],
    anonymizationReport: {
      redactedCount: { type: Number, default: 0 },
      redactedTypes: [{ type: String }],
      codeNormalized: { type: Boolean, default: false },
    },
    timeTakenSeconds: { type: Number, default: 0 },
    // Code Time Machine frames: [{ t: msOffset, code: string, sectionId, event }]
    keystrokeTimeline: { type: Array, default: [] },
    telemetry: { type: mongoose.Schema.Types.Mixed, default: {} },
    fraudFlags: [
      {
        code: { type: String },
        severity: { type: String, enum: ["low", "medium", "high"], default: "low" },
        description: { type: String },
      },
    ],
    fraudRiskScore: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["in_progress", "submitted", "evaluating", "evaluated", "needs_review"],
      default: "submitted",
      index: true,
    },
    pipelineStage: {
      type: String,
      enum: ["challenged", "evaluated", "shortlisted", "hired", "rejected"],
      default: "challenged",
      index: true,
    },
    finalScore: { type: Number, default: 0, index: true },
    finalRecommendation: {
      type: String,
      enum: ["pending", "strong_no", "no", "maybe", "yes", "strong_yes"],
      default: "pending",
    },
    requiresHumanReview: { type: Boolean, default: false, index: true },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

submissionSchema.index({ orgId: 1, departmentType: 1, status: 1, submittedAt: -1 });

export const Submission = mongoose.model("Submission", submissionSchema);
