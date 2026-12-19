import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  AlertTriangle,
  Copy,
  Check,
  ExternalLink,
  ArrowUpRight,
  BrainCircuit,
  ShieldCheck,
  FileCode2,
  Users,
  Radio,
} from "lucide-react";
import { getDepartmentConfig } from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge, RecommendationPill, ScoreGauge } from "../components/ui/Primitives.jsx";
import { DepartmentIcon } from "../components/ui/DepartmentIcon.jsx";

export default function DashboardPage() {
  const {
    activeDepartment,
    departments,
    challengesVersion,
    submissionsVersion,
    pushToast,
  } = useAppStore();

  const [overview, setOverview] = useState(null);
  const [challenges, setChallenges] = useState([]);
  const [copiedCode, setCopiedCode] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);

  const deptCfg =
    activeDepartment === "all"
      ? {
          id: "all",
          name: "All 15 Departments Overview",
          shortName: "Organization",
          color: "#6366F1",
          icon: "Globe",
          tagline: "Live blind evaluation pipeline across every technical, commercial, and operational team.",
          uniqueFeature: { name: "15-Department Real-Time Hiring Intelligence" },
        }
      : getDepartmentConfig(activeDepartment);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get(`/analytics/overview?department=${activeDepartment}`),
      api.get(`/challenges?department=${activeDepartment}`),
    ])
      .then(([ovRes, chRes]) => {
        if (cancelled) return;
        setOverview(ovRes.data);
        setChallenges(chRes.data.challenges || []);
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDepartment, challengesVersion, submissionsVersion]);

  const copyPortalLink = (shortCode) => {
    const url = `${window.location.origin}/c/${shortCode}`;
    navigator.clipboard.writeText(url);
    setCopiedCode(shortCode);
    pushToast({ type: "success", title: "Candidate Link Copied!", message: url });
    setTimeout(() => setCopiedCode(""), 2200);
  };

  if (initialLoading) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        Connecting {deptCfg.name} real-time telemetry...
      </div>
    );
  }

  const kpis = overview?.kpis || {};
  const liveSessions = overview?.liveSessions || [];

  return (
    <div className="space-y-6">
      {/* Department Hero Banner */}
      <div
        className="glass-card rounded-3xl p-6 border flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        style={{ borderColor: `${deptCfg.color}45` }}
      >
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-lg"
            style={{ backgroundColor: `${deptCfg.color}25`, color: deptCfg.color }}
          >
            <DepartmentIcon iconName={deptCfg.icon} className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-white">{deptCfg.name}</h1>
              <span
                className="text-xs px-2.5 py-0.5 rounded-full font-semibold"
                style={{ backgroundColor: `${deptCfg.color}22`, color: deptCfg.color }}
              >
                {deptCfg.uniqueFeature?.name}
              </span>
            </div>
            <p className="text-sm text-slate-300 mt-1">{deptCfg.tagline}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/challenges/forge"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-white transition"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            AI Challenge Forge
          </Link>
          <Link
            to="/challenges/new"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-lg transition hover:opacity-90"
            style={{ backgroundColor: deptCfg.color }}
          >
            + Create {deptCfg.shortName} Challenge
          </Link>
        </div>
      </div>

      {/* Live Candidates Currently Taking Challenges */}
      {liveSessions.length > 0 && (
        <div className="rounded-2xl p-4 bg-emerald-500/10 border border-emerald-500/30 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
              <Radio className="w-4 h-4 animate-pulse" />
              Live Candidates In Progress ({liveSessions.length})
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {liveSessions.map((sess) => (
              <div key={sess._id} className="p-3 rounded-xl bg-black/25 border border-white/8 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-white">{sess.candidateAlias}</div>
                  <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {sess.challengeId?.title || "Active Challenge"}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-emerald-300 font-bold">
                    {Math.ceil((sess.timeRemainingSeconds || 0) / 60)}m left
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {sess.isPaused ? "Paused" : "Solving live"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Critical Disagreement Banner */}
      {kpis.pendingReviews > 0 && (
        <div className="rounded-2xl p-4 bg-amber-500/12 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-sm font-bold text-white">
                {kpis.pendingReviews} Submission(s) Flagged by Dual-AI Disagreement Protocol (Δ ≥ 15%)
              </div>
              <div className="text-xs text-amber-200/80">
                Gemini and Claude diverged beyond your consensus threshold. Mandatory human calibration is requested.
              </div>
            </div>
          </div>
          <Link
            to="/submissions?review=true"
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 transition"
          >
            Calibrate Now →
          </Link>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: "Active Challenges",
            value: kpis.activeChallenges ?? 0,
            sub: `${kpis.totalChallenges ?? 0} total configured`,
            icon: FileCode2,
            color: deptCfg.color,
          },
          {
            title: "Blind Submissions",
            value: kpis.totalSubmissions ?? 0,
            sub: `${kpis.liveActiveSessionsCount ?? 0} live session(s) active now`,
            icon: Users,
            color: "#10B981",
          },
          {
            title: "Dual-AI Agreement",
            value: `${kpis.dualAiAgreementRate ?? 100}%`,
            sub: "Gemini + Claude consensus rate",
            icon: BrainCircuit,
            color: "#8B5CF6",
          },
          {
            title: "Avg Consensus Score",
            value: `${kpis.avgConsensusScore || 0}/100`,
            sub: "100% anonymized blind grading",
            icon: ShieldCheck,
            color: "#EC4899",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">{card.title}</span>
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${card.color}20`, color: card.color }}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-2xl font-extrabold text-white mt-2">{card.value}</div>
              <div className="text-xs text-slate-400 mt-1">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Active Challenges + Recent Blind Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-card rounded-3xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">Active Challenges</h2>
              <p className="text-xs text-slate-400">
                Share a `/c/:code` link directly with candidates — updates stream here live.
              </p>
            </div>
            <Link to="/challenges" className="text-xs font-semibold text-indigo-400 hover:text-indigo-300">
              Manage ({challenges.length}) →
            </Link>
          </div>

          {challenges.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-slate-400">
                No challenges created in {deptCfg.name} yet.
              </p>
              <div className="flex justify-center gap-2">
                <Link
                  to="/challenges/forge"
                  className="px-4 py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-bold text-white"
                >
                  Generate with AI Challenge Forge
                </Link>
                <Link
                  to="/challenges/new"
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: deptCfg.color }}
                >
                  + Build Challenge
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {challenges.slice(0, 6).map((ch) => (
                <div
                  key={ch._id}
                  className="p-4 rounded-2xl bg-white/4 border border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <DepartmentBadge departmentType={ch.departmentType} />
                      <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-white/8 text-slate-300 font-semibold">
                        {ch.difficulty}
                      </span>
                      <span className="text-[11px] text-slate-400">{ch.timeLimitMinutes}m</span>
                    </div>
                    <Link
                      to={`/challenges/${ch._id}`}
                      className="block text-sm font-bold text-white hover:text-indigo-300 mt-1.5 truncate"
                    >
                      {ch.title}
                    </Link>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {ch.stats?.startedCount || 0} started · {ch.stats?.submittedCount || 0} submitted · Bias Shield{" "}
                      {ch.biasScan?.inclusivityScore ?? 96}%
                    </div>
                  </div>

                  {ch.primaryShortCode && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => copyPortalLink(ch.primaryShortCode)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-mono text-slate-200 cursor-pointer"
                      >
                        {copiedCode === ch.primaryShortCode ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        /c/{ch.primaryShortCode}
                      </button>
                      <Link
                        to={`/c/${ch.primaryShortCode}`}
                        target="_blank"
                        title="Open Candidate Link"
                        className="p-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="glass-card rounded-3xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-white">Live Blind Submissions</h2>
              <Link to="/submissions" className="text-xs font-semibold text-indigo-400 hover:text-indigo-300">
                Open Queue →
              </Link>
            </div>
            {(overview?.recentSubmissions || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Waiting for candidate submissions — new entries appear here in real time.
              </div>
            ) : (
              <div className="space-y-3">
                {overview.recentSubmissions.map((sub) => (
                  <Link
                    key={sub._id}
                    to={`/submissions/${sub._id}`}
                    className="p-3.5 rounded-2xl bg-white/4 hover:bg-white/8 border border-white/8 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">{sub.candidateAlias}</span>
                        <DepartmentBadge departmentType={sub.departmentType} />
                      </div>
                      <div className="flex items-center gap-2 mt-1.5">
                        {sub.status === "evaluating" ? (
                          <span className="text-[11px] font-bold text-indigo-300 animate-pulse">
                            ⚡ Evaluating live...
                          </span>
                        ) : (
                          <RecommendationPill value={sub.finalRecommendation} />
                        )}
                        {sub.requiresHumanReview && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            AI Δ Alert
                          </span>
                        )}
                      </div>
                    </div>
                    <ScoreGauge score={sub.finalScore} size={56} label="" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="glass-card rounded-3xl p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white">📊 Real-Time Pipeline Intelligence</h2>
              <Link to="/analytics" className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
                Analytics <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <ul className="space-y-2.5">
              {(overview?.talentPoolInsights || []).map((insight, idx) => (
                <li
                  key={idx}
                  className="text-xs text-slate-300 leading-relaxed pl-3 border-l-2"
                  style={{ borderColor: deptCfg.color }}
                >
                  {insight}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* 15-Department Live Coverage Matrix */}
      {departments.length > 0 && (
        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-3">
            15-Department Live Activity Matrix
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {departments.map((d) => (
              <div
                key={d.id}
                className="p-3 rounded-2xl bg-white/3 border border-white/8 flex flex-col justify-between"
              >
                <div className="flex items-center gap-2">
                  <DepartmentIcon iconName={d.icon} className="w-4 h-4 shrink-0" style={{ color: d.color }} />
                  <span className="text-xs font-bold text-white truncate">{d.shortName}</span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{d.challengeCount} chall.</span>
                  <span>{d.submissionCount} subs</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
