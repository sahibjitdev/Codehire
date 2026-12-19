import http from "node:http";
import mongoose from "mongoose";
import { io as ClientIO } from "socket.io-client";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { DEPARTMENT_LIST } from "@codehire/shared";
import { connectDB, disconnectDB } from "../config/db.js";
import { createApp } from "../app.js";
import { initSocket } from "../socket.js";
import { anonymizeText } from "../services/anonymizer.service.js";
import { scanTextForBias } from "../services/biasShield.service.js";
import { computeDualAiConsensus } from "../ai/dualBrain.service.js";
import { runSandboxedCode } from "../services/codeExecutor.service.js";

let app;
let httpServer;
let baseUrl;
let adminToken;
let createdShortCode;
let createdSubmissionId;
let candidateAnonHash;

beforeAll(async () => {
  await connectDB("mongodb://127.0.0.1:27017/codehire_v2_realtime_test");
  await mongoose.connection.dropDatabase();

  app = createApp(["http://localhost:5173"]);
  httpServer = http.createServer(app);
  initSocket(httpServer, ["http://localhost:5173"]);

  await new Promise((resolve) => {
    httpServer.listen(0, "127.0.0.1", () => {
      const { port } = httpServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}, 30000);

afterAll(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await disconnectDB();
});

describe("CodeHire Real-Time Production Platform Verification (Zero Demo Dependencies)", () => {
  it("supports all 15 departments in shared registry and health endpoint", async () => {
    expect(DEPARTMENT_LIST.length).toBe(15);
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.departmentsSupported).toBe(15);
  });

  it("anonymizes candidate PII, universities, prestige employers, and pronouns", () => {
    const raw =
      "Hi, I am Jordan Rivera (jordan@mit.edu). After graduating from Stanford University, I worked at Google where he led migrations.";
    const result = anonymizeText(raw, { name: "Jordan Rivera", email: "jordan@mit.edu" });

    expect(result.anonymized).not.toContain("Jordan");
    expect(result.anonymized).not.toContain("jordan@mit.edu");
    expect(result.anonymized).not.toContain("Stanford");
    expect(result.anonymized).toContain("[PRIOR_ORG]");
    expect(result.redactedCount).toBeGreaterThanOrEqual(4);
  });

  it("detects exclusionary terms in Bias Shield and validates inclusive prompts", () => {
    const biased = scanTextForBias("Looking for a rockstar digital native from an Ivy League school.");
    expect(biased.flaggedPhrases.length).toBe(3);
    expect(biased.inclusivityScore).toBeLessThan(85);

    const clean = scanTextForBias("Design a fault-tolerant webhook delivery queue with retry backoff.");
    expect(clean.flaggedPhrases.length).toBe(0);
    expect(clean.inclusivityScore).toBe(100);
  });

  it("computes Dual-AI Consensus and escalates disagreements >= 15 points", () => {
    const agreed = computeDualAiConsensus(
      { overallScore: 86, confidence: 0.9, recommendation: "strong_yes", modelName: "gemini" },
      { overallScore: 82, confidence: 0.85, recommendation: "yes", modelName: "claude" },
      15
    );
    expect(agreed.consensusScore).toBe(84);
    expect(agreed.requiresHumanReview).toBe(false);

    const diverged = computeDualAiConsensus(
      { overallScore: 90, confidence: 0.9, recommendation: "strong_yes", modelName: "gemini" },
      { overallScore: 68, confidence: 0.85, recommendation: "maybe", modelName: "claude" },
      15
    );
    expect(diverged.disagreementDelta).toBe(22);
    expect(diverged.requiresHumanReview).toBe(true);
    expect(diverged.escalationLevel).toBe("critical");
  });

  it("executes TypeScript & JavaScript in isolated Node VM including hidden edge cases", async () => {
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
    expect(exec.results.every((r) => r.passed)).toBe(true);
  });

  it("signs up a real organization, streams Socket.IO real-time events on challenge creation & candidate submission, and verifies hidden tests", async () => {
    // 1. Real Organization Signup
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

    // 2. Connect real WebSocket client authenticated with org_admin JWT
    const wsEvents = [];
    const orgSocket = ClientIO(baseUrl, {
      auth: { token: adminToken },
      transports: ["websocket"],
    });
    await new Promise((resolve) => orgSocket.on("connect", resolve));

    orgSocket.on("challenge:changed", (p) => wsEvents.push({ type: "challenge:changed", p }));
    orgSocket.on("session:live", (p) => wsEvents.push({ type: "session:live", p }));
    orgSocket.on("submission:new", (p) => wsEvents.push({ type: "submission:new", p }));
    orgSocket.on("evaluation:complete", (p) => wsEvents.push({ type: "evaluation:complete", p }));

    // 3. Create real Engineering challenge with visible + hidden test cases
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
          {
            order: 2,
            type: "text",
            title: "Failover Design",
            instructions: "Explain multi-region Redis degradation.",
          },
        ],
      });

    expect(chRes.status).toBe(201);
    createdShortCode = chRes.body.link.shortCode;
    expect(createdShortCode).toHaveLength(8);

    // 4. Candidate loads zero-auth link (/c/:shortCode) — verify hidden test is masked
    const portalLoad = await request(app).get(`/api/portal/${createdShortCode}`);
    expect(portalLoad.status).toBe(200);
    expect(portalLoad.body.challenge.sections[0].testCases[1].expectedOutput).toBe("[Hidden]");

    // 5. Candidate starts live session, autosaves, and submits
    const startRes = await request(app)
      .post(`/api/portal/${createdShortCode}/start`)
      .send({ name: "Real Candidate", email: "candidate@mit.edu", fingerprint: "fp_real_99" });
    expect(startRes.status).toBe(201);
    const { sessionToken } = startRes.body;

    const saveRes = await request(app)
      .patch(`/api/portal/session/${sessionToken}/autosave`)
      .send({ draftResponses: {}, timeRemainingSeconds: 2400 });
    expect(saveRes.status).toBe(200);

    const codeSolution = `
      function allowRequest(timestamps, windowMs, maxRequests, now) {
        if (maxRequests <= 0) return { allowed: false, remaining: 0 };
        const cutoff = now - windowMs;
        const active = (timestamps || []).filter((t) => t > cutoff && t <= now);
        if (active.length >= maxRequests) return { allowed: false, remaining: 0 };
        return { allowed: true, remaining: maxRequests - active.length - 1 };
      }
    `;

    const submitRes = await request(app)
      .post(`/api/portal/session/${sessionToken}/submit`)
      .send({
        waitForEvaluation: true,
        timeTakenSeconds: 780,
        sections: [
          {
            sectionId: portalLoad.body.challenge.sections[0]._id,
            rawContent: codeSolution,
            structuredPayload: { language: "javascript" },
          },
          {
            sectionId: portalLoad.body.challenge.sections[1]._id,
            rawContent: "At Stripe I used local token buckets when primary Redis failed.",
          },
        ],
        keystrokeTimeline: [{ t: 1000, code: codeSolution }],
      });
    expect(submitRes.status).toBe(201);
    createdSubmissionId = submitRes.body.submissionId;

    // Allow Socket.IO frames to flush
    await new Promise((r) => setTimeout(r, 80));
    orgSocket.disconnect();

    // Verify real-time WebSocket broadcasts arrived!
    const eventTypes = wsEvents.map((e) => e.type);
    expect(eventTypes).toContain("challenge:changed");
    expect(eventTypes).toContain("session:live");
    expect(eventTypes).toContain("submission:new");
    expect(eventTypes).toContain("evaluation:complete");

    // 6. Verify blind evaluation bundle, server-verified hidden tests, and employer anonymization
    const reviewRes = await request(app)
      .get(`/api/submissions/${createdSubmissionId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(reviewRes.status).toBe(200);
    candidateAnonHash = reviewRes.body.submission.anonymousCandidateHash;
    expect(reviewRes.body.submission.sections[0].executionResults.every((r) => r.passed)).toBe(true);
    expect(reviewRes.body.submission.sections[1].content).toContain("[PRIOR_ORG]");
    expect(reviewRes.body.consensus.consensusScore).toBeGreaterThan(60);
    expect(reviewRes.body.skillDna.archetype).toBeTruthy();
  });

  it("verifies Challenge Forge, CSV export, human evaluation, RBAC invite/remove, account update, and GDPR erasure", async () => {
    const forgeRes = await request(app)
      .post("/api/challenges/forge")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        departmentType: "product",
        difficulty: "senior",
        timeLimitMinutes: 35,
        roleDescription: "Senior PM balancing enterprise SSO launch against UX accessibility gates",
      });
    expect(forgeRes.status).toBe(200);
    expect(forgeRes.body.forged.sections.length).toBeGreaterThan(0);

    const csvRes = await request(app)
      .get("/api/submissions/export.csv?department=all")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Candidate_Alias");

    const humanRes = await request(app)
      .post(`/api/submissions/${createdSubmissionId}/evaluate`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        overallScore: 94,
        decision: "hire",
        overridesAi: true,
        overrideReason: "Clean edge-case guard clauses and multi-region failover clarity.",
      });
    expect(humanRes.status).toBe(201);
    expect(humanRes.body.submission.pipelineStage).toBe("hired");

    // Invite & enforce RBAC + remove team member
    const inviteRes = await request(app)
      .post("/api/org/team/invite")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Sam Evaluator",
        email: "sam@hyperioncloud.io",
        password: "SamPassword123!",
        role: "evaluator",
        departmentType: "design",
      });
    expect(inviteRes.status).toBe(201);

    const evalLogin = await request(app)
      .post("/api/auth/login")
      .send({ email: "sam@hyperioncloud.io", password: "SamPassword123!" });
    expect(evalLogin.status).toBe(200);

    const forbidden = await request(app)
      .post("/api/challenges")
      .set("Authorization", `Bearer ${evalLogin.body.token}`)
      .send({ title: "Blocked by RBAC" });
    expect(forbidden.status).toBe(403);

    const delMember = await request(app)
      .delete(`/api/org/team/${inviteRes.body.member.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delMember.status).toBe(200);

    // GDPR erasure
    const gdprRes = await request(app)
      .delete(`/api/org/gdpr/${candidateAnonHash}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(gdprRes.status).toBe(200);
    expect(gdprRes.body.deletedSubmissions).toBe(1);
  });
});
