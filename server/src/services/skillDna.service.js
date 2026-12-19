/**
 * Skill DNA Fingerprint & Predictive Team Fit Engine (Sections 2.1, 2.5, 17 #20)
 * Maps HOW a candidate thinks across 7 cognitive dimensions, enriches across repeat
 * anonymous submissions, and computes Predictive Team Fit compatibility against the department team baseline.
 */

import { SkillDna, Department } from "../models/index.js";

const ARCHETYPES = [
  { key: "problemDecomposition", title: "First-Principles Architect", desc: "Breaks ambiguous problems into clean, orthogonal layers before executing." },
  { key: "communicationClarity", title: "Clarifying Communicator", desc: "Articulates trade-offs, assumptions, and stakeholder rationale with high precision." },
  { key: "edgeCaseAwareness", title: "Resilience Guardian", desc: "Anticipates boundary conditions, failure modes, and defensive safeguards proactively." },
  { key: "timePressurePerformance", title: "High-Velocity Executor", desc: "Maintains composure and output quality under tight countdown pressure." },
  { key: "learningVelocity", title: "Rapid Synthesizer", desc: "Adapts quickly to mid-challenge twists and unfamiliar constraints." },
  { key: "creativityScore", title: "Divergent Innovator", desc: "Surfaces non-obvious angles and high-leverage creative solutions." },
  { key: "technicalDepth", title: "Deep Domain Specialist", desc: "Demonstrates strong mastery of underlying domain mechanics and rigor." },
];

const clamp = (n) => Math.max(15, Math.min(99, Math.round(n)));

export async function generateAndEnrichSkillDna({
  submission,
  challenge,
  consensus,
  geminiEval,
  claudeEval,
}) {
  const base = consensus.consensusScore || 72;
  const allocatedSec = (challenge.timeLimitMinutes || 45) * 60;
  const actualSec = submission.timeTakenSeconds || Math.round(allocatedSec * 0.65);
  const timeRatio = Math.min(1.4, actualSec / Math.max(1, allocatedSec));

  // Derive 7 cognitive dimensions from rubric evidence, timing telemetry, and Code Time Machine / section richness
  const textLength = (submission.sections || []).reduce((acc, s) => acc + (s.anonymizedContent?.length || 0), 0);
  const timelineCount = (submission.keystrokeTimeline || []).length;
  const passRates = (submission.sections || [])
    .flatMap((s) => s.executionResults || [])
    .filter((r) => typeof r.passed === "boolean");
  const hiddenPassBonus = passRates.length
    ? (passRates.filter((r) => r.passed).length / passRates.length) * 16 - 6
    : 2;

  const rawDims = {
    problemDecomposition: clamp(base + (timelineCount > 5 ? 5 : 2) + (submission.sections?.length > 1 ? 4 : 0)),
    communicationClarity: clamp(base + (textLength > 450 ? 7 : textLength > 180 ? 2 : -5)),
    edgeCaseAwareness: clamp(base + hiddenPassBonus),
    timePressurePerformance: clamp(base + (timeRatio <= 0.85 ? 8 : timeRatio <= 1.0 ? 3 : -6)),
    learningVelocity: clamp(base + ((geminiEval.confidence + claudeEval.confidence) / 2) * 10 - 4),
    creativityScore: clamp((claudeEval.overallScore || base) + 3),
    technicalDepth: clamp((geminiEval.overallScore || base) + 4),
  };

  // Cross-submission DNA Enrichment (Section 17 #20): blend 70% current + 30% historical DNA for same anonymousCandidateHash
  const priorDnas = await SkillDna.find({
    anonymousCandidateHash: submission.anonymousCandidateHash,
    submissionId: { $ne: submission._id },
  })
    .sort({ createdAt: -1 })
    .limit(5);

  const enrichmentGeneration = priorDnas.length + 1;
  const enriched = { ...rawDims };

  if (priorDnas.length > 0) {
    const latest = priorDnas[0];
    for (const key of Object.keys(enriched)) {
      enriched[key] = clamp(enriched[key] * 0.7 + (latest[key] || enriched[key]) * 0.3);
    }
  }

  // Pick dominant cognitive archetype
  const bestAxis = [...ARCHETYPES].sort((a, b) => enriched[b.key] - enriched[a.key])[0];

  // Predictive Team Fit Score (Section 2.5) against Department benchmark DNA
  const deptDoc = await Department.findOne({
    orgId: submission.orgId,
    type: submission.departmentType,
  });

  const teamBaseline = deptDoc?.teamBenchmarkDna || {
    problemDecomposition: 78,
    communicationClarity: 80,
    edgeCaseAwareness: 76,
    timePressurePerformance: 74,
    learningVelocity: 82,
    creativityScore: 75,
    technicalDepth: 80,
  };

  const keys = Object.keys(rawDims);
  let totalDiff = 0;
  const synergies = [];
  const frictionPoints = [];

  for (const k of keys) {
    const candVal = enriched[k];
    const teamVal = teamBaseline[k] ?? 78;
    const diff = Math.abs(candVal - teamVal);
    totalDiff += diff;

    const label = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
    if (candVal >= teamVal + 6) {
      synergies.push(`Elevates team benchmark in ${label} (${candVal} vs team ${teamVal}).`);
    } else if (diff <= 5 && candVal >= 75) {
      synergies.push(`Strong stylistic alignment on ${label} (${candVal}/100).`);
    } else if (candVal <= teamVal - 14) {
      frictionPoints.push(`May need structured onboarding support on ${label} (${candVal} vs team ${teamVal}).`);
    }
  }

  const avgDiff = totalDiff / keys.length;
  const avgStrength = keys.reduce((s, k) => s + enriched[k], 0) / keys.length;
  const compatibilityScore = clamp(100 - avgDiff * 0.75 + (avgStrength - 75) * 0.35);

  if (synergies.length === 0) {
    synergies.push("Balanced generalist profile adaptable across sprint cadences.");
  }
  if (frictionPoints.length === 0) {
    frictionPoints.push("No significant cognitive friction signals detected against current team baseline.");
  }

  const cognitiveNarrative = `${submission.candidateAlias} exhibits a "${bestAxis.title}" cognitive fingerprint (Gen #${enrichmentGeneration}). ${bestAxis.desc} Predictive team compatibility is ${compatibilityScore}% for the ${submission.departmentType.replace("_", " ")} group.`;

  const dnaDoc = await SkillDna.findOneAndUpdate(
    { submissionId: submission._id },
    {
      submissionId: submission._id,
      orgId: submission.orgId,
      departmentType: submission.departmentType,
      anonymousCandidateHash: submission.anonymousCandidateHash,
      enrichmentGeneration,
      ...enriched,
      archetype: bestAxis.title,
      cognitiveNarrative,
      predictiveTeamFit: {
        compatibilityScore,
        synergies: synergies.slice(0, 3),
        frictionPoints: frictionPoints.slice(0, 2),
      },
    },
    { upsert: true, new: true }
  );

  return dnaDoc;
}
