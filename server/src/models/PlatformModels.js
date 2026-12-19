import mongoose from "mongoose";
import { DEPARTMENT_IDS } from "@codehire/shared";

const biasReportSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    departmentType: { type: String, enum: [...DEPARTMENT_IDS, "all"], default: "all" },
    challengeId: { type: mongoose.Schema.Types.ObjectId, ref: "Challenge", default: null },
    reportType: { type: String, enum: ["language_scan", "fairness_audit"], required: true },
    inclusivityScore: { type: Number, default: 95, min: 0, max: 100 },
    adverseImpactRatio: { type: Number, default: 0.94 }, // EEOC 4/5ths rule threshold is >= 0.80
    passesFourFifthsRule: { type: Boolean, default: true },
    flaggedPhrases: [
      {
        term: { type: String },
        category: { type: String }, // gendered | ageist | cultural | credentialist | ableist
        replacement: { type: String },
        reason: { type: String },
      },
    ],
    statisticalAlerts: [{ type: String }],
    recommendations: [{ type: String }],
    summary: { type: String, default: "" },
  },
  { timestamps: true }
);

export const BiasReport = mongoose.model("BiasReport", biasReportSchema);

const notificationSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    departmentType: { type: String, default: "all" },
    eventType: {
      type: String,
      enum: [
        "submission_received",
        "ai_eval_complete",
        "ai_disagreement",
        "bias_alert",
        "human_override",
        "system",
      ],
      default: "system",
    },
    priority: { type: String, enum: ["low", "medium", "high", "critical"], default: "medium" },
    title: { type: String, required: true },
    message: { type: String, required: true },
    linkUrl: { type: String, default: "" },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Notification = mongoose.model("Notification", notificationSchema);

const auditLogSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorName: { type: String, default: "System" },
    actorRole: { type: String, default: "system" },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: "" },
  },
  { timestamps: true }
);

auditLogSchema.index({ orgId: 1, createdAt: -1 });

export const AuditLog = mongoose.model("AuditLog", auditLogSchema);

const integrationSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    provider: {
      type: String,
      enum: [
        "greenhouse",
        "lever",
        "workday",
        "slack",
        "microsoft_teams",
        "google_calendar",
        "outlook",
        "zapier",
        "jira",
        "github",
      ],
      required: true,
    },
    category: { type: String, default: "ATS" },
    isConnected: { type: Boolean, default: false },
    webhookUrl: { type: String, default: "" },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastSyncedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

integrationSchema.index({ orgId: 1, provider: 1 }, { unique: true });

export const Integration = mongoose.model("Integration", integrationSchema);
