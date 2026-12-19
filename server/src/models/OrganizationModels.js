import mongoose from "mongoose";
import { DEPARTMENT_IDS } from "@codehire/shared";

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    domain: { type: String, default: "", trim: true },
    plan: {
      type: String,
      enum: ["starter", "growth", "business", "enterprise"],
      default: "business",
    },
    settings: {
      requireDualAi: { type: Boolean, default: true },
      disagreementThreshold: { type: Number, default: 15 },
      strictAnonymity: { type: Boolean, default: true },
      defaultLanguage: { type: String, default: "en" },
      gdprRetentionDays: { type: Number, default: 365 },
    },
  },
  { timestamps: true }
);

export const Organization = mongoose.model("Organization", organizationSchema);

const departmentSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    type: { type: String, enum: DEPARTMENT_IDS, required: true },
    name: { type: String, required: true },
    color: { type: String, default: "#6366F1" },
    isActive: { type: Boolean, default: true },
    // Team DNA baseline for Predictive Team Fit Score (Section 2.5)
    teamBenchmarkDna: {
      problemDecomposition: { type: Number, default: 78 },
      communicationClarity: { type: Number, default: 80 },
      edgeCaseAwareness: { type: Number, default: 76 },
      timePressurePerformance: { type: Number, default: 74 },
      learningVelocity: { type: Number, default: 82 },
      creativityScore: { type: Number, default: 75 },
      technicalDepth: { type: Number, default: 80 },
    },
    settings: {
      autoSendResults: { type: Boolean, default: false },
      passingThreshold: { type: Number, default: 70 },
    },
  },
  { timestamps: true }
);

departmentSchema.index({ orgId: 1, type: 1 }, { unique: true });

export const Department = mongoose.model("Department", departmentSchema);

const brandingSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, unique: true },
    companyDisplayName: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    primaryColor: { type: String, default: "#6366F1" },
    secondaryColor: { type: String, default: "#EC4899" },
    customDomain: { type: String, default: "" },
    welcomeMessage: {
      type: String,
      default: "Welcome! Show us how you think and solve real-world problems — no resume or account required.",
    },
    thankYouMessage: {
      type: String,
      default: "Thank you for completing this challenge! Your anonymized work is now being evaluated.",
    },
    emailTemplates: {
      inviteSubject: { type: String, default: "You're invited to a CodeHire skill challenge" },
      completionSubject: { type: String, default: "We received your challenge submission" },
    },
  },
  { timestamps: true }
);

export const Branding = mongoose.model("Branding", brandingSchema);
