import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  Tooltip,
} from "recharts";
import { ArrowLeft, Trophy, Fingerprint } from "lucide-react";
import api from "../api/client.js";
import { DepartmentBadge, RecommendationPill, ScoreGauge } from "../components/ui/Primitives.jsx";

const SERIES_COLORS = ["#6366F1", "#EC4899", "#10B981", "#F59E0B"];

const DNA_AXES = [
  { key: "problemDecomposition", label: "Decomposition" },
  { key: "communicationClarity", label: "Clarity" },
  { key: "edgeCaseAwareness", label: "Edge Cases" },
  { key: "timePressurePerformance", label: "Time Pressure" },
  { key: "learningVelocity", label: "Learning Vel." },
  { key: "creativityScore", label: "Creativity" },
  { key: "technicalDepth", label: "Tech Depth" },
];

export default function CompareSubmissionsPage() {
  const [searchParams] = useSearchParams();
  const [compared, setCompared] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ids = (searchParams.get("ids") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (ids.length < 2) {
      setError("Select between 2 and 4 submissions from the Blind Submissions Queue.");
      setLoading(false);
      return;
    }

    api
      .post("/submissions/compare", { submissionIds: ids })
      .then((res) => setCompared(res.data.compared || []))
      .catch((err) => setError(err.response?.data?.message || "Comparison failed"))
      .finally(() => setLoading(false));
  }, [searchParams]);

  if (loading) {
    return <div className="py-20 text-center text-sm text-slate-400">Building blind comparison matrix...</div>;
  }

  if (error) {
    return (
      <div className="glass-card rounded-3xl p-10 text-center space-y-4">
        <div className="text-sm text-rose-300">{error}</div>
        <Link to="/submissions" className="inline-block px-4 py-2 rounded-xl bg-indigo-500 text-xs font-bold text-white">
          Return to Blind Submissions
        </Link>
      </div>
    );
  }

  const radarData = DNA_AXES.map((ax) => {
    const point = { axis: ax.label };
    compared.forEach((item) => {
      point[item.submission.candidateAlias] = item.skillDna?.[ax.key] || 0;
    });
    return point;
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/submissions"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Blind Queue
        </Link>
      </div>

      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Side-by-Side Blind Candidate & Skill DNA Comparison
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Objective comparison of anonymized work samples ranked by Dual-AI Consensus & 7-axis cognitive fingerprints.
        </p>
      </div>

      {/* Overlaid Multi-Candidate Skill DNA Radar */}
      <div className="glass-card rounded-3xl p-6">
        <h2 className="text-sm font-bold text-white mb-2 flex items-center gap-2">
          <Fingerprint className="w-4 h-4 text-pink-400" />
          Overlaid 7-Axis Skill DNA Fingerprint Matrix
        </h2>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(255,255,255,0.1)" />
              <PolarAngleAxis dataKey="axis" tick={{ fill: "#CBD5E1", fontSize: 11 }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: "#64748B", fontSize: 10 }} />
              {compared.map((item, idx) => (
                <Radar
                  key={item.submission._id}
                  name={item.submission.candidateAlias}
                  dataKey={item.submission.candidateAlias}
                  stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  fillOpacity={0.22}
                />
              ))}
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1A1E2E",
                  borderColor: "rgba(255,255,255,0.12)",
                  borderRadius: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Side-by-Side Candidate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {compared.map((item, idx) => {
          const { submission, consensus, skillDna } = item;
          const isTop = idx === 0;
          return (
            <div
              key={submission._id}
              className={`glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 border ${
                isTop ? "border-emerald-400/60 shadow-xl shadow-emerald-500/10" : "border-white/10"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <DepartmentBadge departmentType={submission.departmentType} />
                  {isTop && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                      <Trophy className="w-3 h-3" /> Top Match
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-lg font-extrabold text-white">{submission.candidateAlias}</div>
                    <div className="text-[11px] text-slate-400 truncate max-w-[150px]">
                      {submission.challenge?.title || "Work Sample"}
                    </div>
                  </div>
                  <ScoreGauge
                    score={submission.finalScore}
                    size={62}
                    label=""
                    color={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <RecommendationPill value={submission.finalRecommendation} />
                  <span className="text-slate-400">
                    {Math.max(1, Math.round((submission.timeTakenSeconds || 600) / 60))}m solve
                  </span>
                </div>

                {consensus && (
                  <div className="p-3 rounded-2xl bg-white/4 border border-white/8 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Google Gemini</span>
                      <strong className="text-indigo-300">{consensus.geminiScore}/100</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Anthropic Claude</span>
                      <strong className="text-amber-300">{consensus.claudeScore}/100</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Inter-AI Delta</span>
                      <strong className="text-white">Δ {consensus.disagreementDelta} pts</strong>
                    </div>
                  </div>
                )}

                {skillDna && (
                  <div className="p-3 rounded-2xl bg-pink-500/10 border border-pink-500/25 text-xs space-y-1">
                    <div className="font-bold text-pink-200">{skillDna.archetype}</div>
                    <div className="text-emerald-300 font-semibold">
                      Predictive Team Fit: {skillDna.predictiveTeamFit?.compatibilityScore ?? 85}%
                    </div>
                  </div>
                )}
              </div>

              <Link
                to={`/submissions/${submission._id}`}
                className="w-full py-2 rounded-xl bg-white/8 hover:bg-white/14 text-center text-xs font-bold text-white transition"
              >
                Open Full Blind Review →
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
