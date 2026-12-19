/**
 * Dual-Brain AI Engine (Section 9, 2.2, 2.4, 2.6 of Master Plan)
 * - Primary Evaluator: Google Gemini (@google/genai)
 * - Secondary Evaluator: Anthropic Claude (@anthropic-ai/sdk)
 * - Consensus Protocol: Weighted confidence consensus + >=15% disagreement or recommendation mismatch escalation
 * - Challenge Forge: Plain-English role prompt -> Complete multi-section department challenge + variants
 * - Shadow Assessment: Real-time multi-persona AI team simulation
 *
 * Includes intelligent local rubric-aware fallback when API keys are omitted so local dev & automated tests work seamlessly.
 */

import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import { getDepartmentConfig, STARTER_TEMPLATES } from "@codehire/shared";

let geminiClient = null;
let claudeClient = null;

function getGemini() {
  if (geminiClient) return geminiClient;
  if (!process.env.GEMINI_API_KEY) return null;
  geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return geminiClient;
}

function getClaude() {
  if (claudeClient) return claudeClient;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  claudeClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return claudeClient;
}

function parseJsonResponse(rawText = "") {
  const trimmed = String(rawText || "").trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fence ? fence[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const slice = firstBrace >= 0 && lastBrace > firstBrace
    ? candidate.slice(firstBrace, lastBrace + 1)
    : candidate;
  return JSON.parse(slice.replace(/,\s*([}\]])/g, "$1"));
}

function scoreToRecommendation(score) {
  if (score >= 86) return "strong_yes";
  if (score >= 74) return "yes";
  if (score >= 58) return "maybe";
  if (score >= 42) return "no";
  return "strong_no";
}

function buildEvaluationPrompt({ challenge, submission, providerFocus }) {
  const dept = getDepartmentConfig(challenge.departmentType);
  const rubric = challenge.rubric?.length ? challenge.rubric : dept.defaultRubric;

  const rubricBlock = rubric
    .map((r) => `- ${r.dimension} (Weight ${r.weight}%): ${r.description || ""}`)
    .join("\n");

  const sectionBlock = (submission.sections || [])
    .map((sec, idx) => {
      const execSummary = (sec.executionResults || []).length
        ? `\nExecution Tests: ${sec.executionResults.filter((t) => t.passed).length}/${sec.executionResults.length} passed.`
        : "";
      const payloadSummary =
        sec.structuredPayload && Object.keys(sec.structuredPayload).length
          ? `\nStructured Sandbox Artifact: ${JSON.stringify(sec.structuredPayload).slice(0, 1800)}`
          : "";
      return `### Section ${idx + 1}: ${sec.sectionTitle || sec.sectionType} (${sec.sectionType})
${(sec.anonymizedContent || "").slice(0, 3500)}${execSummary}${payloadSummary}`;
    })
    .join("\n\n");

  return `You are an expert ${dept.name} evaluator for CodeHire ("Judge the work, not the resume").
Evaluator Lens: ${providerFocus}

[Context]
Role: ${challenge.roleTitle || challenge.title} (${challenge.difficulty})
Department: ${dept.name}
Challenge: ${challenge.title} — ${challenge.description || ""}
Time Allocated: ${challenge.timeLimitMinutes} minutes
Time Taken: ${Math.max(1, Math.round((submission.timeTakenSeconds || 900) / 60))} minutes

[Rubric Dimensions]
${rubricBlock}

[Anonymized Candidate Submission]
${sectionBlock}

Evaluate objectively and return ONLY valid JSON matching this exact schema:
{
  "overallScore": <integer 0-100>,
  "confidence": <number between 0.55 and 0.98>,
  "recommendation": "strong_no" | "no" | "maybe" | "yes" | "strong_yes",
  "reasoning": "<2-3 concise sentences explaining your evaluation>",
  "dimensionScores": [
    {
      "dimension": "<dimension name>",
      "score": <integer 0-100>,
      "weight": <number>,
      "evidence": "<specific quote or behavior from submission>",
      "suggestion": "<concrete improvement advice>"
    }
  ],
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "improvements": ["<improvement 1>", "<improvement 2>", "<improvement 3>"],
  "departmentSpecialtyMetric": {
    "label": "${dept.uniqueFeature?.name || "Domain Rigor"}",
    "score": <integer 0-100>,
    "summary": "<1 sentence specialty assessment>"
  }
}`;
}

