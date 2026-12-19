import mongoose from "mongoose";
import { DEPARTMENT_IDS } from "@codehire/shared";

const testCaseSchema = new mongoose.Schema(
  {
    input: { type: String, default: "" },
    expectedOutput: { type: String, required: true },
    isHidden: { type: Boolean, default: false },
  },
  { _id: true }
);

const challengeSectionSchema = new mongoose.Schema(
  {
    order: { type: Number, required: true },
    type: {
      type: String,
      enum: [
        "code",
        "code_review",
        "text",
        "whiteboard",
        "spreadsheet",
        "data_sandbox",
        "simulation",
        "campaign_simulator",
        "upload",
      ],
      default: "text",
    },
    title: { type: String, required: true },
    instructions: { type: String, required: true },
    weight: { type: Number, default: 100 },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    testCases: [testCaseSchema],
  },
  { _id: true }
);

const rubricDimensionSchema = new mongoose.Schema(
  {
    dimension: { type: String, required: true },
    weight: { type: Number, required: true, min: 1, max: 100 },
    description: { type: String, default: "" },
  },
  { _id: false }
);

const challengeSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    departmentType: { type: String, enum: DEPARTMENT_IDS, required: true, index: true },
    title: { type: String, required: true, trim: true },
    roleTitle: { type: String, default: "", trim: true },
    description: { type: String, default: "" },
    challengeType: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["junior", "mid", "senior", "staff", "principal"],
      default: "mid",
    },
    timeLimitMinutes: { type: Number, default: 45, min: 5, max: 240 },
    language: { type: String, default: "en" },
    rubric: [rubricDimensionSchema],
    sections: [challengeSectionSchema],
    variants: [
      {
        label: { type: String },
        promptTwist: { type: String },
      },
    ],
    settings: {
      allowRetakes: { type: Boolean, default: false },
      trackTabFocus: { type: Boolean, default: true },
      recordKeystrokes: { type: Boolean, default: true },
      anonymizeSubmissions: { type: Boolean, default: true },
      allowPause: { type: Boolean, default: true },
    },
    biasScan: {
      inclusivityScore: { type: Number, default: 96 },
      flaggedCount: { type: Number, default: 0 },
      lastScannedAt: { type: Date, default: null },
    },
    status: {
      type: String,
      enum: ["draft", "active", "paused", "archived"],
      default: "active",
      index: true,
    },
    stats: {
      invitedCount: { type: Number, default: 0 },
      startedCount: { type: Number, default: 0 },
      submittedCount: { type: Number, default: 0 },
      avgConsensusScore: { type: Number, default: 0 },
    },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

challengeSchema.index({ orgId: 1, departmentType: 1, status: 1, createdAt: -1 });

export const Challenge = mongoose.model("Challenge", challengeSchema);

const challengeLinkSchema = new mongoose.Schema(
  {
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge", required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    shortCode: { type: String, required: true, unique: true, index: true },
    label: { type: String, default: "Public Candidate Link" },
    sourceChannel: {
      type: String,
      enum: ["direct_email", "linkedin", "job_board", "referral", "qr_event", "career_page"],
      default: "direct_email",
    },
    maxUses: { type: Number, default: 0 }, // 0 = unlimited
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const ChallengeLink = mongoose.model("ChallengeLink", challengeLinkSchema);

