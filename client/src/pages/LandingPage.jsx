import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Zap,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Fingerprint,
  BrainCircuit,
  EyeOff,
  Users,
  CheckCircle2,
  KeyRound,
} from "lucide-react";
import { DEPARTMENT_LIST } from "@codehire/shared";
import { DepartmentIcon } from "../components/ui/DepartmentIcon.jsx";
import { useAppStore } from "../store/useAppStore.js";

const PRICING_TIERS = [
  {
    name: "Starter",
    price: "Free",
    subtitle: "Small teams (≤ 5 users)",
    features: ["10 challenges / month", "1 department", "Zero-registration candidate links", "Single-AI evaluation"],
  },
  {
    name: "Growth",
    price: "$99/mo",
    subtitle: "Growing companies",
    features: ["100 challenges / month", "5 departments", "Dual-AI Consensus (Gemini + Claude)", "Code Time Machine replay"],
  },
  {
    name: "Business",
    price: "$299/mo",
    highlighted: true,
    subtitle: "Mid-market organizations",
    features: ["Unlimited challenges", "All 15 departments & studios", "Skill DNA + Predictive Team Fit", "Bias Shield & EEOC Fairness Reports"],
  },
  {
    name: "Enterprise",
    price: "Custom",
    subtitle: "Global organizations",
    features: ["White-label custom domain", "Shadow Assessment AI simulations", "Greenhouse / Workday / Slack sync", "SOC2 Audit trail & GDPR erasure"],
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAppStore();
  const [selectedDept, setSelectedDept] = useState(DEPARTMENT_LIST[0]);
  const [challengeCode, setChallengeCode] = useState("");

  const handleOpenCandidateCode = (e) => {
    e.preventDefault();
    const cleaned = challengeCode.trim().replace(/^.*\/c\//, "");
    if (!cleaned) return;
    navigate(`/c/${cleaned}`);
  };

  return (
    <div className="min-h-screen bg-[#131620] text-slate-100">
      <header className="border-b border-white/8 bg-[#131620]/85 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <Zap className="w-5 h-5 text-white fill-white" />
            </div>
            <span className="font-extrabold text-lg tracking-tight text-white">CodeHire</span>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold text-white transition"
              >
                Open Workspace →
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-14 px-6">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[380px] bg-indigo-500/20 blur-[140px] rounded-full pointer-events-none" />
        <div className="max-w-5xl mx-auto text-center relative">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-indigo-300 mb-6">
            <Sparkles className="w-3.5 h-3.5" />
            Judge the work, not the resume · Real-Time Hiring Intelligence
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
            Send a link. Get proof.{" "}
            <span className="bg-gradient-to-r from-indigo-400 via-pink-400 to-emerald-400 bg-clip-text text-transparent">
              Hire the best.
            </span>
          </h1>

          <p className="mt-6 text-lg text-slate-300 max-w-3xl mx-auto leading-relaxed">
            Replace resume inflation and biased interviews across all <strong>15 departments</strong>.
            Candidates complete real work samples via a single link with zero account signup —
            blindly anonymized and evaluated in real time by <strong>Gemini + Claude Dual-AI Consensus</strong>.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={user ? "/dashboard" : "/signup"}
              className="px-6 py-3.5 rounded-2xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold shadow-xl shadow-indigo-500/25 inline-flex items-center gap-2 transition"
            >
              {user ? "Go to Workspace" : "Create Organization Workspace"}
              <ArrowRight className="w-4 h-4" />
            </Link>
            {!user && (
              <Link
                to="/login"
                className="px-6 py-3.5 rounded-2xl bg-white/6 hover:bg-white/12 border border-white/12 text-white font-semibold transition"
              >
                Sign In to Existing Org
              </Link>
            )}
          </div>

          {/* Candidate Invite Code Entry */}
          <form
            onSubmit={handleOpenCandidateCode}
            className="mt-10 max-w-md mx-auto glass-card rounded-2xl p-2 flex items-center gap-2"
          >
            <KeyRound className="w-4 h-4 text-indigo-400 ml-2.5 shrink-0" />
            <input
              value={challengeCode}
              onChange={(e) => setChallengeCode(e.target.value)}
              placeholder="Received a candidate challenge code or /c/ link?"
              className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none py-2"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-bold text-white cursor-pointer shrink-0"
            >
              Start Challenge →
            </button>
          </form>
        </div>
      </section>

      {/* Core Platform Capabilities */}
      <section className="max-w-7xl mx-auto px-6 py-12">
        <h2 className="text-2xl sm:text-3xl font-bold text-white text-center mb-10">
          Real-Time Blind Hiring Architecture
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              icon: BrainCircuit,
              color: "#6366F1",
              title: "Dual-AI Consensus (Gemini + Claude)",
              desc: "Independent parallel grading with confidence weighting. Score gaps ≥ 15% automatically escalate in real time for human calibration.",
            },
            {
              icon: Fingerprint,
              color: "#EC4899",
              title: "7-Axis Skill DNA & Predictive Team Fit",
              desc: "Maps how candidates decompose problems, handle edge cases, and collaborate — enriched anonymously across submissions.",
            },
            {
              icon: Users,
              color: "#F59E0B",
              title: "Shadow Assessment AI Team Sims",
              desc: "Candidates enter live Product War Rooms, Sales Prospect Gyms, and Sev-1 Incident Rooms with multi-persona AI coworkers.",
            },
            {
              icon: EyeOff,
              color: "#10B981",
              title: "Candidate Anonymity Engine",
              desc: "Automatically strips names, pronouns, universities, and employer prestige markers while normalizing code formatting.",
            },
            {
              icon: ShieldCheck,
              color: "#06B6D4",
              title: "Bias Shield & EEOC 4/5ths Audits",
              desc: "Scans prompts for gendered/ageist phrasing and tracks live pipeline pass-rate equity across sourcing channels.",
            },
            {
              icon: Sparkles,
              color: "#A855F7",
              title: "Challenge Forge & Code Time Machine",
              desc: "Generate calibrated multi-section challenges from plain English and replay every candidate coding keystroke at 1x–10x speed.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="glass-card rounded-2xl p-6">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                  style={{ backgroundColor: `${feat.color}22`, color: feat.color }}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white">{feat.title}</h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive 15-Department Explorer */}
      <section className="max-w-7xl mx-auto px-6 py-14">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            Tailored Challenge Studios for All 15 Departments
          </h2>
          <p className="text-sm text-slate-400 mt-2">
            Select any department to inspect its specialized challenge formats, evaluation rubric, and studio engine.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-8">
          {DEPARTMENT_LIST.map((dept) => {
            const active = selectedDept.id === dept.id;
            return (
              <button
                key={dept.id}
                onClick={() => setSelectedDept(dept)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  active ? "text-white shadow-lg" : "bg-white/4 text-slate-300 border-white/10 hover:bg-white/8"
                }`}
                style={
                  active
                    ? { backgroundColor: `${dept.color}28`, borderColor: dept.color, color: "#fff" }
                    : undefined
                }
              >
                <DepartmentIcon iconName={dept.icon} className="w-3.5 h-3.5" style={{ color: dept.color }} />
                {dept.name}
              </button>
            );
          })}
        </div>

        <div
          className="glass-card rounded-3xl p-7 border"
          style={{ borderColor: `${selectedDept.color}45` }}
        >
          <div className="flex flex-col lg:flex-row justify-between gap-6">
            <div className="lg:w-5/12">
              <div
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
                style={{ color: selectedDept.color }}
              >
                Department #{selectedDept.number}
              </div>
              <h3 className="text-2xl font-bold text-white mt-1">{selectedDept.name}</h3>
              <p className="text-sm text-slate-300 mt-2">{selectedDept.tagline}</p>

              <div className="mt-5 p-4 rounded-2xl bg-black/25 border border-white/8">
                <div
                  className="text-xs font-bold uppercase tracking-wider"
                  style={{ color: selectedDept.color }}
                >
                  Department Studio Engine
                </div>
                <div className="text-base font-bold text-white mt-1">
                  {selectedDept.uniqueFeature?.name}
                </div>
                <p className="text-xs text-slate-300 mt-1">{selectedDept.uniqueFeature?.description}</p>
              </div>

              <Link
                to={`/signup?dept=${selectedDept.id}`}
                className="inline-block mt-5 px-5 py-2.5 rounded-xl text-xs font-bold text-white transition hover:opacity-90"
                style={{ backgroundColor: selectedDept.color }}
              >
                Hire for {selectedDept.shortName} →
              </Link>
            </div>

            <div className="lg:w-7/12 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {selectedDept.challengeTypes.map((ct) => (
                <div key={ct.id} className="p-3.5 rounded-2xl bg-white/4 border border-white/8">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{ct.label}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white/8 text-slate-300 font-mono">
                      {ct.renderer}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{ct.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="max-w-7xl mx-auto px-6 py-14">
        <h2 className="text-2xl sm:text-3xl font-bold text-white text-center mb-10">
          Plans Built for High-Signal Hiring
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {PRICING_TIERS.map((tier) => (
            <div
              key={tier.name}
              className={`rounded-3xl p-6 flex flex-col justify-between ${
                tier.highlighted
                  ? "bg-indigo-500/15 border-2 border-indigo-400 shadow-xl shadow-indigo-500/15"
                  : "glass-card"
              }`}
            >
              <div>
                <div className="text-sm font-bold text-white">{tier.name}</div>
                <div className="text-3xl font-extrabold text-white mt-2">{tier.price}</div>
                <div className="text-xs text-slate-400 mt-1">{tier.subtitle}</div>
                <ul className="mt-5 space-y-2.5">
                  {tier.features.map((f) => (
                    <li key={f} className="text-xs text-slate-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to="/signup"
                className={`mt-6 py-2.5 rounded-xl text-center text-xs font-bold transition ${
                  tier.highlighted
                    ? "bg-indigo-500 hover:bg-indigo-400 text-white"
                    : "bg-white/8 hover:bg-white/14 text-white"
                }`}
              >
                Get Started
              </Link>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/8 py-8 px-6 text-center text-xs text-slate-500">
        CodeHire · Enterprise AI-Powered Hiring Intelligence Platform · "Judge the work, not the resume."
      </footer>
    </div>
  );
}
