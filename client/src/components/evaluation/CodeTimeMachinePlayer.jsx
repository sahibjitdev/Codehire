import { useState, useEffect } from "react";
import Editor from "@monaco-editor/react";
import { Play, Pause, RotateCcw, FastForward } from "lucide-react";

const SPEEDS = [1, 2, 5, 10];

export function CodeTimeMachinePlayer({ frames = [] }) {
  const [frameIdx, setFrameIdx] = useState(frames.length ? frames.length - 1 : 0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);

  useEffect(() => {
    setFrameIdx(frames.length ? frames.length - 1 : 0);
  }, [frames.length]);

  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const intervalMs = Math.max(120, Math.round(1100 / speed));
    const timer = setInterval(() => {
      setFrameIdx((prev) => {
        if (prev >= frames.length - 1) {
          setPlaying(false);
          return frames.length - 1;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [playing, speed, frames.length]);

  if (!frames.length) {
    return null;
  }

  const current = frames[frameIdx] || frames[0];
  const secOffset = Math.round((current?.t || 0) / 1000);

  return (
    <div className="rounded-3xl glass-card p-5 space-y-3 border border-indigo-500/35">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-300">
            ⏱️ Code Time Machine — Keystroke Session Replay
          </div>
          <p className="text-[11px] text-slate-400">
            Inspect how the candidate decomposed the problem from blank starter code to final submission.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (frameIdx >= frames.length - 1) setFrameIdx(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? "Pause" : "Replay"}
          </button>

          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setFrameIdx(0);
            }}
            title="Reset to start"
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/14 text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1 bg-white/5 rounded-xl p-1 border border-white/10">
            <FastForward className="w-3.5 h-3.5 text-slate-400 ml-1" />
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                  speed === s ? "bg-indigo-500 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Scrubber Bar */}
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono text-indigo-300 w-24">
          Frame {frameIdx + 1}/{frames.length}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0, frames.length - 1)}
          value={frameIdx}
          onChange={(e) => {
            setPlaying(false);
            setFrameIdx(Number(e.target.value));
          }}
          className="flex-1 accent-indigo-500 cursor-pointer"
        />
        <span className="text-xs font-mono text-slate-400 w-14 text-right">+{secOffset}s</span>
      </div>

      <div className="h-64 rounded-2xl overflow-hidden border border-white/10">
        <Editor
          height="100%"
          theme="vs-dark"
          language="javascript"
          value={current?.code || ""}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 12.5,
            fontFamily: "JetBrains Mono, monospace",
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
}
