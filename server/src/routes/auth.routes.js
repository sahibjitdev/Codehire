import express from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { DEPARTMENT_IDS, DEPARTMENT_LIST, ROLES } from "@codehire/shared";
import { Organization, Department, Branding, User } from "../models/index.js";
import { requireAuth, signAuthToken, recordAudit } from "../middleware/auth.middleware.js";
import { emitToOrg } from "../socket.js";

const router = express.Router();

const signupSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Valid work email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  organizationName: z.string().min(2).optional(),
  departmentType: z.enum(DEPARTMENT_IDS).default("engineering"),
  role: z
    .enum([ROLES.ORG_ADMIN, ROLES.DEPT_HEAD, ROLES.HIRING_MGR, ROLES.EVALUATOR])
    .default(ROLES.ORG_ADMIN),
});

function slugify(name) {
  return `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}-${Math.random().toString(36).slice(2, 6)}`;
}

// POST /api/auth/signup
router.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0].message });
  }

  try {
    const { name, email, password, organizationName, departmentType, role } = parsed.data;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists" });
    }

    const orgTitle = organizationName?.trim() || `${name}'s Organization`;
    const org = await Organization.create({
      name: orgTitle,
      slug: slugify(orgTitle),
      plan: "business",
    });

    const deptDocs = await Department.insertMany(
      DEPARTMENT_LIST.map((d) => ({
        orgId: org._id,
        type: d.id,
        name: d.name,
        color: d.color,
      }))
    );

    const branding = await Branding.create({
      orgId: org._id,
      companyDisplayName: orgTitle,
      primaryColor: DEPARTMENT_LIST.find((d) => d.id === departmentType)?.color || "#6366F1",
    });

    const selectedDept = deptDocs.find((d) => d.type === departmentType) || deptDocs[0];
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
      orgId: org._id,
      departmentId: selectedDept._id,
      departmentType,
      email: email.toLowerCase(),
      passwordHash,
      name,
      role,
    });

    req.orgId = org._id;
    req.user = user;
    await recordAudit(req, {
      action: "ORG_SIGNUP",
      entityType: "Organization",
      entityId: org._id,
      metadata: { departmentType, role },
    });

    return res.status(201).json({
      token: signAuthToken(user),
      user: user.toSafeJSON(),
      organization: org,
      branding,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  try {
    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    user.lastLoginAt = new Date();
    await user.save();
    const [organization, branding] = await Promise.all([
      Organization.findById(user.orgId),
      Branding.findOne({ orgId: user.orgId }),
    ]);

    return res.json({
      token: signAuthToken(user),
      user: user.toSafeJSON(),
      organization,
      branding,
    });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  const [organization, branding] = await Promise.all([
    Organization.findById(req.orgId),
    Branding.findOne({ orgId: req.orgId }),
  ]);
  return res.json({
    user: req.user.toSafeJSON(),
    organization,
    branding,
  });
});

// PATCH /api/auth/department
router.patch("/department", requireAuth, async (req, res) => {
  const { departmentType } = req.body || {};
  if (!DEPARTMENT_IDS.includes(departmentType)) {
    return res.status(400).json({ message: "Invalid department identifier" });
  }

  const deptDoc = await Department.findOne({ orgId: req.orgId, type: departmentType });
  req.user.departmentType = departmentType;
  if (deptDoc) req.user.departmentId = deptDoc._id;
  await req.user.save();

  emitToOrg(req.orgId, "team:changed", { userId: req.user._id.toString() });

  return res.json({
    token: signAuthToken(req.user),
    user: req.user.toSafeJSON(),
  });
});

// PUT /api/auth/profile — Update account name & preferences
router.put("/profile", requireAuth, async (req, res) => {
  const { name, preferences } = req.body || {};
  if (name && String(name).trim().length >= 2) {
    req.user.name = String(name).trim();
  }
  if (preferences && typeof preferences === "object") {
    req.user.preferences = { ...req.user.preferences.toObject(), ...preferences };
  }
  await req.user.save();
  emitToOrg(req.orgId, "team:changed", { userId: req.user._id.toString() });
  return res.json({ user: req.user.toSafeJSON() });
});

// PUT /api/auth/password — Change account password
router.put("/password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    return res.status(400).json({
      message: "Current password and a new password (min 8 characters) are required",
    });
  }
  const matches = await req.user.comparePassword(currentPassword);
  if (!matches) {
    return res.status(401).json({ message: "Current password is incorrect" });
  }
  req.user.passwordHash = await bcrypt.hash(newPassword, 10);
  await req.user.save();
  await recordAudit(req, {
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: req.user._id,
  });
  return res.json({ updated: true });
});

export default router;
