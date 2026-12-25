import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Files,
  ShieldCheck,
  Clock,
  Trash2,
  Search,
} from "lucide-react";
import { getDepartmentConfig } from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge } from "../components/ui/Primitives.jsx";

export default function ChallengesPage() {
  const navigate = useNavigate();
  const { activeDepartment, challengesVersion, pushToast } = useAppStore();
  const [challenges, setChallenges] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [copiedCode, setCopiedCode] = useState("");
  const [loading, setLoading] = useState(true);

  const deptCfg =
    activeDepartment === "all"
      ? { name: "All 15 Departments", color: "#6366F1", shortName: "All" }
      : getDepartmentConfig(activeDepartment);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    params.set("department", activeDepartment);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (searchQuery.trim()) params.set("search", searchQuery.trim());

    Promise.all([
      api.get(`/challenges?${params.toString()}`),
      api.get(`/challenges/templates?department=${activeDepartment}`),
    ])
      .then(([chRes, tplRes]) => {
        if (cancelled) return;
        setChallenges(chRes.data.challenges || []);
        setTemplates(tplRes.data.templates || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDepartment, statusFilter, searchQuery, challengesVersion]);

  const copyLink = (code) => {
    const url = `${window.location.origin}/c/${code}`;
    navigator.clipboard.writeText(url);
    setCopiedCode(code);
    pushToast({ type: "success", title: "Candidate Link Copied!", message: url });
    setTimeout(() => setCopiedCode(""), 2000);
  };

  const duplicateChallenge = async (id) => {
    try {
      const res = await api.post(`/challenges/${id}/duplicate`);
      pushToast({ type: "success", title: "Challenge Duplicated" });
      navigate(`/challenges/${res.data.challenge._id}`);
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Duplicate failed" });
    }
  };

  const deleteChallenge = async (id, title) => {
    if (!window.confirm(`Delete challenge "${title}" and revoke its invite links?`)) return;
    try {
      await api.delete(`/challenges/${id}`);
      pushToast({ type: "success", title: "Challenge Deleted" });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Delete failed" });
    }
  };

  const launchFromBlueprint = async (tpl) => {
    try {
      const dCfg = getDepartmentConfig(tpl.department);
      const res = await api.post("/challenges", {
        title: tpl.title,
        description: tpl.description,
        departmentType: tpl.department,
        challengeType: tpl.challengeType,
        difficulty: tpl.difficulty,
        timeLimitMinutes: tpl.timeLimitMinutes,
        rubric: dCfg.defaultRubric,
        sections: tpl.sections,
      });
      pushToast({
        type: "success",
        title: "Challenge Published!",
        message: `Live candidate link /c/${res.data.link.shortCode} ready.`,
      });
      navigate(`/challenges/${res.data.challenge._id}`);
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Failed to create" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">{deptCfg.name} Challenges</h1>
          <p className="text-xs text-slate-400 mt-1">
            Create, manage, and distribute zero-registration work samples with real-time link telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/challenges/forge"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-white"
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            AI Challenge Forge
          </Link>
          <Link
            to="/challenges/new"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-lg"
            style={{ backgroundColor: deptCfg.color }}
          >
            <Plus className="w-4 h-4" />
            New Challenge
          </Link>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="glass-card rounded-2xl p-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] bg-white/5 border border-white/10 rounded-xl px-3 py-1.5">
          <Search className="w-3.5 h-3.5 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search challenges by title or role..."
            className="bg-transparent text-xs text-white focus:outline-none w-full"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl bg-[#181C2A] border border-white/10 px-3 py-1.5 text-xs font-semibold text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading challenges...</div>
      ) : challenges.length === 0 ? (
        <div className="glass-card rounded-3xl p-10 text-center space-y-3">
          <div className="text-base font-bold text-white">No challenges in {deptCfg.name} yet</div>
          <p className="text-xs text-slate-400">
            Build a custom multi-section challenge, generate one with AI Challenge Forge, or deploy a pre-calibrated studio blueprint below.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {challenges.map((ch) => (
            <div key={ch._id} className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <DepartmentBadge departmentType={ch.departmentType} />
                    <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-white/8 text-slate-300 font-semibold">
                      {ch.difficulty}
                    </span>
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded ${
                        ch.status === "active"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {ch.status}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Bias Shield {ch.biasScan?.inclusivityScore ?? 96}%
                  </span>
                </div>

                <Link
                  to={`/challenges/${ch._id}`}
                  className="block text-base font-bold text-white hover:text-indigo-300 mt-3"
                >
                  {ch.title}
                </Link>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{ch.description}</p>

                <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {ch.timeLimitMinutes}m
                  </span>
                  <span>· {ch.sections?.length || 1} section(s)</span>
                  <span>· {ch.stats?.startedCount || 0} started</span>
                  <span>· {ch.stats?.submittedCount || 0} submitted</span>
                  {ch.stats?.avgConsensusScore > 0 && (
                    <span className="text-indigo-300 font-semibold">
                      · Avg {ch.stats.avgConsensusScore}/100
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-2">
                {ch.primaryShortCode ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => copyLink(ch.primaryShortCode)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-mono text-white cursor-pointer"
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
                      className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30"
                      title="Open Candidate Portal"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">No active link</span>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => duplicateChallenge(ch._id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
                    title="Duplicate"
                  >
                    <Files className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteChallenge(ch._id, ch.title)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/8 cursor-pointer"
                    title="Delete Challenge"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <Link
                    to={`/challenges/${ch._id}`}
                    className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-white"
                  >
                    Manage →
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pre-Calibrated Studio Blueprints */}
      {templates.length > 0 && (
        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-1">Studio Blueprints Library</h2>
          <p className="text-xs text-slate-400 mb-4">
            Instantiate a multi-section blueprint into your workspace with a live `/c/:code` link in one click.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {templates.map((tpl) => (
              <div
                key={tpl.key}
                className="p-4 rounded-2xl bg-white/4 border border-white/8 flex flex-col justify-between gap-3"
              >
                <div>
                  <DepartmentBadge departmentType={tpl.department} />
                  <div className="text-sm font-bold text-white mt-2">{tpl.title}</div>
                  <p className="text-xs text-slate-400 mt-1">{tpl.description}</p>
                </div>
                <button
                  onClick={() => launchFromBlueprint(tpl)}
                  className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-bold text-white cursor-pointer"
                >
                  Publish Blueprint →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