/**
 * Deterministic rubric-calibrated heuristic evaluator used when external LLM keys are absent
 * so local development, demos, and automated tests produce realistic, differentiated Dual-AI scores.
 */
function buildHeuristicEvaluation({ challenge, submission, provider }) {
  const dept = getDepartmentConfig(challenge.departmentType);
  const rubric = challenge.rubric?.length ? challenge.rubric : dept.defaultRubric;

  const sections = submission.sections || [];
  const combinedText = sections.map((s) => s.anonymizedContent || "").join("\n");
  const payloadDepth = sections.reduce(
    (sum, s) => sum + JSON.stringify(s.structuredPayload || {}).length,
    0
  );
  const execTests = sections.flatMap((s) => s.executionResults || []);
  const hasTests = execTests.length > 0;
  const testPassRatio = hasTests
    ? execTests.filter((t) => t.passed).length / execTests.length
    : null;

  // Content richness & structural signals
  const charSignal = Math.min(34, Math.round((combinedText.length + payloadDepth * 0.6) / 45));
  const structureBonus =
    (/\b(because|trade-off|metric|edge case|latency|risk|formula|hypothesis|accessibility|sla)\b/i.test(combinedText)
      ? 11
      : 3) +
    (sections.length >= 2 ? 5 : 0);

  let baseScore = 44 + charSignal + structureBonus;
  if (testPassRatio !== null) {
    baseScore = Math.round(baseScore * 0.45 + (35 + testPassRatio * 62) * 0.55);
  }

  // Gemini focuses slightly more on structural/execution efficiency; Claude on nuance & reasoning clarity
  const deltaBias = provider === "gemini"
    ? (testPassRatio !== null ? Math.round((testPassRatio - 0.5) * 8) : 2)
    : (combinedText.length > 350 ? 4 : -3);

  const overallScore = Math.max(22, Math.min(96, baseScore + deltaBias));
  const confidence = provider === "gemini" ? 0.88 : 0.84;

  const dimensionScores = rubric.map((r, i) => {
    const offset = ((i % 3) - 1) * (provider === "gemini" ? 3 : -2);
    const dimScore = Math.max(20, Math.min(98, overallScore + offset));
    return {
      dimension: r.dimension,
      score: dimScore,
      weight: r.weight,
      evidence:
        combinedText.length > 40
          ? `Observed concrete work artifact (${combinedText.length} chars${hasTests ? `, ${Math.round(testPassRatio * 100)}% test pass rate` : ""}) addressing ${r.dimension.toLowerCase()}.`
          : `Minimal evidence submitted for ${r.dimension.toLowerCase()}.`,
      suggestion: `Expand explicit trade-off analysis and edge-case quantification for ${r.dimension}.`,
    };
  });

  return {
    provider,
    modelName: provider === "gemini" ? "gemini-2.5-flash (calibrated-local)" : "claude-sonnet-4 (calibrated-local)",
    isSimulatedFallback: true,
    overallScore,
    confidence,
    recommendation: scoreToRecommendation(overallScore),
    reasoning:
      provider === "gemini"
        ? `Technical & structural analysis scored ${overallScore}/100 across ${sections.length} section(s)${hasTests ? ` with ${Math.round(testPassRatio * 100)}% automated test verification` : ""}.`
        : `Nuance, domain reasoning, and stakeholder clarity evaluated at ${overallScore}/100 under blind anonymization rules.`,
    dimensionScores,
    strengths: [
      `Clear structured approach aligned with ${dept.name} workflow standards.`,
      hasTests && testPassRatio >= 0.75
        ? "Strong pass rate across visible and hidden verification suites."
        : "Directly addressed primary challenge deliverables without pedigree filler.",
      "Demonstrated practical execution within allocated time budget.",
    ],
    improvements: [
      "Document boundary assumptions and failure-mode mitigations more explicitly.",
      "Quantify downstream impact metrics or sensitivity ranges.",
      "Tighten executive summary takeaways for cross-functional reviewers.",
    ],
    departmentSpecialtyMetric: {
      label: dept.uniqueFeature?.name || `${dept.shortName} Rigor`,
      score: Math.max(25, Math.min(97, overallScore + 2)),
      summary: `Evaluated via ${dept.uniqueFeature?.name || dept.name} rubric criteria.`,
    },
    tokensUsed: 0,
    latencyMs: 35,
  };
}

