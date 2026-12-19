import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate, Link } from "react-router-dom";
import {
  BrainCircuit,
  Fingerprint,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  ArrowLeft,
  Trash2,
} from "lucide-react";
import { hasPermission, PERMISSIONS } from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import {
  DepartmentBadge,
  RecommendationPill,
  ScoreGauge,
  SkillRadarChart,
} from "../components/ui/Primitives.jsx";
import { CodeTimeMachinePlayer } from "../components/evaluation/CodeTimeMachinePlayer.jsx";

export default function SubmissionReviewPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, submissionsVersion, pushToast } = useAppStore();
  const initialTab = location.pathname.endsWith("/dna")
    ? "dna"
    : location.pathname.endsWith("/ai")
      ? "consensus"
      : "consensus";
  const [bundle, setBundle] = useState(null);
  const [tab, setTab] = useState(initialTab); // consensus | dna | human
  const [humanScore, setHumanScore] = useState(82);
  const [decision, setDecision] = useState("shortlist");
  const [overridesAi, setOverridesAi] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [notes, setNotes] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [reevaluating, setReevaluating] = useState(false);

  const load = () => {
    api.get(`/submissions/${id}`).then((res) => {
      setBundle(res.data);
      setHumanScore(res.data.submission?.finalScore || 80);
      setOverridesAi(Boolean(res.data.submission?.requiresHumanReview));
    });
  };

  useEffect(() => {
    load();
  }, [id, submissionsVersion]);

  const deleteSubmission = async () => {
    if (!window.confirm("Permanently delete this submission and its evaluation records?")) return;
    await api.delete(`/submissions/${id}`);
    pushToast({ type: "success", title: "Submission Deleted" });
    navigate("/submissions");
  };

  const submitHumanEvaluation = async (e) => {
    e.preventDefault();
    setSavingReview(true);
    try {
      await api.post(`/submissions/${id}/evaluate`, {
        overallScore: humanScore,
        decision,
        notes,
        overridesAi,
        overrideReason,
      });
      pushToast({
        type: "success",
        title: "Human Evaluation Saved",
        message: `${bundle.submission.candidateAlias} updated to ${decision.toUpperCase()}.`,
      });
      load();
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Save failed" });
    } finally {
      setSavingReview(false);
    }
  };

  const triggerReevaluation = async () => {
    setReevaluating(true);
    try {
      await api.post(`/submissions/${id}/reevaluate`);
      pushToast({ type: "success", title: "Dual-AI Re-Evaluation Complete" });
      load();
    } finally {
      setReevaluating(false);
    }
  };

  const updateStage = async (nextStage) => {
    try {
      await api.patch(`/submissions/${id}/stage`, { pipelineStage: nextStage });
      pushToast({ type: "success", title: `Stage updated to ${nextStage.toUpperCase()}` });
      load();
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Stage update failed" });
    }
  };

  if (!bundle) {
    return <div className="py-20 text-center text-sm text-slate-400">Loading blind evaluation cockpit...</div>;
  }

  const {
    submission,
    challenge,
    geminiEvaluation,
    claudeEvaluation,
    consensus,
    skillDna,
    teamBenchmarkDna,
    humanEvaluations = [],
  } = bundle;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/submissions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Blind Submissions Queue
        </Link>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Pipeline Stage:</span>
          <select
            value={submission.pipelineStage}
            onChange={(e) => updateStage(e.target.value)}
            className="rounded-xl bg-[#181C2A] border border-white/12 px-3 py-1.5 text-xs font-bold uppercase text-indigo-300"
          >
            {["challenged", "evaluated", "shortlisted", "hired", "rejected"].map((st) => (
              <option key={st} value={st}>
                {st.toUpperCase()}
              </option>
            ))}
          </select>
          {hasPermission(user?.role, PERMISSIONS.MANAGE_ORG) && (
            <button
              onClick={deleteSubmission}
              title="Delete Submission"
              className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Header Bar */}
      <div className="glass-card rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-2xl font-extrabold text-white">{submission.candidateAlias}</span>
            <DepartmentBadge departmentType={submission.departmentType} />
            <RecommendationPill value={submission.finalRecommendation} />
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" />
              {submission.anonymizationReport?.redactedCount || 0} PII markers stripped
            </span>
          </div>
          <div className="text-xs text-slate-400 mt-1.5">
            Challenge: <strong className="text-slate-200">{challenge?.title}</strong> · Solved in{" "}
            {Math.max(1, Math.round((submission.timeTakenSeconds || 600) / 60))}m (limit {challenge?.timeLimitMinutes}m) · Stage:{" "}
            <strong className="uppercase text-indigo-300">{submission.pipelineStage}</strong>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={triggerReevaluation}
            disabled={reevaluating}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reevaluating ? "animate-spin" : ""}`} />
            {reevaluating ? "Re-running..." : "Re-run Dual-AI"}
          </button>
          <ScoreGauge score={submission.finalScore} size={76} label="Final Score" />
        </div>
      </div>

      {/* Disagreement Escalation Alert */}
      {consensus?.requiresHumanReview && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/45 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="font-bold text-white text-sm">
              Mandatory Human Review Triggered — Dual-AI Disagreement (Δ {consensus.disagreementDelta} points)
            </div>
            <p className="text-amber-100/90 mt-0.5 leading-relaxed">
              {consensus.combinedReasoning?.transparencyNote}
            </p>
          </div>
        </div>
      )}

      {/* Anti-Fraud Flags if any */}
      {submission.fraudFlags?.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-xs space-y-1">
          <div className="font-bold text-rose-200 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            Anti-Fraud Behavioral Telemetry (Risk Score: {submission.fraudRiskScore}/100)
          </div>
          {submission.fraudFlags.map((f, idx) => (
            <div key={idx} className="text-rose-200/80">
              • [{f.severity.toUpperCase()}] {f.description}
            </div>
          ))}
        </div>
      )}

      {/* Split Screen: Left = Anonymized Work + Code Time Machine | Right = Dual-AI Consensus + Skill DNA + Human Decision */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Work Artifacts */}
        <div className="lg:col-span-6 space-y-5">
          {submission.keystrokeTimeline?.length > 0 && (
            <CodeTimeMachinePlayer frames={submission.keystrokeTimeline} />
          )}

          {(submission.sections || []).map((sec, idx) => (
            <div key={idx} className="glass-card rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">
                  Section {idx + 1}: {sec.sectionTitle || sec.sectionType}
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                  {sec.sectionType}
                </span>
              </div>

              <pre className="p-4 rounded-2xl bg-[#0E111A] border border-white/8 text-xs font-mono text-slate-200 whitespace-pre-wrap overflow-x-auto max-h-96">
                {sec.content || "(No text content submitted)"}
              </pre>

              {/* Automated Execution Verification (Visible + Hidden Server-Verified Cases) */}
              {sec.executionResults?.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-slate-300">
                    Server-Verified Test Cases ({sec.executionResults.filter((t) => t.passed).length}/
                    {sec.executionResults.length} Passed)
                  </div>
                  {sec.executionResults.map((tr, tIdx) => (
                    <div
                      key={tIdx}
                      className={`px-3 py-2 rounded-xl text-xs font-mono flex items-center justify-between ${
                        tr.passed
                          ? "bg-emerald-500/10 text-emerald-200 border border-emerald-500/25"
                          : "bg-rose-500/10 text-rose-200 border border-rose-500/25"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {tr.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-rose-400" />
                        )}
                        Test #{tr.testIndex} {tr.isHidden ? "(Hidden Edge Suite)" : `(${tr.input})`}
                      </span>
                      <span>{tr.passed ? "PASS" : "FAIL"}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right Column: Dual-AI Consensus | Skill DNA | Human Calibration */}
        <div className="lg:col-span-6 space-y-5">
          {/* Tab Bar */}
          <div className="flex gap-2 glass-card p-1.5 rounded-2xl">
            {[
              { id: "consensus", label: "🎭 Dual-AI Consensus", icon: BrainCircuit },
              { id: "dna", label: "🧬 Skill DNA & Team Fit", icon: Fingerprint },
              { id: "human", label: "⚖️ Human Decision", icon: CheckCircle2 },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                  tab === t.id ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "consensus" && (
            <div className="space-y-4">
              {/* Consensus Executive Box */}
              {consensus && (
                <div className="glass-card rounded-3xl p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Consensus Synthesis
                  </div>
                  <p className="text-sm text-white font-medium leading-relaxed">
                    {consensus.combinedReasoning?.executiveSummary}
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed bg-black/25 p-3 rounded-xl border border-white/8">
                    {consensus.combinedReasoning?.transparencyNote}
                  </p>
                </div>
              )}

              {/* Side-by-Side Gemini vs Claude Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { title: "Google Gemini", evalDoc: geminiEvaluation, accent: "#6366F1" },
                  { title: "Anthropic Claude", evalDoc: claudeEvaluation, accent: "#F59E0B" },
                ].map(({ title, evalDoc, accent }) =>
                  evalDoc ? (
                    <div
                      key={title}
                      className="glass-card rounded-3xl p-5 space-y-3 border"
                      style={{ borderColor: `${accent}40` }}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-extrabold text-white">{title}</div>
                          <div className="text-[10px] font-mono text-slate-400">{evalDoc.modelName}</div>
                        </div>
                        <ScoreGauge score={evalDoc.overallScore} size={58} label="" color={accent} />
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <RecommendationPill value={evalDoc.recommendation} />
                        <span className="text-slate-400">
                          Confidence: <strong className="text-white">{Math.round((evalDoc.confidence || 0.85) * 100)}%</strong>
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{evalDoc.reasoning}</p>

                      {evalDoc.departmentSpecialtyMetric?.label && (
                        <div className="p-2.5 rounded-xl bg-white/4 border border-white/8 text-xs">
                          <div className="font-bold text-white">
                            {evalDoc.departmentSpecialtyMetric.label}: {evalDoc.departmentSpecialtyMetric.score}/100
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {evalDoc.departmentSpecialtyMetric.summary}
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="text-[11px] font-bold text-emerald-300 mb-1">Top Strengths</div>
                        <ul className="space-y-1 text-[11px] text-slate-300">
                          {(evalDoc.strengths || []).map((s, i) => (
                            <li key={i}>• {s}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            </div>
          )}

          {tab === "dna" && skillDna && (
            <div className="glass-card rounded-3xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-pink-400">
                    7-Axis Cognitive Fingerprint · Gen #{skillDna.enrichmentGeneration}
                  </div>
                  <h3 className="text-xl font-extrabold text-white mt-0.5">{skillDna.archetype}</h3>
                </div>
                <ScoreGauge
                  score={skillDna.predictiveTeamFit?.compatibilityScore || 85}
                  size={68}
                  label="Team Fit"
                  color="#10B981"
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{skillDna.cognitiveNarrative}</p>

              <SkillRadarChart
                skillDna={skillDna}
                teamBenchmark={teamBenchmarkDna}
                accentColor="#EC4899"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
                  <div className="font-bold text-emerald-300 mb-1">Predictive Team Synergies</div>
                  <ul className="space-y-1 text-slate-200">
                    {(skillDna.predictiveTeamFit?.synergies || []).map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                  <div className="font-bold text-amber-300 mb-1">Potential Friction / Onboarding Notes</div>
                  <ul className="space-y-1 text-slate-200">
                    {(skillDna.predictiveTeamFit?.frictionPoints || []).map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {tab === "human" && (
            <form onSubmit={submitHumanEvaluation} className="glass-card rounded-3xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-white">Human Hiring Decision & AI Calibration</h3>
                <p className="text-xs text-slate-400">
                  "AI evaluates; humans decide." Record your rubric verdict or override AI consensus.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Decision</label>
                  <select
                    value={decision}
                    onChange={(e) => setDecision(e.target.value)}
                    className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2.5 text-xs font-bold text-white"
                  >
                    <option value="shortlist">SHORTLIST FOR INTERVIEW</option>
                    <option value="hire">DIRECT HIRE OFFER</option>
                    <option value="maybe">HOLD / MAYBE</option>
                    <option value="reject">REJECT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Calibrated Score ({humanScore}/100)
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={humanScore}
                    onChange={(e) => setHumanScore(Number(e.target.value))}
                    className="w-full accent-indigo-500 mt-2 cursor-pointer"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={overridesAi}
                  onChange={(e) => setOverridesAi(e.target.checked)}
                />
                Override Dual-AI Consensus score ({submission.finalScore}/100 → {humanScore}/100)
              </label>

              {overridesAi && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Calibration Override Reason (improves future AI rubric weighting)
                  </label>
                  <input
                    required
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="e.g. Candidate agreed to phased UX gate in turn 3 that Claude under-weighted..."
                    className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Evaluator Notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Evidence-based notes on the anonymized work sample..."
                  className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white"
                />
              </div>

              <button
                type="submit"
                disabled={savingReview}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
              >
                {savingReview ? "Recording Verdict..." : "Record Human Decision →"}
              </button>

              {humanEvaluations.length > 0 && (
                <div className="pt-4 border-t border-white/8 space-y-2">
                  <div className="text-xs font-bold text-slate-300">Prior Human Reviews</div>
                  {humanEvaluations.map((he) => (
                    <div key={he._id} className="p-3 rounded-xl bg-white/4 text-xs">
                      <div className="flex justify-between font-bold text-white">
                        <span>{he.evaluatorId?.name || "Evaluator"}</span>
                        <span>
                          {he.overallScore}/100 · {he.decision.toUpperCase()}
                        </span>
                      </div>
                      {he.notes && <p className="text-slate-300 mt-1">{he.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
