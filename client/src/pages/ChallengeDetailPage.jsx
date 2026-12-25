import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Copy, Check, ExternalLink, Plus, Link2, Radio, Trash2, ArrowLeft } from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { DepartmentBadge, RecommendationPill, ScoreGauge } from "../components/ui/Primitives.jsx";

export default function ChallengeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { challengesVersion, submissionsVersion, pushToast } = useAppStore();
  const [data, setData] = useState(null);
  const [channel, setChannel] = useState("linkedin");
  const [label, setLabel] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/challenges/${id}`)
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch(() => {
        if (!cancelled) navigate("/challenges");
      });
    return () => {
      cancelled = true;
    };
  }, [id, challengesVersion, submissionsVersion, navigate]);

  const createTrackingLink = async (e) => {
    e.preventDefault();
    await api.post(`/challenges/${id}/links`, {
      label: label || `${channel.toUpperCase()} Invite Link`,
      sourceChannel: channel,
    });
    setLabel("");
    pushToast({ type: "success", title: "New Tracking Link Active" });
  };

  const toggleLinkActive = async (link) => {
    await api.patch(`/challenges/${id}/links/${link._id}`, {
      isActive: !link.isActive,
    });
    pushToast({
      type: "info",
      title: `Link /c/${link.shortCode} ${!link.isActive ? "Enabled" : "Disabled"}`,
    });
  };

  const updateStatus = async (nextStatus) => {
    try {
      await api.put(`/challenges/${id}`, { status: nextStatus });
      pushToast({ type: "success", title: `Challenge marked ${nextStatus.toUpperCase()}` });
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Status update failed" });
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Permanently delete this challenge and deactivate all its invite links?")) return;
    await api.delete(`/challenges/${id}`);
    pushToast({ type: "success", title: "Challenge Deleted" });
    navigate("/challenges");
  };

  const copyUrl = (code) => {
    const url = `${window.location.origin}/c/${code}`;
    navigator.clipboard.writeText(url);
    setCopied(code);
    pushToast({ type: "success", title: "Link Copied", message: url });
    setTimeout(() => setCopied(""), 2000);
  };

  if (!data) {
    return <div className="py-16 text-center text-sm text-slate-400">Loading challenge...</div>;
  }

  const { challenge, links = [], submissions = [], activeSessions = [] } = data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/challenges"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Challenges
        </Link>
        <div className="flex items-center gap-2">
          <Link
            to={`/challenges/${id}/edit`}
            className="px-3.5 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-white"
          >
            Edit Challenge & Rubric
          </Link>
          <button
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-bold text-rose-200 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Challenge
          </button>
        </div>
      </div>

      <div className="glass-card rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <DepartmentBadge departmentType={challenge.departmentType} />
            <span className="text-xs uppercase px-2.5 py-0.5 rounded-full bg-white/8 text-slate-200 font-semibold">
              {challenge.difficulty}
            </span>
            <span className="text-xs text-slate-400">{challenge.timeLimitMinutes} minutes</span>
          </div>
          <h1 className="text-2xl font-extrabold text-white">{challenge.title}</h1>
          <p className="text-sm text-slate-300 mt-1">{challenge.description}</p>
        </div>
        <div className="shrink-0">
          <label className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">
            Live Status
          </label>
          <select
            value={challenge.status}
            onChange={(e) => updateStatus(e.target.value)}
            className="rounded-xl bg-[#181C2A] border border-white/12 px-3 py-2 text-xs font-bold uppercase text-white"
          >
            {["draft", "active", "paused", "archived"].map((st) => (
              <option key={st} value={st}>
                {st.toUpperCase()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Live Candidates Currently Active on This Challenge */}
      {activeSessions.length > 0 && (
        <div className="rounded-3xl p-5 bg-emerald-500/10 border border-emerald-500/30 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
            <Radio className="w-4 h-4 animate-pulse" />
            Live Candidates Solving Right Now ({activeSessions.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeSessions.map((sess) => (
              <div key={sess._id} className="p-3.5 rounded-2xl bg-black/30 border border-white/10 text-xs flex items-center justify-between">
                <div>
                  <div className="font-bold text-white">{sess.candidateAlias}</div>
                  <div className="text-[11px] text-slate-400">
                    Channel: {sess.sourceChannel} · Auto-saves: {sess.telemetry?.autoSaveCount || 0}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-emerald-300 font-bold">
                    {Math.ceil((sess.timeRemainingSeconds || 0) / 60)}m left
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {sess.isPaused ? "Paused" : "Active"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Links & Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-card rounded-3xl p-6 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Link2 className="w-4 h-4 text-indigo-400" />
            Zero-Registration Candidate Links (`/c/:code`)
          </h2>

          <form onSubmit={createTrackingLink} className="flex flex-wrap gap-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Campaign label (e.g. LinkedIn Post)"
              className="flex-1 min-w-[160px] rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2 text-xs text-white"
            >
              <option value="linkedin">LinkedIn</option>
              <option value="direct_email">Direct Email</option>
              <option value="job_board">Job Board</option>
              <option value="referral">Referral</option>
              <option value="qr_event">QR / Event</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create Link
            </button>
          </form>

          <div className="space-y-2.5">
            {links.map((l) => (
              <div
                key={l._id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                  l.isActive ? "bg-white/4 border-white/8" : "bg-white/2 border-white/5 opacity-60"
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-white">{l.label}</div>
                  <div className="text-[11px] text-slate-400">
                    {l.sourceChannel} · {l.usedCount} session(s) started
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => toggleLinkActive(l)}
                    className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-[11px] font-semibold text-slate-200 cursor-pointer"
                  >
                    {l.isActive ? "Disable" : "Enable"}
                  </button>
                  <button
                    onClick={() => copyUrl(l.shortCode)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-mono text-white cursor-pointer"
                  >
                    {copied === l.shortCode ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    /c/{l.shortCode}
                  </button>
                  {l.isActive && (
                    <Link
                      to={`/c/${l.shortCode}`}
                      target="_blank"
                      className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 hover:bg-indigo-500/30"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-3xl p-6 space-y-3">
          <h2 className="text-base font-bold text-white">
            Challenge Sections ({challenge.sections?.length || 0})
          </h2>
          {(challenge.sections || []).map((s, idx) => (
            <div key={s._id || idx} className="p-3.5 rounded-2xl bg-white/4 border border-white/8">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  #{idx + 1} · {s.title}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                  {s.type}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-3">{s.instructions}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Live Anonymized Submissions */}
      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-base font-bold text-white mb-4">
          Live Anonymized Submissions ({submissions.length})
        </h2>
        {submissions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Share any `/c/:code` link above with candidates — submissions stream here live.
          </div>
        ) : (
          <div className="space-y-2.5">
            {submissions.map((sub) => (
              <Link
                key={sub._id}
                to={`/submissions/${sub._id}`}
                className="p-4 rounded-2xl bg-white/4 hover:bg-white/8 border border-white/8 flex items-center justify-between transition"
              >
                <div>
                  <div className="text-sm font-bold text-white">{sub.candidateAlias}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Time taken: {Math.max(1, Math.round((sub.timeTakenSeconds || 600) / 60))}m · Stage:{" "}
                    <strong className="text-slate-200 uppercase">{sub.pipelineStage}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {sub.status === "evaluating" ? (
                    <span className="text-xs font-bold text-indigo-300 animate-pulse">
                      ⚡ Dual-AI Evaluating...
                    </span>
                  ) : (
                    <RecommendationPill value={sub.finalRecommendation} />
                  )}
                  <ScoreGauge score={sub.finalScore} size={52} label="" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