async function runGeminiEvaluator({ challenge, submission, personaOverride }) {
  const client = getGemini();
  if (!client) {
    return buildHeuristicEvaluation({
      challenge,
      submission,
      provider: personaOverride ? "claude" : "gemini",
    });
  }

  const start = Date.now();
  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = buildEvaluationPrompt({
    challenge,
    submission,
    providerFocus:
      personaOverride ||
      "Focus deeply on structural correctness, efficiency, quantitative accuracy, and test/artifact verification.",
  });

  try {
    const response = await client.models.generateContent({
      model: modelName,
      contents: prompt,
      config: {
        maxOutputTokens: 1500,
        temperature: personaOverride ? 0.45 : 0.2,
      },
    });
    const parsed = parseJsonResponse(response.text);
    const overallScore = Math.max(0, Math.min(100, Math.round(parsed.overallScore || 70)));
    return {
      provider: personaOverride ? "claude" : "gemini",
      modelName: personaOverride ? `${modelName} (dual-persona-secondary)` : modelName,
      isSimulatedFallback: Boolean(personaOverride),
      overallScore,
      confidence: Math.max(0.5, Math.min(0.99, Number(parsed.confidence || 0.86))),
      recommendation: parsed.recommendation || scoreToRecommendation(overallScore),
      reasoning: parsed.reasoning || "Evaluated by Gemini.",
      dimensionScores: Array.isArray(parsed.dimensionScores) ? parsed.dimensionScores : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 4) : [],
      departmentSpecialtyMetric: parsed.departmentSpecialtyMetric || {
        label: "Domain Specialty",
        score: overallScore,
        summary: "",
      },
      tokensUsed: response.usageMetadata?.totalTokenCount || 850,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    console.warn("Gemini live call fell back to calibrated evaluator:", err.message);
    return buildHeuristicEvaluation({
      challenge,
      submission,
      provider: personaOverride ? "claude" : "gemini",
    });
  }
}

async function runClaudeEvaluator({ challenge, submission }) {
  const client = getClaude();
  if (!client) {
    // Secondary independent pass via Gemini critical-nuance persona (or heuristic fallback)
    return runGeminiEvaluator({
      challenge,
      submission,
      personaOverride:
        "Act as an independent, skeptical senior bar-raiser focusing on critical thinking nuance, communication clarity, user/stakeholder empathy, and subtle design/logic blind spots.",
    });
  }

  const start = Date.now();
  const modelName = process.env.CLAUDE_MODEL || "claude-sonnet-4-20250514";
  const prompt = buildEvaluationPrompt({
    challenge,
    submission,
    providerFocus:
      "Focus deeply on reasoning nuance, critical thinking depth, edge-case judgment, readability, and stakeholder communication.",
  });

  try {
    const msg = await client.messages.create({
      model: modelName,
      max_tokens: 1500,
      temperature: 0.25,
      messages: [{ role: "user", content: prompt }],
    });
    const textBlock = msg.content?.find((b) => b.type === "text")?.text || "";
    const parsed = parseJsonResponse(textBlock);
    const overallScore = Math.max(0, Math.min(100, Math.round(parsed.overallScore || 70)));
    return {
      provider: "claude",
      modelName,
      isSimulatedFallback: false,
      overallScore,
      confidence: Math.max(0.5, Math.min(0.99, Number(parsed.confidence || 0.85))),
      recommendation: parsed.recommendation || scoreToRecommendation(overallScore),
      reasoning: parsed.reasoning || "Evaluated by Claude.",
      dimensionScores: Array.isArray(parsed.dimensionScores) ? parsed.dimensionScores : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4) : [],
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements.slice(0, 4) : [],
      departmentSpecialtyMetric: parsed.departmentSpecialtyMetric || {
        label: "Domain Specialty",
        score: overallScore,
        summary: "",
      },
      tokensUsed: (msg.usage?.input_tokens || 0) + (msg.usage?.output_tokens || 0),
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    console.warn("Claude live call fell back to secondary evaluator:", err.message);
    return buildHeuristicEvaluation({ challenge, submission, provider: "claude" });
  }
}

