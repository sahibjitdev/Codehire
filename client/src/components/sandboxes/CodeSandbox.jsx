import { useState, useRef } from "react";
import Editor from "@monaco-editor/react";
import { Play, CheckCircle2, XCircle, Lock, Clock } from "lucide-react";

const LANGUAGES = [
  { id: "javascript", label: "JavaScript (ES2024)" },
  { id: "typescript", label: "TypeScript 5.7" },
  { id: "python", label: "Python 3.12 (Pyodide WASM)" },
];

export function CodeSandbox({
  section,
  value = "",
  language: initialLang,
  onChange,
  onRecordFrame,
  onExecutionResults,
  sessionStartTime,
}) {
  const [language, setLanguage] = useState(
    initialLang || section?.config?.language || "javascript"
  );
  const [results, setResults] = useState([]);
  const [running, setRunning] = useState(false);
  const lastRecordedRef = useRef(0);

  const handleCodeEdit = (nextVal = "") => {
    onChange(nextVal, { language });
    const now = Date.now();
    // Record Code Time Machine frame every 1.2s of active coding
    if (onRecordFrame && now - lastRecordedRef.current >= 1200) {
      lastRecordedRef.current = now;
      onRecordFrame({
        t: now - (sessionStartTime || now),
        sectionId: section._id,
        code: nextVal,
      });
    }
  };

  const runTests = () => {
    if (running) return;
    setRunning(true);

    const worker = new Worker(
      new URL("../../workers/multiLangRunner.worker.js", import.meta.url),
      { type: "module" }
    );

    const watchdog = setTimeout(() => {
      worker.terminate();
      setRunning(false);
      const timeoutRes = [
        {
          testIndex: 1,
          input: "Watchdog Timeout",
          expectedOutput: "< 6,000ms",
          actualOutput: "Timed Out",
          passed: false,
          error: "Infinite loop or excessive computation terminated (>6s).",
        },
      ];
      setResults(timeoutRes);
      onExecutionResults?.(timeoutRes);
    }, 12000); // Allow initial Pyodide CDN load if Python selected

    worker.onmessage = (e) => {
      clearTimeout(watchdog);
      const res = e.data.results || [];
      setResults(res);
      onExecutionResults?.(res);
      setRunning(false);
      worker.terminate();
    };

    worker.onerror = (err) => {
      clearTimeout(watchdog);
      setResults([{ testIndex: 1, passed: false, error: err.message || "Worker error" }]);
      setRunning(false);
      worker.terminate();
    };

    worker.postMessage({
      code: value,
      language,
      testCases: section?.testCases || [],
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161A26] p-2.5 rounded-xl border border-white/10">
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              onChange(value, { language: e.target.value });
            }}
            className="rounded-lg bg-white/8 border border-white/12 px-3 py-1.5 text-xs font-semibold text-white focus:outline-none"
          >
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id} className="bg-[#181C2A]">
                {l.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            Code Time Machine Recording Active
          </span>
        </div>

        {(section?.testCases || []).length > 0 && (
          <button
            type="button"
            onClick={runTests}
            disabled={running}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {running ? "Running Sandbox..." : `Run Tests (${section.testCases.length})`}
          </button>
        )}
      </div>

      <div className="rounded-2xl overflow-hidden border border-white/10 h-[360px]">
        <Editor
          height="100%"
          theme="vs-dark"
          language={language === "typescript" ? "typescript" : language === "python" ? "python" : "javascript"}
          value={value}
          onChange={handleCodeEdit}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "JetBrains Mono, monospace",
            padding: { top: 14 },
            scrollBeyondLastLine: false,
          }}
        />
      </div>

      {results.length > 0 && (
        <div className="rounded-2xl bg-[#141824] border border-white/10 p-4 space-y-2">
          <div className="text-xs font-bold text-white uppercase tracking-wider mb-2">
            Sandbox Test Suite Results
          </div>
          {results.map((r, i) => (
            <div
              key={i}
              className={`p-2.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                r.isHidden
                  ? "bg-white/3 border-white/8 text-slate-300"
                  : r.passed
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2 font-mono">
                {r.isHidden ? (
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                ) : r.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-400" />
                )}
                <span>
                  Test #{r.testIndex}:{" "}
                  {r.isHidden
                    ? "Hidden Edge Case (Verified Server-Side on Submit)"
                    : `Input ${r.input} → Got ${r.actualOutput || r.error}`}
                </span>
              </div>
              {!r.isHidden && (
                <span className="text-[11px] font-mono opacity-80">
                  Expected: {r.expectedOutput} ({r.executionTimeMs || 1}ms)
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
