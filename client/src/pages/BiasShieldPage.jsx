import { useEffect, useState } from "react";
import { ShieldCheck, Search, CheckCircle2, AlertTriangle } from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";
import { ScoreGauge } from "../components/ui/Primitives.jsx";

export default function BiasShieldPage() {
  const { activeDepartment, challengesVersion, submissionsVersion, biasVersion } = useAppStore();
  const [audit, setAudit] = useState(null);
  const [sampleText, setSampleText] = useState("");
  const [scanResult, setScanResult] = useState(null);

  useEffect(() => {
    api.get(`/analytics/bias-shield?department=${activeDepartment}`).then((res) => setAudit(res.data.audit));
  }, [activeDepartment, challengesVersion, submissionsVersion, biasVersion]);

  const handleScan = async (e) => {
    e.preventDefault();
    const res = await api.post("/challenges/scan-bias", { text: sampleText, saveReport: true });
    setScanResult(res.data);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
          <ShieldCheck className="w-7 h-7 text-cyan-400" />
          Bias Shield & EEOC Fairness Engine
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Proactive linguistic bias elimination, 100% blind submission anonymization, and EEOC 4/5ths adverse-impact monitoring.
        </p>
      </div>

      {audit && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass-card rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-semibold">Challenge Inclusivity</div>
              <div className="text-lg font-bold text-white mt-1">Linguistic Audit</div>
              <div className="text-xs text-slate-400 mt-0.5">Active challenge prompts</div>
            </div>
            <ScoreGauge score={audit.inclusivityScore} size={74} label="" color="#06B6D4" />
          </div>

          <div className="glass-card rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-semibold">EEOC 4/5ths Adverse Impact</div>
              <div className="text-2xl font-extrabold text-emerald-300 mt-1">
                {audit.adverseImpactRatio} Ratio
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {audit.passesFourFifthsRule ? "✅ Passes ≥ 0.80 EEOC threshold" : "⚠️ Below 0.80 threshold"}
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 font-semibold">Anonymizer Coverage</div>
              <div className="text-2xl font-extrabold text-indigo-300 mt-1">
                {audit.blindEvaluationCoverage}% Blind
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                Names, schools & employers stripped
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Live Language Bias Scanner */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-white">Live Bias Shield Prompt & JD Scanner</h2>
          <p className="text-xs text-slate-400">
            Paste any challenge prompt or job description to flag gendered, ageist, credentialist, cultural, or ableist markers.
          </p>
        </div>

        <form onSubmit={handleScan} className="space-y-3">
          <textarea
            required
            rows={3}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
            placeholder="Paste a challenge prompt, rubric instruction, or job description to scan for biased phrasing..."
            className="w-full rounded-2xl bg-white/5 border border-white/10 p-3.5 text-sm text-white focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Run Bias Shield Scan
          </button>
        </form>

        {scanResult && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-white/4 border border-white/10">
              <span className="text-xs font-bold text-white">{scanResult.summary}</span>
              <span className="text-sm font-extrabold text-cyan-300">
                Inclusivity Score: {scanResult.inclusivityScore}/100
              </span>
            </div>

            {scanResult.flaggedPhrases.length === 0 ? (
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Zero exclusionary phrases found! Ready for fair candidate distribution.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {scanResult.flaggedPhrases.map((fp, i) => (
                  <div key={i} className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-200 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> "{fp.term}"
                      </span>
                      <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-bold">
                        {fp.category}
                      </span>
                    </div>
                    <div className="text-emerald-300 font-medium">
                      Suggested replacement: "{fp.replacement}"
                    </div>
                    <div className="text-slate-300 text-[11px]">{fp.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compliance Recommendations */}
      {audit?.recommendations && (
        <div className="glass-card rounded-3xl p-6">
          <h2 className="text-sm font-bold text-white mb-3">Fairness & Compliance Audit Trail</h2>
          <ul className="space-y-2 text-xs text-slate-300">
            {audit.recommendations.map((rec, i) => (
              <li key={i} className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                {rec}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
