import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Fingerprint,
  EyeOff,
  Download,
  Search,
  GitCompareArrows,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge, RecommendationPill, ScoreGauge } from "../components/ui/Primitives.jsx";

const STAGES = ["all", "challenged", "evaluated", "shortlisted", "hired", "rejected"];

export default function SubmissionsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeDepartment, submissionsVersion, pushToast } = useAppStore();

  const [submissions, setSubmissions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [stageFilter, setStageFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState("submittedAt");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [onlyDisagreements, setOnlyDisagreements] = useState(
    searchParams.get("review") === "true"
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("department", activeDepartment);
    params.set("page", String(page));
    params.set("limit", "15");
    params.set("sort", sortBy);
    if (onlyDisagreements) params.set("requiresHumanReview", "true");
    if (stageFilter !== "all") params.set("stage", stageFilter);
    if (minScore > 0) params.set("minScore", String(minScore));
    if (searchQuery.trim()) params.set("search", searchQuery.trim());

    api
      .get(`/submissions?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setSubmissions(res.data.submissions || []);
        if (res.data.pagination) setPagination(res.data.pagination);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDepartment, onlyDisagreements, stageFilter, minScore, sortBy, searchQuery, page, submissionsVersion]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) {
        pushToast({ type: "warning", title: "Select up to 4 candidates for comparison" });
        return prev;
      }
      return [...prev, id];
    });
  };

  const launchCompare = () => {
    if (selectedIds.length < 2) return;
    navigate(`/submissions/compare?ids=${selectedIds.join(",")}`);
  };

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
      pushToast({ type: "success", title: "Formula-Safe CSV Report Downloaded" });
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
            Select 2–4 blind candidates to compare Dual-AI Consensus & 7-axis Skill DNA side by side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.length >= 2 && (
            <button
              onClick={launchCompare}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-500 hover:bg-pink-400 text-white text-xs font-extrabold shadow-lg cursor-pointer"
            >
              <GitCompareArrows className="w-4 h-4" />
              Compare Selected ({selectedIds.length})
            </button>
          )}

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
                setPage(1);
                setOnlyDisagreements(e.target.checked);
                setSearchParams(e.target.checked ? { review: "true" } : {});
              }}
            />
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            AI Disagreements Only (Δ ≥ 15%)
          </label>
        </div>
      </div>

      {/* Search, Min Score & Sort Bar */}
      <div className="glass-card rounded-2xl p-3.5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] bg-white/5 border border-white/10 rounded-xl px-3 py-1.5">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => {
              setPage(1);
              setSearchQuery(e.target.value);
            }}
            placeholder="Search blind alias (e.g. Candidate #A91F)..."
            className="bg-transparent text-xs text-white focus:outline-none w-full"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Min Score:</span>
          <select
            value={minScore}
            onChange={(e) => {
              setPage(1);
              setMinScore(Number(e.target.value));
            }}
            className="rounded-xl bg-[#181C2A] border border-white/10 px-2.5 py-1.5 text-xs text-white"
          >
            <option value={0}>Any Score</option>
            <option value={60}>60+ / 100</option>
            <option value={75}>75+ / 100</option>
            <option value={85}>85+ / 100</option>
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => {
              setPage(1);
              setSortBy(e.target.value);
            }}
            className="rounded-xl bg-[#181C2A] border border-white/10 px-2.5 py-1.5 text-xs text-white"
          >
            <option value="submittedAt">Newest First</option>
            <option value="score">Highest Consensus Score</option>
          </select>
        </div>
      </div>

      {/* Stage Tabs */}
      <div className="flex flex-wrap gap-2">
        {STAGES.map((st) => (
          <button
            key={st}
            onClick={() => {
              setPage(1);
              setStageFilter(st);
            }}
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
          {submissions.map((sub) => {
            const isSelected = selectedIds.includes(sub._id);
            return (
              <div
                key={sub._id}
                className={`glass-card rounded-3xl p-5 transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  isSelected ? "border-pink-400/70 bg-pink-500/5" : "hover:border-indigo-400/50"
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(sub._id)}
                    title="Select to compare"
                    className="mt-1.5 w-4 h-4 accent-pink-500 cursor-pointer"
                  />
                  <Link to={`/submissions/${sub._id}`} className="space-y-1.5 block">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-white hover:text-indigo-300">
                        {sub.candidateAlias}
                      </span>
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
                  </Link>
                </div>

                <Link to={`/submissions/${sub._id}`} className="flex items-center gap-5 shrink-0">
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
                </Link>
              </div>
            );
          })}

          {/* Pagination Footer */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/6 disabled:opacity-40 text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/6 disabled:opacity-40 text-white cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