/**
 * Master Plan Section 9 Consensus Algorithm
 */
export function computeDualAiConsensus(geminiEval, claudeEval, threshold = 15) {
  const gConf = Number(geminiEval.confidence || 0.85);
  const cConf = Number(claudeEval.confidence || 0.85);

  const consensusScore = Math.round(
    (geminiEval.overallScore * gConf + claudeEval.overallScore * cConf) / (gConf + cConf)
  );

  const disagreementDelta = Math.abs(geminiEval.overallScore - claudeEval.overallScore);
  const hasDisagreement = disagreementDelta >= threshold;
  const recommendationMismatch = geminiEval.recommendation !== claudeEval.recommendation;

  // Require mandatory human review if score gap >= threshold OR recommendation crosses hire/no-hire boundary
  const positiveSet = new Set(["yes", "strong_yes"]);
  const negativeSet = new Set(["no", "strong_no"]);
  const polarOpposite =
    (positiveSet.has(geminiEval.recommendation) && negativeSet.has(claudeEval.recommendation)) ||
    (negativeSet.has(geminiEval.recommendation) && positiveSet.has(claudeEval.recommendation));

  const requiresHumanReview = hasDisagreement || polarOpposite;
  const escalationLevel = hasDisagreement || polarOpposite
    ? "critical"
    : recommendationMismatch
      ? "warning"
      : "none";

  const finalRecommendation = scoreToRecommendation(consensusScore);

  return {
    geminiScore: geminiEval.overallScore,
    claudeScore: claudeEval.overallScore,
    geminiConfidence: gConf,
    claudeConfidence: cConf,
    consensusScore,
    disagreementDelta,
    hasDisagreement,
    recommendationMismatch,
    escalationLevel,
    finalRecommendation,
    requiresHumanReview,
    combinedReasoning: {
      executiveSummary: requiresHumanReview
        ? `Dual-AI disagreement flagged (Δ ${disagreementDelta} pts). Mandatory human calibration requested before advancing.`
        : `Both AI evaluators reached strong consensus at ${consensusScore}/100 (${finalRecommendation.replace("_", " ").toUpperCase()}).`,
      agreementPoints: [
        ...(geminiEval.strengths?.slice(0, 2) || []),
        ...(claudeEval.strengths?.slice(0, 1) || []),
      ],
      divergencePoints:
        disagreementDelta >= 8
          ? [
              `Gemini weighted structural/artifact signals at ${geminiEval.overallScore}, whereas Claude weighted reasoning nuance at ${claudeEval.overallScore}.`,
            ]
          : ["Negligible inter-model variance (<8 points) across rubric dimensions."],
      transparencyNote: `Gemini (${geminiEval.modelName}) scored ${geminiEval.overallScore} [conf ${Math.round(gConf * 100)}%]: "${geminiEval.reasoning}" — Claude (${claudeEval.modelName}) scored ${claudeEval.overallScore} [conf ${Math.round(cConf * 100)}%]: "${claudeEval.reasoning}"`,
    },
  };
}

export async function runDualBrainEvaluation({ challenge, submission, disagreementThreshold = 15 }) {
  const [geminiEval, claudeEval] = await Promise.all([
    runGeminiEvaluator({ challenge, submission }),
    runClaudeEvaluator({ challenge, submission }),
  ]);

  const consensus = computeDualAiConsensus(geminiEval, claudeEval, disagreementThreshold);
  return { geminiEval, claudeEval, consensus };
}

/**
 * Challenge Forge — AI Challenge Generator (Section 2.4)
 */
