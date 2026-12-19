import { useState } from "react";
import { Send, Users } from "lucide-react";
import api from "../../api/client.js";

export function SimulationChatSandbox({ section, sessionToken, payload = {}, onChange }) {
  const personas = section?.config?.personas || [
    { name: "Alex Chen", role: "Engineering Lead", avatar: "AC", stance: "Pragmatic on scope & latency" },
    { name: "Claire Sterling", role: "Executive Stakeholder", avatar: "CS", stance: "Focused on commercial deadline" },
  ];

  const [transcript, setTranscript] = useState(
    payload.transcript || [
      {
        sender: "ai_persona",
        name: personas[0].name,
        role: personas[0].role,
        avatar: personas[0].avatar || "AI",
        text: `Thanks for joining "${section?.config?.scenarioTitle || section?.title}". ${personas[0].stance || "We have conflicting constraints today."} What is your opening recommendation?`,
      },
    ]
  );
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const sendTurn = async () => {
    if (!message.trim() || sending) return;
    const candidateTurn = {
      sender: "candidate",
      name: "You (Candidate)",
      role: "Candidate",
      text: message.trim(),
    };
    const nextHistory = [...transcript, candidateTurn];
    setTranscript(nextHistory);
    setMessage("");
    setSending(true);

    let updatedHistory = nextHistory;
    try {
      if (sessionToken) {
        const res = await api.post(`/portal/session/${sessionToken}/simulate`, {
          sectionId: section._id,
          history: nextHistory,
          candidateMessage: candidateTurn.text,
        });
        if (res.data?.reply) {
          updatedHistory = [...nextHistory, res.data.reply];
          setTranscript(updatedHistory);
        }
      }
    } catch {
      // Offline fallback persona response
      const fallbackPersona = personas[nextHistory.length % personas.length];
      updatedHistory = [
        ...nextHistory,
        {
          sender: "ai_persona",
          name: fallbackPersona.name,
          role: fallbackPersona.role,
          avatar: fallbackPersona.avatar || "AI",
          text: "Understood — how do we measure success and mitigate downside risk if that assumption slips?",
        },
      ];
      setTranscript(updatedHistory);
    } finally {
      setSending(false);
      const formatted = updatedHistory
        .map((m) => `${m.name} (${m.role}): ${m.text}`)
        .join("\n");
      onChange(formatted, { transcript: updatedHistory });
    }
  };

  return (
    <div className="space-y-3">
      {/* Active AI Coworker Personas */}
      <div className="flex flex-wrap items-center gap-2 bg-[#161A26] p-3 rounded-xl border border-white/10">
        <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 mr-2">
          <Users className="w-4 h-4" />
          Simulated Room Stakeholders:
        </span>
        {personas.map((p) => (
          <span
            key={p.name}
            className="text-[11px] px-2.5 py-1 rounded-full bg-white/6 border border-white/10 text-slate-200"
            title={p.stance}
          >
            <strong>{p.name}</strong> · {p.role}
          </span>
        ))}
      </div>

      {/* Chat Stream */}
      <div className="h-80 overflow-y-auto rounded-2xl bg-[#10131E] border border-white/10 p-4 space-y-3">
        {transcript.map((turn, idx) => {
          const isCandidate = turn.sender === "candidate";
          return (
            <div
              key={idx}
              className={`flex ${isCandidate ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  isCandidate
                    ? "bg-indigo-500 text-white"
                    : "bg-white/7 border border-white/10 text-slate-100"
                }`}
              >
                <div className="font-bold text-[11px] opacity-80 mb-1">
                  {turn.name} · {turn.role}
                </div>
                <div>{turn.text}</div>
              </div>
            </div>
          );
        })}
        {sending && (
          <div className="text-xs text-slate-400 italic">Stakeholder is typing...</div>
        )}
      </div>

      {/* Input */}
      <div className="flex items-center gap-2">
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), sendTurn())}
          placeholder="Respond to stakeholders — negotiate scope, address objections, or propose trade-offs..."
          className="flex-1 rounded-xl bg-white/5 border border-white/12 px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={sendTurn}
          disabled={sending}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          Send
        </button>
      </div>
    </div>
  );
}
