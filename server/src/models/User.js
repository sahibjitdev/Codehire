import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { DEPARTMENT_IDS, ROLES } from "@codehire/shared";

const userSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, index: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    departmentType: { type: String, enum: DEPARTMENT_IDS, default: "engineering", index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: [ROLES.SUPER_ADMIN, ROLES.ORG_ADMIN, ROLES.DEPT_HEAD, ROLES.HIRING_MGR, ROLES.EVALUATOR],
      default: ROLES.ORG_ADMIN,
      index: true,
    },
    avatarUrl: { type: String, default: "" },
    preferences: {
      language: { type: String, default: "en" },
      emailDigest: { type: String, enum: ["instant", "daily", "weekly", "off"], default: "instant" },
      blindReviewMode: { type: Boolean, default: true },
    },
    lastLoginAt: { type: Date, default: null },
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    orgId: this.orgId?.toString(),
    departmentId: this.departmentId?.toString() || null,
    departmentType: this.departmentType,
    email: this.email,
    name: this.name,
    role: this.role,
    avatarUrl: this.avatarUrl,
    preferences: this.preferences,
    createdAt: this.createdAt,
  };
};

export const User = mongoose.model("User", userSchema);