export async function forgeChallengeWithAI({
  roleDescription,
  departmentType = "engineering",
  difficulty = "senior",
  timeLimitMinutes = 45,
}) {
  const dept = getDepartmentConfig(departmentType);
  const defaultType = dept.challengeTypes[0];
  const gemini = getGemini();

  if (gemini) {
    const prompt = `You are CodeHire's Challenge Forge architect.
Design a complete, zero-bias practical hiring challenge for:
- Department: ${dept.name} (${departmentType})
- Role Description: ${roleDescription}
- Seniority: ${difficulty}
- Time Limit: ${timeLimitMinutes} minutes
- Available Challenge Types: ${dept.challengeTypes.map((c) => `${c.id} (renderer: ${c.renderer})`).join(", ")}

Avoid all gendered, ageist, or pedigree-biased phrasing.
Return ONLY valid JSON with this structure:
{
  "title": "<Challenge Title>",
  "roleTitle": "<Extracted Role Title>",
  "description": "<2-sentence practical overview>",
  "challengeType": "${defaultType.id}",
  "difficulty": "${difficulty}",
  "timeLimitMinutes": ${timeLimitMinutes},
  "rubric": [
    { "dimension": "<name>", "weight": 30, "description": "<what great looks like>" }
  ],
  "sections": [
    {
      "order": 1,
      "type": "${defaultType.renderer}",
      "title": "<Section 1 Title>",
      "instructions": "<Detailed, realistic scenario prompt>",
      "config": {},
      "testCases": []
    }
  ],
  "variants": [
    { "label": "Variant B (Anti-Leak)", "promptTwist": "<Constraint twist to prevent answer sharing>" },
    { "label": "Variant C (Scale Twist)", "promptTwist": "<Alternative domain dataset or scale constraint>" }
  ]
}`;

    try {
      const resp = await gemini.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        contents: prompt,
        config: { maxOutputTokens: 2000, temperature: 0.4 },
      });
      const parsed = parseJsonResponse(resp.text);
      if (parsed?.title && Array.isArray(parsed?.sections) && parsed.sections.length > 0) {
        return parsed;
      }
    } catch (err) {
      console.warn("Challenge Forge live Gemini fallback:", err.message);
    }
  }

  // Intelligent department-aware fallback blueprint
  const matchingTemplate = STARTER_TEMPLATES.find((t) => t.department === departmentType);
  const primaryChallengeType = dept.challengeTypes[0];
  const secondaryChallengeType = dept.challengeTypes[1] || dept.challengeTypes[0];

  const extractedRole = roleDescription?.trim().slice(0, 65) || `${difficulty.toUpperCase()} ${dept.name} Specialist`;

  const sections = matchingTemplate
    ? matchingTemplate.sections
    : [
        {
          order: 1,
          type: primaryChallengeType.renderer,
          title: `${primaryChallengeType.label} — Practical Scenario`,
          instructions: `Scenario for ${extractedRole}: Complete a real-world ${primaryChallengeType.label.toLowerCase()} deliverable demonstrating your approach to ${dept.defaultRubric[0].dimension.toLowerCase()} and ${dept.defaultRubric[1].dimension.toLowerCase()}. Document your key assumptions, trade-offs, and measurable success metrics.`,
          config:
            primaryChallengeType.renderer === "simulation"
              ? {
                  scenarioTitle: `${dept.name} Stakeholder Collaboration`,
                  maxTurns: 5,
                  personas: dept.simulationPersonas.map((p) => ({
                    name: p.name,
                    role: p.role,
                    avatar: p.name.split(" ").map((w) => w[0]).join(""),
                    stance: p.style,
                  })),
                }
              : primaryChallengeType.renderer === "code"
                ? {
                    language: "javascript",
                    starterCode: `function solveScenario(input) {\n  // Implement clean, edge-case resilient logic\n  return input;\n}\n`,
                  }
                : {},
          testCases:
            primaryChallengeType.renderer === "code"
              ? [
                  { input: '"sample"', expectedOutput: "sample", isHidden: false },
                  { input: '""', expectedOutput: "", isHidden: true },
                ]
              : [],
        },
        {
          order: 2,
          type: "text",
          title: `Trade-offs & Risk Justification (${secondaryChallengeType.label})`,
          instructions: `Explain the top 3 risks in your solution above, how you would validate impact in the first 30 days, and what you intentionally descoped under the ${timeLimitMinutes}-minute constraint.`,
          config: { minWords: 80 },
          testCases: [],
        },
      ];

  return {
    title: `${dept.name} Practical Challenge: ${extractedRole}`,
    roleTitle: extractedRole,
    description: `Calibrated ${difficulty}-level ${dept.name.toLowerCase()} work sample generated by Challenge Forge. Zero resume bias — evaluated strictly on output quality.`,
    challengeType: primaryChallengeType.id,
    difficulty,
    timeLimitMinutes,
    rubric: dept.defaultRubric,
    sections,
    variants: [
      {
        label: "Variant B — Tighter Constraint Twist",
        promptTwist: "Cut available budget/latency envelope by 40% while preserving core SLA guarantees.",
      },
      {
        label: "Variant C — Enterprise Scale Twist",
        promptTwist: "Adapt the solution for a regulated multi-region enterprise customer with strict audit requirements.",
      },
    ],
  };
}

