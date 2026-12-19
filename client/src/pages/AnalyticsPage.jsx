import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
} from "recharts";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

export default function AnalyticsPage() {
  const { activeDepartment, challengesVersion, submissionsVersion } = useAppStore();
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get(`/analytics/overview?department=${activeDepartment}`).then((res) => setData(res.data));
  }, [activeDepartment, challengesVersion, submissionsVersion]);

  if (!data) {
    return <div className="py-16 text-center text-sm text-slate-400">Loading Talent Intelligence...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">
          Hiring Analytics & Talent Pool Intelligence
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Zero-auth conversion funnel, Gemini vs. Claude inter-model calibration, and aggregate 7-axis Skill DNA benchmarks.
        </p>
      </div>

      {/* Charts Row 1: Funnel + Gemini vs Claude */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-4">Zero-Registration Conversion Funnel</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.funnel}>
                <XAxis dataKey="stage" tick={{ fill: "#94A3B8", fontSize: 11 }} />
                <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1A1E2E", borderColor: "rgba(255,255,255,0.1)", borderRadius: 12 }}
                />
                <Bar dataKey="count" fill="#6366F1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-4">
            Dual-AI Calibration (Gemini vs. Claude Scores)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.aiComparisonSeries}>
                <XAxis dataKey="label" tick={{ fill: "#94A3B8", fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: "#94A3B8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1A1E2E", borderColor: "rgba(255,255,255,0.1)", borderRadius: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="gemini" name="Gemini" stroke="#6366F1" strokeWidth={2.5} />
                <Line type="monotone" dataKey="claude" name="Claude" stroke="#F59E0B" strokeWidth={2.5} />
                <Line type="monotone" dataKey="consensus" name="Consensus" stroke="#10B981" strokeWidth={2} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Aggregate Talent Pool Skill DNA + Market Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-2">
            Aggregate Talent Pool Skill DNA Profile
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data.talentPoolDna}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="axis" tick={{ fill: "#CBD5E1", fontSize: 11 }} />
                <Radar dataKey="avgScore" name="Pipeline Avg" stroke="#EC4899" fill="#EC4899" fillOpacity={0.35} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1A1E2E", borderColor: "rgba(255,255,255,0.1)", borderRadius: 12 }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 glass-card rounded-3xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-white mb-3">
              📊 Automated Talent Pool Market Insights
            </h2>
            <div className="space-y-3">
              {(data.talentPoolInsights || []).map((txt, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-white/4 border border-white/8 text-xs text-slate-200 leading-relaxed">
                  {txt}
                </div>
              ))}
            </div>
          </div>

          {data.sourceEffectiveness?.length > 0 && (
            <div className="mt-5 pt-4 border-t border-white/8">
              <div className="text-xs font-bold text-slate-300 mb-2">Sourcing Channel Quality</div>
              <div className="grid grid-cols-2 gap-2">
                {data.sourceEffectiveness.map((s) => (
                  <div key={s.source} className="p-2.5 rounded-xl bg-white/4 text-xs flex justify-between">
                    <span className="capitalize text-slate-300">{s.source}</span>
                    <strong className="text-emerald-300">Avg {s.avgScore}/100</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
