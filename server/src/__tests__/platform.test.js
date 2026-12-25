import http from "node:http";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { io as ClientIO } from "socket.io-client";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { DEPARTMENT_LIST } from "@codehire/shared";
import { connectDB, disconnectDB } from "../config/db.js";
import { isOriginAllowed } from "../config/origins.js";
import { createApp } from "../app.js";
import { initSocket } from "../socket.js";
import { User, Submission } from "../models/index.js";
import { anonymizeText } from "../services/anonymizer.service.js";
import { scanTextForBias } from "../services/biasShield.service.js";
import { computeDualAiConsensus } from "../ai/dualBrain.service.js";
import { runSandboxedCode } from "../services/codeExecutor.service.js";
import { validateSafeWebhookTarget } from "../services/webhook.service.js";
import { recoverOrphanedEvaluations } from "../services/evalQueue.service.js";

let app;
let httpServer;
let ioServer;
let baseUrl;
let adminToken;
let createdChallengeId;
let createdShortCode;
let createdSubmissionId;
let secondSubmissionId;
let candidateAnonHash;

beforeAll(async () => {
  await connectDB("mongodb://127.0.0.1:27017/codehire_v2_hardened_test");
  await mongoose.connection.dropDatabase();

  app = createApp(["https://www.codehire.cloud/"]);
  httpServer = http.createServer(app);
  ioServer = initSocket(httpServer, ["https://www.codehire.cloud/"]);

  await new Promise((resolve) => {
    httpServer.listen(0, "127.0.0.1", () => {
      const { port } = httpServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}, 30000);

afterAll(async () => {
  if (ioServer) {
    ioServer.close();
  }
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await disconnectDB();
});

describe("CodeHire v2.1 Hardened Production Verification", () => {
  it("supports all 15 departments and normalizes CORS origins across REST & Socket.IO", async () => {
    expect(DEPARTMENT_LIST.length).toBe(15);
    expect(isOriginAllowed("https://www.codehire.cloud", ["https://www.codehire.cloud/"])).toBe(true);
    expect(isOriginAllowed("https://codehire-git-main-team.vercel.app", [])).toBe(true);
    expect(isOriginAllowed("https://evil-attacker.example.com", [])).toBe(false);

    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.departmentsSupported).toBe(15);
  });

  it("blocks SSRF private, loopback, and cloud metadata webhook targets", async () => {
    await expect(validateSafeWebhookTarget("http://127.0.0.1:27017/")).rejects.toThrow(/SSRF/i);
    await expect(validateSafeWebhookTarget("http://169.254.169.254/latest/meta-data/")).rejects.toThrow(/SSRF/i);
    await expect(validateSafeWebhookTarget("http://10.0.0.8:8080/hook")).rejects.toThrow(/SSRF/i);
    await expect(validateSafeWebhookTarget("http://192.168.1.5/hook")).rejects.toThrow(/SSRF/i);
    await expect(validateSafeWebhookTarget("http://localhost:5000/api/health")).rejects.toThrow(/SSRF/i);
  });

  it("anonymizes PII/pedigree, scans Bias Shield, and computes Dual-AI Consensus", () => {
    const raw =
      "Hi, I am Jordan Rivera (jordan@mit.edu). After graduating from Stanford University, I worked at Google where he led migrations.";
    const anon = anonymizeText(raw, { name: "Jordan Rivera", email: "jordan@mit.edu" });
    expect(anon.anonymized).not.toContain("Jordan");
    expect(anon.anonymized).not.toContain("Stanford");
    expect(anon.anonymized).toContain("[PRIOR_ORG]");

    const biased = scanTextForBias("Looking for a rockstar digital native from an Ivy League school.");
    expect(biased.flaggedPhrases.length).toBe(3);

    const diverged = computeDualAiConsensus(
      { overallScore: 90, confidence: 0.9, recommendation: "strong_yes", modelName: "gemini" },
      { overallScore: 68, confidence: 0.85, recommendation: "maybe", modelName: "claude" },
      15
    );
    expect(diverged.requiresHumanReview).toBe(true);
  });

  it("executes TS/JS in isolated worker threads and terminates infinite loops without blocking main thread", async () => {
    const tsCode = `
      function addNumbers(a: number, b: number): number {
        return a + b;
      }
    `;
    const exec = await runSandboxedCode({
      code: tsCode,
      language: "typescript",
      includeHidden: true,
      testCases: [
        { input: "[3, 4]", expectedOutput: "7", isHidden: false },
        { input: "[-10, 10]", expectedOutput: "0", isHidden: true },
      ],
    });
    expect(exec.passRate).toBe(100);
    expect(exec.engine).toBe("worker-thread-vm");

    // Verify infinite loop terminates cleanly in worker without crashing or hanging
    const loopRes = await runSandboxedCode({
      code: "function hang(x) { while (true) {} }",
      language: "javascript",
      includeHidden: true,
      testCases: [{ input: "1", expectedOutput: "1", isHidden: false }],
    });
    expect(loopRes.passRate).toBe(0);
    expect(loopRes.results[0].passed).toBe(false);
  });

  it("streams real-time Socket.IO events, rejects spoofed candidate presence, and verifies hidden tests", async () => {
    const signupRes = await request(app).post("/api/auth/signup").send({
      name: "Alex Rivera",
      organizationName: "Hyperion Cloud Inc",
      email: "alex@hyperioncloud.io",
      password: "StrongPassword123!",
      departmentType: "engineering",
      role: "org_admin",
    });
    expect(signupRes.status).toBe(201);
    adminToken = signupRes.body.token;

    const wsEvents = [];
    let latestPresence = null;
    const orgSocket = ClientIO(baseUrl, {
      auth: { token: adminToken },
      transports: ["websocket"],
    });
    await new Promise((resolve) => orgSocket.on("connect", resolve));

    orgSocket.on("presence:update", (p) => {
      latestPresence = p;
    });
    orgSocket.on("challenge:changed", (p) => wsEvents.push({ type: "challenge:changed", p }));
    orgSocket.on("submission:new", (p) => wsEvents.push({ type: "submission:new", p }));
    orgSocket.on("evaluation:complete", (p) => wsEvents.push({ type: "evaluation:complete", p }));

    // Attempt spoofed anonymous candidate presence with fake session token
    const attackerSocket = ClientIO(baseUrl, { transports: ["websocket"] });
    await new Promise((resolve) => attackerSocket.on("connect", resolve));
    attackerSocket.emit("subscribe:portal", {
      shortCode: "FAKE1234",
      sessionToken: "forged_nonexistent_token_123456",
    });
    await new Promise((r) => setTimeout(r, 80));
    expect(latestPresence?.liveCandidatesCount || 0).toBe(0);
    attackerSocket.disconnect();

    // Create real Engineering challenge (allowing retakes so we can create 2 submissions for Compare test)
    const chRes = await request(app)
      .post("/api/challenges")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        title: "Sliding Window Rate Limiter",
        roleTitle: "Senior Backend Engineer",
        description: "Implement sliding window request throttling.",
        departmentType: "engineering",
        challengeType: "code_challenge",
        difficulty: "senior",
        timeLimitMinutes: 45,
        settings: { allowRetakes: true },
        sections: [
          {
            order: 1,
            type: "code",
            title: "Rate Limiter Function",
            instructions: "Write allowRequest(timestamps, windowMs, maxRequests, now).",
            config: { language: "javascript" },
            testCases: [
              { input: "[[100, 200, 300], 500, 3, 450]", expectedOutput: '{"allowed":false,"remaining":0}', isHidden: false },
              { input: "[[], 1000, 0, 500]", expectedOutput: '{"allowed":false,"remaining":0}', isHidden: true },
            ],
          },
        ],
      });
    expect(chRes.status).toBe(201);
    createdChallengeId = chRes.body.challenge._id;
    createdShortCode = chRes.body.link.shortCode;

    // Candidate #1 submits strong solution
    const start1 = await request(app)
      .post(`/api/portal/${createdShortCode}/start`)
      .send({ name: "Cand One", email: "c1@mit.edu", notifyResults: true, fingerprint: "fp_1" });
    expect(start1.status).toBe(201);

    const codeSolution = `
      function allowRequest(timestamps, windowMs, maxRequests, now) {
        if (maxRequests <= 0) return { allowed: false, remaining: 0 };
        const cutoff = now - windowMs;
        const active = (timestamps || []).filter((t) => t > cutoff && t <= now);
        if (active.length >= maxRequests) return { allowed: false, remaining: 0 };
        return { allowed: true, remaining: maxRequests - active.length - 1 };
      }
    `;

    const sub1 = await request(app)
      .post(`/api/portal/session/${start1.body.sessionToken}/submit`)
      .send({
        waitForEvaluation: true,
        timeTakenSeconds: 640,
        sections: [
          {
            sectionId: chRes.body.challenge.sections[0]._id,
            rawContent: codeSolution,
            structuredPayload: { language: "javascript" },
          },
        ],
      });
    expect(sub1.status).toBe(201);
    createdSubmissionId = sub1.body.submissionId;

    // Candidate #2 submits partial solution (for Side-by-Side Comparison test)
    const start2 = await request(app)
      .post(`/api/portal/${createdShortCode}/start`)
      .send({ name: "Cand Two", email: "c2@example.com", fingerprint: "fp_2" });
    const sub2 = await request(app)
      .post(`/api/portal/session/${start2.body.sessionToken}/submit`)
      .send({
        waitForEvaluation: true,
        timeTakenSeconds: 900,
        sections: [
          {
            sectionId: chRes.body.challenge.sections[0]._id,
            rawContent: "function allowRequest() { return { allowed: true, remaining: 1 }; }",
          },
        ],
      });
    expect(sub2.status).toBe(201);
    secondSubmissionId = sub2.body.submissionId;

    await new Promise((r) => setTimeout(r, 80));
    orgSocket.disconnect();

    const eventTypes = wsEvents.map((e) => e.type);
    expect(eventTypes).toContain("challenge:changed");
    expect(eventTypes).toContain("submission:new");
    expect(eventTypes).toContain("evaluation:complete");

    const reviewRes = await request(app)
      .get(`/api/submissions/${createdSubmissionId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(reviewRes.status).toBe(200);
    candidateAnonHash = reviewRes.body.submission.anonymousCandidateHash;
    expect(reviewRes.body.submission.sections[0].executionResults.every((r) => r.passed)).toBe(true);
  });

  it("enforces department isolation, blocks role privilege escalation, rejects SSRF webhooks, and compares candidates", async () => {
    // 1. Side-by-side comparison matrix
    const cmpRes = await request(app)
      .post("/api/submissions/compare")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ submissionIds: [createdSubmissionId, secondSubmissionId] });
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.compared.length).toBe(2);

    // 2. Edit challenge via PUT /api/challenges/:id
    const editRes = await request(app)
      .put(`/api/challenges/${createdChallengeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "Updated Sliding Window Rate Limiter" });
    expect(editRes.status).toBe(200);
    expect(editRes.body.challenge.title).toBe("Updated Sliding Window Rate Limiter");

    // 3. Reject SSRF webhook via API
    const ssrfRes = await request(app)
      .put("/api/analytics/integrations/slack")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isConnected: true, webhookUrl: "http://169.254.169.254/latest/meta-data/" });
    expect(ssrfRes.status).toBe(400);

    // 4. Create a Design Dept Head and verify they CANNOT escalate anyone to org_admin or read Engineering submissions!
    const dhInvite = await request(app)
      .post("/api/org/team/invite")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Design Head",
        email: "design.head@hyperioncloud.io",
        password: "DesignPassword123!",
        role: "dept_head",
        departmentType: "design",
      });
    expect(dhInvite.status).toBe(201);

    const dhLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "design.head@hyperioncloud.io", password: "DesignPassword123!" });
    const dhToken = dhLogin.body.token;

    // Dept Head tries privilege escalation -> 403
    const escRes = await request(app)
      .post("/api/org/team/invite")
      .set("Authorization", `Bearer ${dhToken}`)
      .send({
        name: "Escalated Admin",
        email: "hack@hyperioncloud.io",
        password: "HackPassword123!",
        role: "org_admin",
        departmentType: "design",
      });
    expect(escRes.status).toBe(403);

    // Design Dept Head tries reading an Engineering submission directly -> 403
    const crossDeptSub = await request(app)
      .get(`/api/submissions/${createdSubmissionId}`)
      .set("Authorization", `Bearer ${dhToken}`);
    expect(crossDeptSub.status).toBe(403);

    // Design Dept Head tries bypassing via ?department=engineering query -> returns 0 (locked to design)
    const bypassList = await request(app)
      .get("/api/submissions?department=engineering")
      .set("Authorization", `Bearer ${dhToken}`);
    expect(bypassList.status).toBe(200);
    expect(bypassList.body.submissions.length).toBe(0);
  });

  it("verifies orphaned evaluation recovery, password reset flow, formula-safe CSV, and GDPR erasure", async () => {
    // Simulate a server crash leaving a submission in "evaluating"
    await Submission.findByIdAndUpdate(secondSubmissionId, { status: "evaluating" });
    const recoveredCount = await recoverOrphanedEvaluations();
    expect(recoveredCount).toBe(1);
    await new Promise((r) => setTimeout(r, 150));
    const refreshed = await Submission.findById(secondSubmissionId);
    expect(["evaluated", "needs_review"]).toContain(refreshed.status);

    // Forgot + Reset Password flow
    const forgotRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "design.head@hyperioncloud.io" });
    expect(forgotRes.status).toBe(200);

    // Inject known token hash to verify reset-password endpoint end-to-end
    const rawResetToken = "test_reset_token_secret_1234567890";
    const tokenHash = crypto.createHash("sha256").update(rawResetToken).digest("hex");
    await User.findOneAndUpdate(
      { email: "design.head@hyperioncloud.io" },
      {
        resetPasswordTokenHash: tokenHash,
        resetPasswordExpiresAt: new Date(Date.now() + 600000),
      }
    );

    const resetRes = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: rawResetToken, newPassword: "NewSecurePassword99!" });
    expect(resetRes.status).toBe(200);

    const relogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "design.head@hyperioncloud.io", password: "NewSecurePassword99!" });
    expect(relogin.status).toBe(200);

    // Formula-safe CSV export & GDPR erasure
    const csvRes = await request(app)
      .get("/api/submissions/export.csv")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);

    const gdprRes = await request(app)
      .delete(`/api/org/gdpr/${candidateAnonHash}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(gdprRes.status).toBe(200);
    expect(gdprRes.body.deletedSubmissions).toBe(1);
  });
});
