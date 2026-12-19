import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { io } from "socket.io-client";
import {
  Clock,
  Pause,
  Play,
  CheckCircle2,
  ShieldCheck,
  Save,
  EyeOff,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Send,
  Radio,
  Loader2,
} from "lucide-react";
import api from "../api/client.js";
import { SectionRenderer } from "../components/sandboxes/SectionRenderer.jsx";
import { DepartmentBadge } from "../components/ui/Primitives.jsx";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

function computeDeviceFingerprint() {
  const raw = [
    navigator.userAgent,
    navigator.language,
    screen?.width,
    screen?.height,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ].join("|");
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }
  return `fp_${Math.abs(hash).toString(16)}`;
}

export default function CandidatePortalPage() {
  const { code } = useParams();

  const [phase, setPhase] = useState("loading"); // loading | welcome | active | submitted | error
  const [error, setError] = useState("");
  const [portalData, setPortalData] = useState(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [notifyResults, setNotifyResults] = useState(true);

  const [sessionToken, setSessionToken] = useState("");
  const [candidateAlias, setCandidateAlias] = useState("");
  const [currentIdx, setCurrentIdx] = useState(0);
  const [responses, setResponses] = useState({});
  const [timeLeftSec, setTimeLeftSec] = useState(2700);
  const [isPaused, setIsPaused] = useState(false);
  const [lastSavedText, setLastSavedText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitReceipt, setSubmitReceipt] = useState(null);

  // Real-time evaluation streaming status after submit
  const [liveEvalStatus, setLiveEvalStatus] = useState({
    state: "evaluating",
    step: "Anonymizing work sample and verifying test suites...",
    archetype: "",
  });
  const [livePortalNotice, setLivePortalNotice] = useState("");

  const socketRef = useRef(null);
  const submitRef = useRef(null);
  const sessionStartRef = useRef(Date.now());
  const keystrokeTimelineRef = useRef([]);
  const telemetryRef = useRef({
    tabSwitches: 0,
    pasteCount: 0,
    copyCount: 0,
    keystrokes: 0,
    pauseCount: 0,
  });

  // 1. Load challenge & white-label branding
  useEffect(() => {
    api
      .get(`/portal/${code}`)
      .then((res) => {
        setPortalData(res.data);
        const initial = {};
        for (const sec of res.data.challenge.sections || []) {
          initial[sec._id] = {
            sectionId: sec._id,
            sectionTitle: sec.title,
            sectionType: sec.type,
            rawContent: sec.config?.starterCode || "",
            structuredPayload: {},
            executionResults: [],
          };
        }
        setResponses(initial);
        setTimeLeftSec((res.data.challenge.timeLimitMinutes || 45) * 60);
        setPhase("welcome");
      })
      .catch((err) => {
        setError(err.response?.data?.message || "Challenge link unavailable");
        setPhase("error");
      });
  }, [code]);

  // 2. Connect real-time Socket.IO for live portal updates, presence, and evaluation streaming
  useEffect(() => {
    if (!portalData) return;
    const sock = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
    });
    socketRef.current = sock;

    sock.on("connect", () => {
      sock.emit("subscribe:portal", {
        shortCode: code,
        sessionToken,
        orgId: portalData.orgId,
        candidateAlias,
        challengeId: portalData.challenge?._id,
      });
    });

    sock.on("portal:challenge_updated", (payload) => {
      if (payload?.status === "paused" || payload?.status === "archived") {
        setLivePortalNotice(
          "Notice: The hiring team just paused or closed this challenge link. Submit your current work when ready."
        );
      } else if (payload?.title) {
        setPortalData((prev) =>
          prev
            ? {
                ...prev,
                challenge: { ...prev.challenge, title: payload.title },
              }
            : prev
        );
      }
    });

    sock.on("portal:evaluation_progress", (payload) => {
      setLiveEvalStatus((prev) => ({
        ...prev,
        state: "evaluating",
        step: payload.step || "Running Dual-AI Consensus evaluation...",
      }));
    });

    sock.on("portal:evaluation_complete", (payload) => {
      setLiveEvalStatus({
        state: "completed",
        step: "Blind Dual-AI Consensus & Skill DNA profiling completed!",
        archetype: payload.archetype || "",
      });
    });

    return () => {
      sock.disconnect();
    };
  }, [portalData?.orgId, code, sessionToken, candidateAlias]);

  // 3. Start or resume zero-auth session
  const handleBeginChallenge = async (e) => {
    e?.preventDefault();
    try {
      const storageKey = `codehire_portal_session_${code}`;
      const existingToken = localStorage.getItem(storageKey) || "";
      const res = await api.post(`/portal/${code}/start`, {
        name,
        email,
        notifyResults,
        fingerprint: computeDeviceFingerprint(),
        existingSessionToken: existingToken,
      });

      localStorage.setItem(storageKey, res.data.sessionToken);
      setSessionToken(res.data.sessionToken);
      setCandidateAlias(res.data.candidateAlias);
      setTimeLeftSec(res.data.timeRemainingSeconds);
      if (res.data.resumed && res.data.draftResponses && Object.keys(res.data.draftResponses).length) {
        setResponses((prev) => ({ ...prev, ...res.data.draftResponses }));
      }
      sessionStartRef.current = Date.now();
      setPhase("active");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to start challenge");
      setPhase("error");
    }
  };

  // 4. Countdown timer
  useEffect(() => {
    if (phase !== "active" || isPaused) return;
    const timer = setInterval(() => {
      setTimeLeftSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [phase, isPaused]);

  useEffect(() => {
    if (phase === "active" && timeLeftSec === 0 && submitRef.current) {
      submitRef.current(true);
    }
  }, [phase, timeLeftSec]);

  // 5. Behavioral telemetry
  useEffect(() => {
    if (phase !== "active") return;
    const onVis = () => {
      if (document.hidden) telemetryRef.current.tabSwitches += 1;
    };
    const onPaste = () => {
      telemetryRef.current.pasteCount += 1;
    };
    const onCopy = () => {
      telemetryRef.current.copyCount += 1;
    };
    const onKey = () => {
      telemetryRef.current.keystrokes += 1;
    };

    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("paste", onPaste);
    document.addEventListener("copy", onCopy);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("keydown", onKey);
    };
  }, [phase]);

  // 6. Auto-save every 20 seconds + emit live heartbeat
  const triggerAutoSave = useCallback(async () => {
    if (!sessionToken || phase !== "active") return;
    try {
      await api.patch(`/portal/session/${sessionToken}/autosave`, {
        draftResponses: responses,
        timeRemainingSeconds: timeLeftSec,
        isPaused,
        telemetry: telemetryRef.current,
        keystrokeSnapshots: keystrokeTimelineRef.current,
      });
      socketRef.current?.emit("candidate:heartbeat", {
        candidateAlias,
        currentSection: currentIdx + 1,
        timeRemainingSeconds: timeLeftSec,
        isPaused,
      });
      setLastSavedText(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    } catch {
      // retry next tick
    }
  }, [sessionToken, phase, responses, timeLeftSec, isPaused, candidateAlias, currentIdx]);

  useEffect(() => {
    if (phase !== "active") return;
    const iv = setInterval(triggerAutoSave, 20000);
    return () => clearInterval(iv);
  }, [phase, triggerAutoSave]);

  const handleFinalSubmit = async (autoTriggered = false) => {
    if (submitting || !portalData) return;
    setSubmitting(true);
    try {
      const allocatedSec = (portalData.challenge.timeLimitMinutes || 45) * 60;
      const timeTakenSeconds = Math.max(15, allocatedSec - timeLeftSec);
      const elapsedMin = Math.max(0.25, timeTakenSeconds / 60);
      const typingWpm = Math.round(telemetryRef.current.keystrokes / 5 / elapsedMin);

      const res = await api.post(`/portal/session/${sessionToken}/submit`, {
        sections: Object.values(responses),
        timeTakenSeconds,
        telemetry: {
          ...telemetryRef.current,
          typingWpm,
        },
        keystrokeTimeline: keystrokeTimelineRef.current,
      });

      localStorage.removeItem(`codehire_portal_session_${code}`);
      setSubmitReceipt(res.data);
      setPhase("submitted");
    } catch (err) {
      if (!autoTriggered) {
        alert(err.response?.data?.message || "Submission failed — please retry.");
      }
    } finally {
      setSubmitting(false);
    }
  };
  submitRef.current = handleFinalSubmit;

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  if (phase === "loading") {
    return (
      <div className="min-h-screen bg-[#131620] flex items-center justify-center text-sm text-slate-400">
        Connecting to real-time challenge environment...
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen bg-[#131620] flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-card rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-rose-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-white">Challenge Link Unavailable</h1>
          <p className="text-xs text-slate-400 mt-2">{error}</p>
          <Link
            to="/"
            className="inline-block mt-6 px-5 py-2.5 rounded-xl bg-indigo-500 text-xs font-bold text-white"
          >
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  const { challenge, branding, organizationName } = portalData;
  const brandColor = branding?.primaryColor || "#6366F1";
  const sections = challenge.sections || [];
  const activeSection = sections[currentIdx] || sections[0];

  if (phase === "welcome") {
    return (
      <div className="min-h-screen bg-[#131620] flex items-center justify-center p-6">
        <div
          className="max-w-2xl w-full glass-card rounded-3xl p-8 border shadow-2xl"
          style={{ borderColor: `${brandColor}55` }}
        >
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <span
              className="text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full"
              style={{ backgroundColor: `${brandColor}25`, color: brandColor }}
            >
              {organizationName}
            </span>
            <DepartmentBadge departmentType={challenge.departmentType} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">{challenge.title}</h1>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">
            {branding?.welcomeMessage || challenge.description}
          </p>

          <div className="grid grid-cols-3 gap-3 my-6">
            <div className="p-3.5 rounded-2xl bg-white/4 border border-white/8">
              <div className="text-[11px] text-slate-400">Time Budget</div>
              <div className="text-base font-bold text-white mt-0.5">{challenge.timeLimitMinutes} mins</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/4 border border-white/8">
              <div className="text-[11px] text-slate-400">Sections</div>
              <div className="text-base font-bold text-white mt-0.5">{sections.length} part(s)</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/4 border border-white/8">
              <div className="text-[11px] text-slate-400">Evaluation</div>
              <div className="text-base font-bold text-emerald-300 mt-0.5">100% Blind</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200 flex items-start gap-2.5 mb-6">
            <EyeOff className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <strong>Zero Account & Blind Fairness Guarantee:</strong> No registration or resume upload.
              Personal identifiers are stripped automatically before evaluation.
            </div>
          </div>

          <form onSubmit={handleBeginChallenge} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Your Name <span className="text-slate-500">(Optional — hidden from evaluators)</span>
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Email <span className="text-slate-500">(Optional — for results notification)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {email && (
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={notifyResults}
                  onChange={(e) => setNotifyResults(e.target.checked)}
                />
                Notify me when my evaluation is complete
              </label>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl text-sm font-extrabold text-white shadow-xl transition hover:opacity-95 cursor-pointer"
              style={{ backgroundColor: brandColor }}
            >
              Begin Challenge Now (Timer Starts) →
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Submitted Phase — Real-Time Evaluation Status Stream
  if (phase === "submitted") {
    return (
      <div className="min-h-screen bg-[#131620] flex items-center justify-center p-6">
        <div className="max-w-xl w-full glass-card rounded-3xl p-8 text-center space-y-5">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <div className="text-xs font-mono text-indigo-300">
            Blind Session ID: {submitReceipt?.candidateAlias || candidateAlias}
          </div>
          <h1 className="text-2xl font-extrabold text-white">Work Sample Submitted</h1>
          <p className="text-sm text-slate-300 leading-relaxed">{branding?.thankYouMessage}</p>

          {/* Real-Time Socket Evaluation Progress Box */}
          <div
            className={`p-4 rounded-2xl border text-left text-xs space-y-2 ${
              liveEvalStatus.state === "completed"
                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-100"
                : "bg-indigo-500/10 border-indigo-500/35 text-indigo-100"
            }`}
          >
            <div className="font-bold flex items-center gap-2">
              {liveEvalStatus.state === "completed" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
              )}
              <span>Live Pipeline Status</span>
            </div>
            <div>{liveEvalStatus.step}</div>
            {liveEvalStatus.archetype && (
              <div className="pt-1 text-emerald-300 font-semibold">
                Cognitive Skill DNA Fingerprint Generated: "{liveEvalStatus.archetype}"
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-white/4 border border-white/10 text-left text-xs text-slate-300 space-y-1.5">
            <div className="font-bold text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Blind Anonymization Receipt
            </div>
            <div>• Blind Alias: <strong>{submitReceipt?.candidateAlias || candidateAlias}</strong></div>
            <div>
              • Identifiers Redacted:{" "}
              <strong>{submitReceipt?.anonymizationReport?.redactedCount ?? 0} marker(s)</strong>
              {submitReceipt?.anonymizationReport?.codeNormalized ? " · Code formatting normalized" : ""}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isLowTime = timeLeftSec < 300;

  return (
    <div className="min-h-screen bg-[#131620] text-slate-100 flex flex-col">
      <header className="h-16 px-6 border-b border-white/10 bg-[#161A26] sticky top-0 z-30 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: brandColor }} />
          <div className="truncate">
            <div className="text-sm font-bold text-white truncate">{challenge.title}</div>
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
              {organizationName} · Blind ID: <strong className="text-indigo-300">{candidateAlias}</strong>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={triggerAutoSave}
            className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            {lastSavedText ? `Synced ${lastSavedText}` : "Live Sync (20s)"}
          </button>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-mono text-sm font-bold border ${
              isLowTime
                ? "bg-rose-500/20 border-rose-500/50 text-rose-300"
                : "bg-white/6 border-white/12 text-white"
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTimer(timeLeftSec)}
            {challenge.settings?.allowPause !== false && (
              <button
                type="button"
                onClick={() => {
                  if (!isPaused) telemetryRef.current.pauseCount += 1;
                  setIsPaused((p) => !p);
                }}
                title={isPaused ? "Resume Timer" : "Pause Timer"}
                className="ml-1 p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Pause className="w-3.5 h-3.5 text-amber-300" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleFinalSubmit(false)}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white shadow-lg cursor-pointer"
            style={{ backgroundColor: brandColor }}
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? "Submitting..." : "Submit Work"}
          </button>
        </div>
      </header>

      {livePortalNotice && (
        <div className="bg-amber-500/15 border-b border-amber-500/35 px-6 py-2.5 text-xs text-amber-200 text-center">
          {livePortalNotice}
        </div>
      )}

      {isPaused ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="glass-card rounded-3xl p-8 text-center max-w-md">
            <Pause className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2 className="text-xl font-bold text-white">Challenge Paused</h2>
            <p className="text-xs text-slate-400 mt-2">
              Your progress is synced in real time. Resume when you are ready.
            </p>
            <button
              onClick={() => setIsPaused(false)}
              className="mt-5 px-6 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              Resume Challenge →
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 max-w-6xl w-full mx-auto p-6 space-y-5">
          {sections.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 glass-card rounded-2xl p-3">
              <div className="flex flex-wrap items-center gap-2">
                {sections.map((sec, idx) => (
                  <button
                    key={sec._id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      idx === currentIdx
                        ? "text-white"
                        : "bg-white/5 text-slate-400 hover:text-white"
                    }`}
                    style={idx === currentIdx ? { backgroundColor: brandColor } : undefined}
                  >
                    Part {idx + 1}: {sec.title}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-400 font-mono">
                Section {currentIdx + 1} of {sections.length}
              </span>
            </div>
          )}

          <div className="glass-card rounded-3xl p-6 space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Section {currentIdx + 1} · {activeSection.type.replace("_", " ")}
              </span>
              <h2 className="text-xl font-bold text-white mt-1">{activeSection.title}</h2>
              <p className="text-sm text-slate-200 mt-2 leading-relaxed whitespace-pre-line">
                {activeSection.instructions}
              </p>
            </div>

            <SectionRenderer
              section={activeSection}
              response={responses[activeSection._id] || {}}
              sessionToken={sessionToken}
              sessionStartTime={sessionStartRef.current}
              onUpdate={(updatedSec) =>
                setResponses((prev) => ({
                  ...prev,
                  [activeSection._id]: updatedSec,
                }))
              }
              onRecordFrame={(frame) => {
                keystrokeTimelineRef.current = [...keystrokeTimelineRef.current, frame];
              }}
            />

            {sections.length > 1 && (
              <div className="pt-3 border-t border-white/8 flex items-center justify-between">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white/6 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous Section
                </button>
                {currentIdx < sections.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(sections.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: brandColor }}
                  >
                    Next Section <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFinalSubmit(false)}
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Finish & Submit Challenge →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
