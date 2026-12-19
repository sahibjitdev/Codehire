import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Fingerprint, EyeOff, Download } from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge, RecommendationPill, ScoreGauge } from "../components/ui/Primitives.jsx";

const STAGES = ["all", "challenged", "evaluated", "shortlisted", "hired", "rejected"];

export default function SubmissionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeDepartment, submissionsVersion, pushToast } = useAppStore();
  const [submissions, setSubmissions] = useState([]);
  const [stageFilter, setStageFilter] = useState("all");
  const [onlyDisagreements, setOnlyDisagreements] = useState(
    searchParams.get("review") === "true"
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("department", activeDepartment);
    if (onlyDisagreements) params.set("requiresHumanReview", "true");
    if (stageFilter !== "all") params.set("stage", stageFilter);

    api
      .get(`/submissions?${params.toString()}`)
      .then((res) => {
        if (!cancelled) setSubmissions(res.data.submissions || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDepartment, onlyDisagreements, stageFilter, submissionsVersion]);

  const exportCsv = async () => {
    try {
      const res = await api.get(`/submissions/export.csv?department=${activeDepartment}`, {
        responseType: "blob",
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `codehire-submissions-${activeDepartment}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ type: "success", title: "CSV Report Downloaded" });
    } catch {
      pushToast({ type: "warning", title: "Failed to export CSV" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            Blind Submissions Queue
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold inline-flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> Live Stream
            </span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time anonymized candidate work samples, Dual-AI Consensus scores, and 7-axis Skill DNA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>

          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-xs font-bold text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyDisagreements}
              onChange={(e) => {
                setOnlyDisagreements(e.target.checked);
                setSearchParams(e.target.checked ? { review: "true" } : {});
              }}
            />
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            AI Disagreements Only (Δ ≥ 15%)
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {STAGES.map((st) => (
          <button
            key={st}
            onClick={() => setStageFilter(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
              stageFilter === st
                ? "bg-indigo-500 text-white"
                : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading blind submissions...</div>
      ) : submissions.length === 0 ? (
        <div className="glass-card rounded-3xl p-12 text-center text-xs text-slate-400">
          No submissions match the selected filters yet — new submissions appear here automatically in real time.
        </div>
      ) : (
        <div className="space-y-3">
          {submissions.map((sub) => (
            <Link
              key={sub._id}
              to={`/submissions/${sub._id}`}
              className="glass-card rounded-3xl p-5 hover:border-indigo-400/50 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 block"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-white">{sub.candidateAlias}</span>
                  <DepartmentBadge departmentType={sub.departmentType} />
                  <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-white/8 text-slate-300 font-semibold">
                    {sub.pipelineStage}
                  </span>
                  {sub.status === "evaluating" && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 animate-pulse">
                      ⚡ Dual-AI Evaluating Live...
                    </span>
                  )}
                  {sub.requiresHumanReview && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      <AlertTriangle className="w-3 h-3" /> Mandatory Human Review (Δ {sub.consensus?.disagreementDelta} pts)
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-300">
                  Challenge: <strong>{sub.challengeId?.title || "Work Sample"}</strong> · Solved in{" "}
                  {Math.max(1, Math.round((sub.timeTakenSeconds || 600) / 60))}m
                </div>

                {sub.skillDnaSummary && (
                  <div className="inline-flex items-center gap-2 text-xs text-pink-300">
                    <Fingerprint className="w-3.5 h-3.5" />
                    Skill DNA: <strong>{sub.skillDnaSummary.archetype}</strong> (Gen #{sub.skillDnaSummary.enrichmentGeneration}) · Team Fit{" "}
                    <strong>{sub.skillDnaSummary.predictiveTeamFit?.compatibilityScore ?? 85}%</strong>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-5 shrink-0">
                {sub.consensus && (
                  <div className="text-right text-xs space-y-1">
                    <div className="text-slate-400">
                      Gemini <strong className="text-indigo-300">{sub.consensus.geminiScore}</strong> · Claude{" "}
                      <strong className="text-amber-300">{sub.consensus.claudeScore}</strong>
                    </div>
                    <RecommendationPill value={sub.finalRecommendation} />
                  </div>
                )}
                <ScoreGauge score={sub.finalScore} size={64} label="Consensus" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