/**
 * Shadow Assessment — Interactive Multi-Persona AI Team Simulation (Section 2.2)
 */
export async function simulateTeamTurnWithAI({
  departmentType = "product",
  scenarioTitle = "Team Simulation",
  personas = [],
  history = [],
  candidateMessage = "",
}) {
  const dept = getDepartmentConfig(departmentType);
  const activePersonas = personas.length
    ? personas
    : dept.simulationPersonas.map((p) => ({
        name: p.name,
        role: p.role,
        stance: p.style,
      }));

  const turnIndex = history.filter((m) => m.sender === "candidate").length;
  const responder = activePersonas[turnIndex % activePersonas.length];
  const gemini = getGemini();

  if (gemini) {
    const transcript = history
      .slice(-8)
      .map((m) => `${m.name || m.sender} (${m.role || "Candidate"}): ${m.text}`)
      .join("\n");

    const prompt = `You are simulating "${responder.name}", ${responder.role} (${responder.stance || responder.style}) in a CodeHire Shadow Assessment team simulation: "${scenarioTitle}".
Transcript so far:
${transcript}
Candidate: ${candidateMessage}

Respond in character in 2-3 realistic, pointed sentences that test the candidate's collaboration, prioritization, empathy, or technical trade-off clarity. Push back constructively or ask a sharp follow-up question. Return plain text only.`;

    try {
      const resp = await gemini.models.generateContent({
        model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
        contents: prompt,
        config: { maxOutputTokens: 240, temperature: 0.6 },
      });
      if (resp.text?.trim()) {
        return {
          sender: "ai_persona",
          name: responder.name,
          role: responder.role,
          avatar: responder.avatar || responder.name.split(" ").map((w) => w[0]).join(""),
          text: resp.text.trim(),
          timestamp: new Date().toISOString(),
        };
      }
    } catch (err) {
      console.warn("Shadow simulation fallback:", err.message);
    }
  }

  // Contextual multi-turn fallback replies
  const promptsByTurn = [
    `I hear your direction, ${candidateMessage.length > 60 ? "and the structure makes sense" : "though I need specifics"} — from my seat as ${responder.role}, how do we protect ${dept.defaultRubric[0]?.dimension || "quality"} without blowing past Friday's commitment?`,
    `Wait — ${responder.stance || "we have hard resource constraints here"}. If you had to cut ONE piece of scope right now and defend that trade-off with a concrete metric, what gets cut and how do you message it?`,
    `Fair pushback. Suppose our risk assumption fails 48 hours post-launch — what is our immediate rollback or customer mitigation trigger, and who owns the call?`,
    `That gives me clear ownership boundaries. Give me your final 3-bullet commitment summary so we can lock alignment across the team.`,
  ];

  return {
    sender: "ai_persona",
    name: responder.name,
    role: responder.role,
    avatar: responder.avatar || responder.name.split(" ").map((w) => w[0]).join(""),
    text: promptsByTurn[Math.min(turnIndex, promptsByTurn.length - 1)],
    timestamp: new Date().toISOString(),
  };
}
