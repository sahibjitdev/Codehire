import { useState } from "react";
import { Megaphone, TrendingUp } from "lucide-react";

const CHANNELS = [
  { id: "linkedin", label: "LinkedIn Account-Based Ads", cpm: 38, baseCtr: 0.014, convRate: 0.065 },
  { id: "search", label: "High-Intent Search (SEM)", cpm: 52, baseCtr: 0.038, convRate: 0.085 },
  { id: "creators", label: "B2B Newsletter & Podcast Creators", cpm: 26, baseCtr: 0.022, convRate: 0.055 },
  { id: "webinar", label: "Product-Led Live Workshop", cpm: 19, baseCtr: 0.029, convRate: 0.095 },
];

export function CampaignSimulatorSandbox({ section, payload = {}, onChange }) {
  const totalBudget = section?.config?.totalBudget || 50000;
  const [allocations, setAllocations] = useState(
    payload.allocations || {
      linkedin: 15000,
      search: 15000,
      creators: 10000,
      webinar: 10000,
    }
  );
  const [headline, setHeadline] = useState(payload.headline || "");
  const [cta, setCta] = useState(payload.cta || "");
  const [strategyNotes, setStrategyNotes] = useState(payload.strategyNotes || "");

  const computeSimulation = (alloc, head, ctaText) => {
    const allocatedSum = Object.values(alloc).reduce((a, b) => a + Number(b || 0), 0);
    // Copy persuasiveness multiplier based on specificity & action verbs
    const copyLift =
      1 +
      (head.length >= 25 ? 0.12 : 0) +
      (/\d+%|\d+x|zero|proof|minutes/i.test(head) ? 0.14 : 0) +
      (ctaText.length >= 8 ? 0.08 : 0);

    let impressions = 0;
    let clicks = 0;
    let qualifiedConversions = 0;

    for (const ch of CHANNELS) {
      const spend = Number(alloc[ch.id] || 0);
      const imp = (spend / ch.cpm) * 1000;
      const clk = imp * ch.baseCtr * copyLift;
      const conv = clk * ch.convRate;
      impressions += imp;
      clicks += clk;
      qualifiedConversions += conv;
    }

    const leads = Math.max(1, Math.round(qualifiedConversions));
    const cac = Math.round(allocatedSum / leads);
    const pipelineValue = leads * 1250;
    const roas = allocatedSum > 0 ? Number((pipelineValue / allocatedSum).toFixed(2)) : 0;

    return {
      allocatedSum,
      impressions: Math.round(impressions),
      clicks: Math.round(clicks),
      leads,
      cac,
      roas,
    };
  };

  const sim = computeSimulation(allocations, headline, cta);

  const sync = (nextAlloc, nextHead, nextCta, nextNotes) => {
    const metrics = computeSimulation(nextAlloc, nextHead, nextCta);
    const summary = `Campaign Budget Allocated: $${metrics.allocatedSum} / $${totalBudget}
Primary Headline: "${nextHead}" | CTA: "${nextCta}"
Simulated Outcomes: ${metrics.impressions.toLocaleString()} impressions, ${metrics.leads} SQLs, Blended CAC $${metrics.cac}, Pipeline ROAS ${metrics.roas}x.
Strategy & Attribution Rationale:\n${nextNotes}`;

    onChange(summary, {
      allocations: nextAlloc,
      headline: nextHead,
      cta: nextCta,
      strategyNotes: nextNotes,
      simulatedMetrics: metrics,
    });
  };

  return (
    <div className="space-y-4">
      {/* Live Market Simulation Telemetry Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Budget Used", val: `$${sim.allocatedSum.toLocaleString()} / $${totalBudget.toLocaleString()}`, ok: sim.allocatedSum <= totalBudget },
          { label: "Simulated Reach", val: `${sim.impressions.toLocaleString()} imp`, ok: true },
          { label: "Blended CAC", val: `$${sim.cac}`, ok: sim.cac <= (section?.config?.targetCac || 320) },
          { label: "Pipeline ROAS", val: `${sim.roas}x`, ok: sim.roas >= (section?.config?.targetRoas || 3.5) },
        ].map((m) => (
          <div key={m.label} className="p-3 rounded-2xl bg-[#151927] border border-white/10">
            <div className="text-[11px] text-slate-400">{m.label}</div>
            <div className={`text-base font-extrabold mt-0.5 ${m.ok ? "text-emerald-300" : "text-rose-400"}`}>
              {m.val}
            </div>
          </div>
        ))}
      </div>

      {/* Channel Sliders */}
      <div className="rounded-2xl bg-[#131724] border border-white/10 p-4 space-y-3">
        <div className="text-xs font-bold text-white flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-rose-400" />
          Channel Budget Allocation
        </div>
        {CHANNELS.map((ch) => (
          <div key={ch.id} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-slate-200">{ch.label}</span>
              <span className="font-mono text-white">${Number(allocations[ch.id] || 0).toLocaleString()}</span>
            </div>
            <input
              type="range"
              min={0}
              max={totalBudget}
              step={2500}
              value={allocations[ch.id] || 0}
              onChange={(e) => {
                const next = { ...allocations, [ch.id]: Number(e.target.value) };
                setAllocations(next);
                sync(next, headline, cta, strategyNotes);
              }}
              className="w-full accent-rose-500 cursor-pointer"
            />
          </div>
        ))}
      </div>

      {/* Ad Copy & Positioning */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            <Megaphone className="w-3.5 h-3.5 inline mr-1 text-rose-400" />
            Primary Campaign Hook / Headline
          </label>
          <input
            value={headline}
            onChange={(e) => {
              setHeadline(e.target.value);
              sync(allocations, e.target.value, cta, strategyNotes);
            }}
            placeholder="e.g. Cut engineering mis-hires by 64% with zero-resume proof..."
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Call-to-Action (CTA)</label>
          <input
            value={cta}
            onChange={(e) => {
              setCta(e.target.value);
              sync(allocations, headline, e.target.value, strategyNotes);
            }}
            placeholder="e.g. Send Your First Challenge Link Free →"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">
          Channel Mix & Experiment Attribution Rationale
        </label>
        <textarea
          rows={3}
          value={strategyNotes}
          onChange={(e) => {
            setStrategyNotes(e.target.value);
            sync(allocations, headline, cta, e.target.value);
          }}
          placeholder="Explain why you weighted these channels for the ICP and how you will A/B test CAC payback..."
          className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white focus:outline-none focus:border-rose-400"
        />
      </div>
    </div>
  );
}
