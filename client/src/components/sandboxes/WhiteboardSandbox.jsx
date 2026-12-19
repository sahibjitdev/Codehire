import { useState } from "react";
import { Plus, Link2, Trash2, Layers } from "lucide-react";

const NODE_COLORS = ["#6366F1", "#EC4899", "#10B981", "#F59E0B", "#06B6D4"];

export function WhiteboardSandbox({ section, payload = {}, textNotes = "", onChange }) {
  const [nodes, setNodes] = useState(
    payload.nodes || [
      { id: "n1", label: "Client / Entry Flow", x: 60, y: 95, color: "#6366F1" },
      { id: "n2", label: "Core Service / Component", x: 290, y: 95, color: "#10B981" },
    ]
  );
  const [edges, setEdges] = useState(payload.edges || [{ from: "n1", to: "n2" }]);
  const [newNodeLabel, setNewNodeLabel] = useState("");
  const [connectFrom, setConnectFrom] = useState("");
  const [draggingId, setDraggingId] = useState(null);

  const referenceNodes = section?.config?.referenceNodes || [];

  const sync = (nextNodes, nextEdges, nextText = textNotes) => {
    const summary = `Architecture/Wireframe Components: ${nextNodes
      .map((n) => n.label)
      .join(" -> ")}.\nConnections: ${nextEdges.length}.\nDesign Rationale:\n${nextText}`;
    onChange(summary, { nodes: nextNodes, edges: nextEdges, notes: nextText });
  };

  const addNode = () => {
    if (!newNodeLabel.trim()) return;
    const id = `n${Date.now().toString().slice(-4)}`;
    const nextNodes = [
      ...nodes,
      {
        id,
        label: newNodeLabel.trim(),
        x: 90 + ((nodes.length * 140) % 450),
        y: 65 + ((nodes.length * 70) % 190),
        color: NODE_COLORS[nodes.length % NODE_COLORS.length],
      },
    ];
    setNodes(nextNodes);
    setNewNodeLabel("");
    sync(nextNodes, edges);
  };

  const handleCanvasMouseMove = (e) => {
    if (!draggingId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(10, Math.min(rect.width - 170, e.clientX - rect.left - 75));
    const y = Math.max(10, Math.min(rect.height - 54, e.clientY - rect.top - 22));
    const nextNodes = nodes.map((n) => (n.id === draggingId ? { ...n, x, y } : n));
    setNodes(nextNodes);
  };

  const handleCanvasMouseUp = () => {
    if (draggingId) {
      setDraggingId(null);
      sync(nodes, edges);
    }
  };

  const handleNodeConnect = (targetId) => {
    if (!connectFrom) {
      setConnectFrom(targetId);
      return;
    }
    if (connectFrom !== targetId && !edges.some((e) => e.from === connectFrom && e.to === targetId)) {
      const nextEdges = [...edges, { from: connectFrom, to: targetId }];
      setEdges(nextEdges);
      sync(nodes, nextEdges);
    }
    setConnectFrom("");
  };

  const removeNode = (id) => {
    const nextNodes = nodes.filter((n) => n.id !== id);
    const nextEdges = edges.filter((e) => e.from !== id && e.to !== id);
    setNodes(nextNodes);
    setEdges(nextEdges);
    sync(nextNodes, nextEdges);
  };

  // Design Diff Benchmark Coverage Check (Section 7.2)
  const matchedBenchmarks = referenceNodes.filter((ref) =>
    nodes.some((n) =>
      ref
        .toLowerCase()
        .split(/[\s/]+/)
        .some((word) => word.length > 3 && n.label.toLowerCase().includes(word))
    )
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 bg-[#161A26] p-2.5 rounded-xl border border-white/10">
        <input
          value={newNodeLabel}
          onChange={(e) => setNewNodeLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addNode())}
          placeholder="Add component / wireframe block (e.g. Redis Cache, Error Banner)..."
          className="flex-1 min-w-[220px] rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-400"
        />
        <button
          type="button"
          onClick={addNode}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Block
        </button>
        {connectFrom && (
          <span className="text-xs text-amber-300 px-2">
            Click target block to connect arrow...
          </span>
        )}
      </div>

      {/* Interactive SVG + Draggable Node Whiteboard */}
      <div
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        className="relative h-72 rounded-2xl bg-[#0F121C] border border-white/10 overflow-hidden select-none"
        style={{
          backgroundImage: "radial-gradient(rgba(255,255,255,0.09) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          {edges.map((edge, idx) => {
            const from = nodes.find((n) => n.id === edge.from);
            const to = nodes.find((n) => n.id === edge.to);
            if (!from || !to) return null;
            return (
              <line
                key={idx}
                x1={from.x + 80}
                y1={from.y + 22}
                x2={to.x + 80}
                y2={to.y + 22}
                stroke="#818CF8"
                strokeWidth="2"
                strokeDasharray="5,4"
              />
            );
          })}
        </svg>

        {nodes.map((node) => (
          <div
            key={node.id}
            onMouseDown={() => setDraggingId(node.id)}
            style={{
              left: node.x,
              top: node.y,
              borderColor: connectFrom === node.id ? "#FBBF24" : node.color,
            }}
            className="absolute w-44 px-3 py-2 rounded-xl bg-[#1A1F30]/95 border-2 shadow-lg cursor-grab active:cursor-grabbing"
          >
            <div className="text-xs font-bold text-white truncate">{node.label}</div>
            <div className="flex items-center justify-between mt-1.5">
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => handleNodeConnect(node.id)}
                className="text-[10px] text-indigo-300 hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Link2 className="w-3 h-3" /> Link
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => removeNode(node.id)}
                className="text-slate-400 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {referenceNodes.length > 0 && (
        <div className="p-3 rounded-xl bg-pink-500/10 border border-pink-500/25 flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-pink-200">
            <Layers className="w-4 h-4 text-pink-400" />
            Design Diff / Architecture Coverage Check
          </span>
          <span className="font-bold text-white">
            {matchedBenchmarks.length} / {referenceNodes.length} key structural elements mapped
          </span>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">
          Architecture / UX Flow Trade-offs & Notes
        </label>
        <textarea
          rows={4}
          value={payload.notes ?? textNotes}
          onChange={(e) => sync(nodes, edges, e.target.value)}
          placeholder="Explain your component boundaries, failure modes, or accessibility hierarchy..."
          className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white focus:outline-none focus:border-indigo-400"
        />
      </div>
    </div>
  );
}
