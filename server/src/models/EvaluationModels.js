import mongoose from "mongoose";
import { DEPARTMENT_IDS } from "@codehire/shared";

const aiEvaluationSchema = new mongoose.Schema(
  {
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "Submission", required: true, index: true },
    provider: { type: String, enum: ["gemini", "claude"], required: true },
    modelName: { type: String, required: true },
    isSimulatedFallback: { type: Boolean, default: false },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    dimensionScores: [
      {
        dimension: { type: String },
        score: { type: Number },
        weight: { type: Number },
        evidence: { type: String },
        suggestion: { type: String },
      },
    ],
    strengths: [{ type: String }],
    improvements: [{ type: String }],
    recommendation: {
      type: String,
      enum: ["strong_no", "no", "maybe", "yes", "strong_yes"],
      required: true,
    },
    confidence: { type: Number, default: 0.85, min: 0.1, max: 1.0 },
    reasoning: { type: String, default: "" },
    departmentSpecialtyMetric: {
      label: { type: String, default: "" },
      score: { type: Number, default: 0 },
      summary: { type: String, default: "" },
    },
    tokensUsed: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    evaluatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

aiEvaluationSchema.index({ submissionId: 1, provider: 1 }, { unique: true });

export const AiEvaluation = mongoose.model("AiEvaluation", aiEvaluationSchema);

const aiConsensusSchema = new mongoose.Schema(
  {
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "Submission", required: true, unique: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    departmentType: { type: String, enum: DEPARTMENT_IDS, required: true },
    geminiScore: { type: Number, required: true },
    claudeScore: { type: Number, required: true },
    geminiConfidence: { type: Number, default: 0.85 },
    claudeConfidence: { type: Number, default: 0.85 },
    consensusScore: { type: Number, required: true },
    disagreementDelta: { type: Number, required: true },
    hasDisagreement: { type: Boolean, default: false },
    recommendationMismatch: { type: Boolean, default: false },
    escalationLevel: { type: String, enum: ["none", "warning", "critical"], default: "none" },
    finalRecommendation: {
      type: String,
      enum: ["strong_no", "no", "maybe", "yes", "strong_yes"],
      required: true,
    },
    combinedReasoning: {
      executiveSummary: { type: String, default: "" },
      agreementPoints: [{ type: String }],
      divergencePoints: [{ type: String }],
      transparencyNote: { type: String, default: "" },
    },
    requiresHumanReview: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const AiConsensus = mongoose.model("AiConsensus", aiConsensusSchema);

const humanEvaluationSchema = new mongoose.Schema(
  {
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "Submission", required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true },
    evaluatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    dimensionScores: [
      {
        dimension: { type: String },
        score: { type: Number },
      },
    ],
    notes: { type: String, default: "" },
    decision: {
      type: String,
      enum: ["reject", "maybe", "shortlist", "hire"],
      required: true,
    },
    overridesAi: { type: Boolean, default: false },
    overrideReason: { type: String, default: "" },
  },
  { timestamps: true }
);

export const HumanEvaluation = mongoose.model("HumanEvaluation", humanEvaluationSchema);

const skillDnaSchema = new mongoose.Schema(
  {
    submissionId: { type: mongoose.Schema.Types.ObjectId, ref: "Submission", required: true, unique: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    departmentType: { type: String, enum: DEPARTMENT_IDS, required: true },
    anonymousCandidateHash: { type: String, required: true, index: true },
    enrichmentGeneration: { type: Number, default: 1 }, // Increments across repeat submissions!
    problemDecomposition: { type: Number, required: true, min: 0, max: 100 },
    communicationClarity: { type: Number, required: true, min: 0, max: 100 },
    edgeCaseAwareness: { type: Number, required: true, min: 0, max: 100 },
    timePressurePerformance: { type: Number, required: true, min: 0, max: 100 },
    learningVelocity: { type: Number, required: true, min: 0, max: 100 },
    creativityScore: { type: Number, required: true, min: 0, max: 100 },
    technicalDepth: { type: Number, required: true, min: 0, max: 100 },
    archetype: { type: String, default: "Systems Pragmatist" },
    cognitiveNarrative: { type: String, default: "" },
    predictiveTeamFit: {
      compatibilityScore: { type: Number, default: 84 },
      synergies: [{ type: String }],
      frictionPoints: [{ type: String }],
    },
  },
  { timestamps: true }
);

export const SkillDna = mongoose.model("SkillDna", skillDnaSchema);
