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
import { getDepartmentConfig } from "@codehire/shared";
import { DepartmentIcon } from "./DepartmentIcon.jsx";

export function ScoreGauge({ score = 0, size = 84, label = "Score", color = "#6366F1" }) {
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(score) || 0));
  const offset = circumference - (clamped / 100) * circumference;

  const tone =
    clamped >= 80 ? "#10B981" : clamped >= 62 ? color : clamped >= 45 ? "#F59E0B" : "#EF4444";

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke={tone}
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold text-white leading-none">{clamped}</span>
          <span className="text-[10px] text-slate-400">/100</span>
        </div>
      </div>
      {label && <span className="text-xs font-medium text-slate-400">{label}</span>}
    </div>
  );
}

export function DepartmentBadge({ departmentType, size = "sm" }) {
  const cfg = getDepartmentConfig(departmentType);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium border ${
        size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm"
      }`}
      style={{
        backgroundColor: `${cfg.color}18`,
        borderColor: `${cfg.color}45`,
        color: cfg.color,
      }}
    >
      <DepartmentIcon iconName={cfg.icon} className="w-3.5 h-3.5" />
      {cfg.shortName}
    </span>
  );
}

export function RecommendationPill({ value }) {
  const styles = {
    strong_yes: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
    yes: "bg-teal-500/15 text-teal-300 border-teal-500/35",
    maybe: "bg-amber-500/15 text-amber-300 border-amber-500/35",
    no: "bg-orange-500/15 text-orange-300 border-orange-500/35",
    strong_no: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    pending: "bg-slate-500/15 text-slate-300 border-slate-500/35",
  };
  const label = String(value || "pending")
    .replace("_", " ")
    .toUpperCase();
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styles[value] || styles.pending
      }`}
    >
      {label}
    </span>
  );
}

export function SkillRadarChart({ skillDna, teamBenchmark, accentColor = "#6366F1" }) {
  if (!skillDna) return null;

  const data = [
    { axis: "Decomposition", candidate: skillDna.problemDecomposition, team: teamBenchmark?.problemDecomposition ?? 78 },
    { axis: "Clarity", candidate: skillDna.communicationClarity, team: teamBenchmark?.communicationClarity ?? 80 },
    { axis: "Edge Cases", candidate: skillDna.edgeCaseAwareness, team: teamBenchmark?.edgeCaseAwareness ?? 76 },
    { axis: "Time Pressure", candidate: skillDna.timePressurePerformance, team: teamBenchmark?.timePressurePerformance ?? 74 },
    { axis: "Learning Vel.", candidate: skillDna.learningVelocity, team: teamBenchmark?.learningVelocity ?? 82 },
    { axis: "Creativity", candidate: skillDna.creativityScore, team: teamBenchmark?.creativityScore ?? 75 },
    { axis: "Tech Depth", candidate: skillDna.technicalDepth, team: teamBenchmark?.technicalDepth ?? 80 },
  ];

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data}>
          <PolarGrid stroke="rgba(255,255,255,0.1)" />
          <PolarAngleAxis dataKey="axis" tick={{ fill: "#CBD5E1", fontSize: 11 }} />
          <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: "#64748B", fontSize: 10 }} />
          <Radar
            name="Candidate DNA"
            dataKey="candidate"
            stroke={accentColor}
            fill={accentColor}
            fillOpacity={0.35}
          />
          {teamBenchmark && (
            <Radar
              name="Team Baseline"
              dataKey="team"
              stroke="#10B981"
              fill="#10B981"
              fillOpacity={0.12}
            />
          )}
          <Tooltip
            contentStyle={{
              backgroundColor: "#1B1F2E",
              borderColor: "rgba(255,255,255,0.12)",
              borderRadius: "10px",
              color: "#fff",
            }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
