import { useEffect, useState } from "react";
import { Plug, CheckCircle2, Send } from "lucide-react";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

export default function IntegrationsPage() {
  const { integrationsVersion, pushToast } = useAppStore();
  const [integrations, setIntegrations] = useState([]);
  const [urls, setUrls] = useState({});
  const [testingProvider, setTestingProvider] = useState("");

  useEffect(() => {
    api.get("/analytics/integrations").then((res) => {
      const list = res.data.integrations || [];
      setIntegrations(list);
      setUrls((prev) => {
        const next = { ...prev };
        for (const item of list) {
          if (next[item.provider] === undefined) {
            next[item.provider] = item.webhookUrl || "";
          }
        }
        return next;
      });
    });
  }, [integrationsVersion]);

  const saveIntegration = async (item, nextConnected) => {
    try {
      const webhookUrl = (urls[item.provider] || "").trim();
      await api.put(`/analytics/integrations/${item.provider}`, {
        isConnected: nextConnected,
        webhookUrl,
      });
      pushToast({
        type: "success",
        title: `${item.label} ${nextConnected ? "Connected" : "Disconnected"}`,
      });
    } catch (err) {
      pushToast({
        type: "warning",
        title: err.response?.data?.message || "Failed to save integration",
      });
    }
  };

  const testWebhook = async (item) => {
    const webhookUrl = (urls[item.provider] || "").trim();
    if (!webhookUrl) {
      pushToast({ type: "warning", title: "Enter an http(s):// Webhook URL first" });
      return;
    }
    setTestingProvider(item.provider);
    try {
      const res = await api.post(`/analytics/integrations/${item.provider}/test`, {
        webhookUrl,
      });
      if (res.data.ok) {
        pushToast({
          type: "success",
          title: `Webhook Delivered (HTTP ${res.data.status})`,
          message: `Round-trip latency: ${res.data.latencyMs}ms`,
        });
      } else {
        pushToast({
          type: "warning",
          title: `Webhook Failed (${res.data.status || "Network Error"})`,
          message: res.data.error || "Endpoint returned non-2xx response",
        });
      }
    } catch (err) {
      pushToast({
        type: "warning",
        title: err.response?.data?.message || "Webhook test failed",
      });
    } finally {
      setTestingProvider("");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
          <Plug className="w-6 h-6 text-indigo-400" />
          Real-Time Outbound Webhook & Integration Hub
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Configure real HTTPS webhook endpoints to push `submission.created`, `evaluation.completed`, `evaluation.disagreement`, and `candidate.stage_changed` payloads live.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {integrations.map((item) => (
          <div
            key={item.provider}
            className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                  {item.category}
                </span>
                {item.isConnected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Active
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-white">{item.label}</h3>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Destination Webhook URL
                </label>
                <input
                  value={urls[item.provider] ?? ""}
                  onChange={(e) => setUrls({ ...urls, [item.provider]: e.target.value })}
                  placeholder="https://hooks.slack.com/... or https://..."
                  className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-indigo-400"
                />
              </div>

              {item.lastSyncedAt && (
                <div className="text-[11px] text-slate-500">
                  Last delivery: {new Date(item.lastSyncedAt).toLocaleTimeString()}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => saveIntegration(item, !item.isConnected)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  item.isConnected
                    ? "bg-white/8 hover:bg-rose-500/20 text-slate-200 hover:text-rose-200"
                    : "bg-indigo-500 hover:bg-indigo-400 text-white"
                }`}
              >
                {item.isConnected ? "Disconnect" : "Save & Connect"}
              </button>
              <button
                type="button"
                onClick={() => testWebhook(item)}
                disabled={testingProvider === item.provider}
                title="Send real HTTP POST ping"
                className="px-3 py-2 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {testingProvider === item.provider ? "..." : "Ping"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
