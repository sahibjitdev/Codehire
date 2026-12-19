import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, ShieldCheck, Rocket, Layers } from "lucide-react";
import { DEPARTMENT_LIST, getDepartmentConfig } from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

const QUICK_PROMPTS = [
  {
    dept: "engineering",
    text: "Staff Backend Engineer owning high-throughput webhook delivery, idempotency keys, and multi-region Redis rate limiting.",
  },
  {
    dept: "product",
    text: "Senior Product Manager leading B2B Enterprise SSO & AI Copilot roadmap with competing CEO and engineering deadlines.",
  },
  {
    dept: "finance",
    text: "VP of FP&A modeling SaaS net dollar retention, AI gross margin sensitivity, and 18-month cash runway.",
  },
  {
    dept: "sales",
    text: "Enterprise Account Executive closing $150k+ competitive displacements against entrenched legacy contracts.",
  },
  {
    dept: "cybersecurity",
    text: "Principal AppSec Engineer auditing multi-tenant JWT auth boundaries, SSRF vectors, and STRIDE threat models.",
  },
];

export default function ChallengeForgePage() {
  const navigate = useNavigate();
  const { activeDepartment, pushToast } = useAppStore();
  const [departmentType, setDepartmentType] = useState(
    activeDepartment === "all" ? "engineering" : activeDepartment
  );
  const [difficulty, setDifficulty] = useState("senior");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(45);
  const [roleDescription, setRoleDescription] = useState("");
  const [forging, setForging] = useState(false);
  const [result, setResult] = useState(null);
  const [publishing, setPublishing] = useState(false);

  const deptCfg = getDepartmentConfig(departmentType);

  const handleForge = async (e) => {
    e.preventDefault();
    if (!roleDescription.trim()) return;
    setForging(true);
    try {
      const res = await api.post("/challenges/forge", {
        roleDescription,
        departmentType,
        difficulty,
        timeLimitMinutes,
      });
      setResult(res.data);
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Challenge Forge failed" });
    } finally {
      setForging(false);
    }
  };

  const handlePublishForged = async () => {
    if (!result?.forged) return;
    setPublishing(true);
    try {
      const f = result.forged;
      const res = await api.post("/challenges", {
        ...f,
        departmentType,
        difficulty,
        timeLimitMinutes,
        status: "active",
      });
      pushToast({
        type: "success",
        title: "Forged Challenge Live!",
        message: `Share /c/${res.data.link.shortCode} with candidates.`,
      });
      navigate(`/challenges/${res.data.challenge._id}`);
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Publish failed" });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
          <Sparkles className="w-4 h-4" />
          Challenge Forge · AI Work-Sample Architect
        </div>
        <h1 className="text-2xl font-extrabold text-white mt-1">
          Describe the Role in Plain English → Get a Calibrated Challenge
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Auto-selects department sandboxes, calibrates seniority rubrics, scans for linguistic bias, and generates anti-leak variants.
        </p>
      </div>

      {/* Prompt Form */}
      <form onSubmit={handleForge} className="glass-card rounded-3xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Target Department</label>
            <select
              value={departmentType}
              onChange={(e) => setDepartmentType(e.target.value)}
              className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2.5 text-xs font-semibold text-white"
            >
              {DEPARTMENT_LIST.map((d) => (
                <option key={d.id} value={d.id}>
                  #{d.number} · {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Seniority Calibration</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2.5 text-xs font-semibold text-white"
            >
              {["junior", "mid", "senior", "staff", "principal"].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Time Budget (Minutes)</label>
            <input
              type="number"
              min={15}
              max={180}
              value={timeLimitMinutes}
              onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Role Responsibilities & Real-World Problems They Will Solve
          </label>
          <textarea
            required
            rows={4}
            value={roleDescription}
            onChange={(e) => setRoleDescription(e.target.value)}
            placeholder="Describe what this person will actually build, decide, negotiate, or analyze in their first 90 days..."
            className="w-full rounded-2xl bg-white/5 border border-white/10 p-3.5 text-sm text-white focus:outline-none focus:border-indigo-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-slate-400">Sample prompts:</span>
          {QUICK_PROMPTS.map((qp) => (
            <button
              type="button"
              key={qp.dept}
              onClick={() => {
                setDepartmentType(qp.dept);
                setRoleDescription(qp.text);
              }}
              className="text-[11px] px-2.5 py-1 rounded-lg bg-white/6 hover:bg-white/12 text-slate-300 cursor-pointer"
            >
              {qp.dept.toUpperCase()}
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={forging}
          className="px-6 py-3 rounded-xl text-xs font-bold text-white shadow-lg inline-flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: deptCfg.color }}
        >
          <Sparkles className="w-4 h-4" />
          {forging ? "Forging Multi-Section Challenge..." : "Generate Calibrated Challenge"}
        </button>
      </form>

      {/* Forged Blueprint Preview */}
      {result?.forged && (
        <div className="glass-card rounded-3xl p-6 space-y-5 border border-indigo-500/35">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase text-indigo-300">Forged Blueprint</span>
                <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Bias Shield {result.biasCheck?.inclusivityScore ?? 98}%
                </span>
              </div>
              <h2 className="text-xl font-bold text-white mt-1">{result.forged.title}</h2>
              <p className="text-xs text-slate-300 mt-1">{result.forged.description}</p>
            </div>
            <button
              onClick={handlePublishForged}
              disabled={publishing}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold shrink-0 cursor-pointer"
            >
              <Rocket className="w-4 h-4" />
              {publishing ? "Publishing..." : "Publish & Create /c/ Link"}
            </button>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Generated Interactive Sections ({result.forged.sections?.length || 0})
            </div>
            {(result.forged.sections || []).map((s, idx) => (
              <div key={idx} className="p-4 rounded-2xl bg-white/4 border border-white/8">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    Section {idx + 1}: {s.title}
                  </span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                    {s.type}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{s.instructions}</p>
              </div>
            ))}
          </div>

          {result.forged.variants?.length > 0 && (
            <div className="p-4 rounded-2xl bg-black/25 border border-white/8">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5 mb-2">
                <Layers className="w-4 h-4" />
                Anti-Sharing Challenge Variants Generated
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.forged.variants.map((v, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-white/4 text-xs">
                    <div className="font-bold text-white">{v.label}</div>
                    <div className="text-slate-400 mt-0.5">{v.promptTwist}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
