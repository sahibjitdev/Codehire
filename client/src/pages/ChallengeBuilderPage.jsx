import { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Plus, Trash2, ShieldAlert, CheckCircle2, ArrowLeft } from "lucide-react";
import { DEPARTMENT_LIST, getDepartmentConfig } from "@codehire/shared";
import api from "../api/client.js";
import { useAppStore } from "../store/useAppStore.js";

const SECTION_RENDERERS = [
  { id: "code", label: "Code Sandbox (Monaco + JS/TS/Python Tests)" },
  { id: "whiteboard", label: "Whiteboard / Wireframe Canvas (+ Design Diff)" },
  { id: "spreadsheet", label: "Financial / Prioritization Spreadsheet (=SUM Formulas)" },
  { id: "data_sandbox", label: "Data Science SQL / Notebook Sandbox" },
  { id: "simulation", label: "Shadow Assessment AI Stakeholder Chat" },
  { id: "campaign_simulator", label: "Marketing Budget & ROAS Simulator" },
  { id: "text", label: "Structured Written / PRD / Legal Redline" },
];

export default function ChallengeBuilderPage() {
  const { id: editChallengeId } = useParams();
  const isEditing = Boolean(editChallengeId);
  const navigate = useNavigate();
  const { activeDepartment, pushToast } = useAppStore();
  const initialDept = activeDepartment === "all" ? "engineering" : activeDepartment;
  const initialCfg = getDepartmentConfig(initialDept);

  const [loadingExisting, setLoadingExisting] = useState(isEditing);
  const [departmentType, setDepartmentType] = useState(initialDept);
  const [title, setTitle] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [description, setDescription] = useState("");
  const [challengeType, setChallengeType] = useState(initialCfg.challengeTypes[0].id);
  const [difficulty, setDifficulty] = useState("senior");
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(45);
  const [rubric, setRubric] = useState(initialCfg.defaultRubric);
  const [sections, setSections] = useState([
    {
      order: 1,
      type: initialCfg.challengeTypes[0].renderer,
      title: `${initialCfg.challengeTypes[0].label} — Core Task`,
      instructions: "",
      config: { language: "javascript", starterCode: "function solve(input) {\n  return input;\n}\n" },
      testCases: [
        { input: '"hello"', expectedOutput: "hello", isHidden: false },
        { input: '""', expectedOutput: "", isHidden: true },
      ],
    },
  ]);

  const [biasResult, setBiasResult] = useState(null);
  const [saving, setSaving] = useState(false);

  // Hydrate existing challenge when editing (/challenges/:id/edit)
  useEffect(() => {
    if (!editChallengeId) return;
    api
      .get(`/challenges/${editChallengeId}`)
      .then((res) => {
        const ch = res.data.challenge;
        setDepartmentType(ch.departmentType);
        setTitle(ch.title);
        setRoleTitle(ch.roleTitle || "");
        setDescription(ch.description || "");
        setChallengeType(ch.challengeType);
        setDifficulty(ch.difficulty);
        setTimeLimitMinutes(ch.timeLimitMinutes);
        if (ch.rubric?.length) setRubric(ch.rubric);
        if (ch.sections?.length) setSections(ch.sections);
      })
      .catch(() => {
        pushToast({ type: "warning", title: "Challenge not found" });
        navigate("/challenges");
      })
      .finally(() => setLoadingExisting(false));
  }, [editChallengeId, navigate, pushToast]);

  const deptCfg = getDepartmentConfig(departmentType);
  const totalRubricWeight = rubric.reduce((sum, r) => sum + Number(r.weight || 0), 0);

  const handleDeptChange = (nextDept) => {
    const cfg = getDepartmentConfig(nextDept);
    setDepartmentType(nextDept);
    setChallengeType(cfg.challengeTypes[0].id);
    setRubric(cfg.defaultRubric);
    if (!isEditing) {
      setSections([
        {
          order: 1,
          type: cfg.challengeTypes[0].renderer,
          title: `${cfg.challengeTypes[0].label} — Core Task`,
          instructions: "",
          config: {},
          testCases: [],
        },
      ]);
    }
  };

  const addSection = () => {
    setSections([
      ...sections,
      {
        order: sections.length + 1,
        type: "text",
        title: `Section ${sections.length + 1}: Trade-offs & Justification`,
        instructions: "",
        config: {},
        testCases: [],
      },
    ]);
  };

  const updateSection = (idx, patch) => {
    setSections(sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateSectionConfig = (idx, cfgPatch) => {
    const current = sections[idx]?.config || {};
    updateSection(idx, { config: { ...current, ...cfgPatch } });
  };

  const updateRubricItem = (idx, patch) => {
    setRubric(rubric.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const addRubricDimension = () => {
    setRubric([
      ...rubric,
      { dimension: "New Evaluation Dimension", weight: 10, description: "Observable evidence criteria" },
    ]);
  };

  const runBiasScan = async () => {
    const text = [title, description, ...sections.map((s) => `${s.title} ${s.instructions}`)].join(" ");
    const res = await api.post("/challenges/scan-bias", { text });
    setBiasResult(res.data);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (totalRubricWeight !== 100) {
      pushToast({
        type: "warning",
        title: `Rubric weights must sum to 100% (currently ${totalRubricWeight}%)`,
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        roleTitle,
        description,
        departmentType,
        challengeType,
        difficulty,
        timeLimitMinutes,
        rubric,
        sections,
        status: "active",
      };

      if (isEditing) {
        await api.put(`/challenges/${editChallengeId}`, payload);
        pushToast({
          type: "success",
          title: "Challenge Updated Live!",
          message: "All connected candidate portals received the update.",
        });
        navigate(`/challenges/${editChallengeId}`);
      } else {
        const res = await api.post("/challenges", payload);
        pushToast({
          type: "success",
          title: "Challenge Published!",
          message: `Shareable zero-auth link /c/${res.data.link.shortCode} generated.`,
        });
        navigate(`/challenges/${res.data.challenge._id}`);
      }
    } catch (err) {
      pushToast({ type: "warning", title: err.response?.data?.message || "Failed to save challenge" });
    } finally {
      setSaving(false);
    }
  };

  if (loadingExisting) {
    return <div className="py-16 text-center text-sm text-slate-400">Loading challenge configuration...</div>;
  }

  return (
    <form onSubmit={handlePublish} className="space-y-6 max-w-5xl">
      {isEditing && (
        <Link
          to={`/challenges/${editChallengeId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Challenge Detail
        </Link>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">
            {isEditing ? "Edit Multi-Section Challenge" : "Multi-Section Challenge Builder"}
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure interactive department sandboxes, custom Dual-AI rubric weights, and Bias Shield checks.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={runBiasScan}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 text-xs font-bold text-white cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
            Scan Bias Shield
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-lg cursor-pointer"
            style={{ backgroundColor: deptCfg.color }}
          >
            {saving
              ? "Saving..."
              : isEditing
                ? "Save Changes Live →"
                : "Publish & Generate /c/ Link →"}
          </button>
        </div>
      </div>

      {biasResult && (
        <div
          className={`p-4 rounded-2xl border text-xs ${
            biasResult.flaggedPhrases.length === 0
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-200"
              : "bg-amber-500/10 border-amber-500/35 text-amber-100"
          }`}
        >
          <div className="font-bold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            Bias Shield Inclusivity Score: {biasResult.inclusivityScore}/100 — {biasResult.summary}
          </div>
          {biasResult.flaggedPhrases.length > 0 && (
            <ul className="mt-2 space-y-1">
              {biasResult.flaggedPhrases.map((fp, idx) => (
                <li key={idx}>
                  • Replace <strong>"{fp.term}"</strong> ({fp.category}) → <em>"{fp.replacement}"</em> ({fp.reason})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Metadata Card */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Department</label>
            <select
              value={departmentType}
              onChange={(e) => handleDeptChange(e.target.value)}
              className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2.5 text-xs font-semibold text-white"
            >
              {DEPARTMENT_LIST.map((d) => (
                <option key={d.id} value={d.id}>
                  #{d.number} · {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Challenge Format</label>
            <select
              value={challengeType}
              onChange={(e) => {
                const ct = deptCfg.challengeTypes.find((x) => x.id === e.target.value);
                setChallengeType(e.target.value);
                if (ct && sections.length === 1 && !isEditing) {
                  updateSection(0, { type: ct.renderer });
                }
              }}
              className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-3 py-2.5 text-xs font-semibold text-white"
            >
              {deptCfg.challengeTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>
                  {ct.label} ({ct.renderer})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Seniority</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full rounded-xl bg-[#181C2A] border border-white/10 px-2.5 py-2.5 text-xs font-semibold text-white"
              >
                {["junior", "mid", "senior", "staff", "principal"].map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Minutes</label>
              <input
                type="number"
                min={5}
                max={240}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(Number(e.target.value))}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Challenge Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g. Senior ${deptCfg.shortName} Real-World Simulation`}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Target Role Title</label>
            <input
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              placeholder={`e.g. Staff ${deptCfg.shortName} Lead`}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">Brief Candidate Context</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the practical scenario candidates will tackle..."
            className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white"
          />
        </div>
      </div>

      {/* Interactive Challenge Sections + Per-Sandbox Configurators */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-white">Challenge Sections ({sections.length})</h2>
          <button
            type="button"
            onClick={addSection}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-bold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Section
          </button>
        </div>

        {sections.map((sec, idx) => (
          <div key={idx} className="glass-card rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                <span className="text-xs font-mono px-2 py-1 rounded bg-white/10 text-white">
                  #{idx + 1}
                </span>
                <input
                  required
                  value={sec.title}
                  onChange={(e) => updateSection(idx, { title: e.target.value })}
                  className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs font-bold text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={sec.type}
                  onChange={(e) => updateSection(idx, { type: e.target.value })}
                  className="rounded-xl bg-[#181C2A] border border-white/10 px-3 py-1.5 text-xs text-white"
                >
                  {SECTION_RENDERERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {sections.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSections(sections.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              required
              rows={3}
              value={sec.instructions}
              onChange={(e) => updateSection(idx, { instructions: e.target.value })}
              placeholder="Write clear, bias-free instructions and deliverables for this section..."
              className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white"
            />

            {/* 1. Code Sandbox Configurator */}
            {sec.type === "code" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-slate-400">Starter Code & Language</label>
                    <select
                      value={sec.config?.language || "javascript"}
                      onChange={(e) => updateSectionConfig(idx, { language: e.target.value })}
                      className="rounded-lg bg-[#181C2A] border border-white/10 px-2 py-0.5 text-[11px] text-white"
                    >
                      <option value="javascript">JavaScript</option>
                      <option value="typescript">TypeScript</option>
                      <option value="python">Python 3</option>
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    value={sec.config?.starterCode || ""}
                    onChange={(e) => updateSectionConfig(idx, { starterCode: e.target.value })}
                    className="w-full rounded-xl bg-black/35 border border-white/10 p-2.5 font-mono text-xs text-emerald-300"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Test Cases ({sec.testCases?.length || 0} — Hidden cases verified server-side)
                  </label>
                  <div className="space-y-1.5">
                    {(sec.testCases || []).map((tc, tIdx) => (
                      <div key={tIdx} className="flex items-center gap-1.5 text-xs">
                        <input
                          value={tc.input}
                          onChange={(e) => {
                            const next = sec.testCases.map((x, k) =>
                              k === tIdx ? { ...x, input: e.target.value } : x
                            );
                            updateSection(idx, { testCases: next });
                          }}
                          placeholder="Input JSON"
                          className="w-1/3 rounded-lg bg-black/30 border border-white/10 px-2 py-1 font-mono text-[11px]"
                        />
                        <input
                          value={tc.expectedOutput}
                          onChange={(e) => {
                            const next = sec.testCases.map((x, k) =>
                              k === tIdx ? { ...x, expectedOutput: e.target.value } : x
                            );
                            updateSection(idx, { testCases: next });
                          }}
                          placeholder="Expected"
                          className="w-1/3 rounded-lg bg-black/30 border border-white/10 px-2 py-1 font-mono text-[11px]"
                        />
                        <label className="text-[11px] text-slate-300 flex items-center gap-1">
                          <input
                            type="checkbox"
                            checked={tc.isHidden}
                            onChange={(e) => {
                              const next = sec.testCases.map((x, k) =>
                                k === tIdx ? { ...x, isHidden: e.target.checked } : x
                              );
                              updateSection(idx, { testCases: next });
                            }}
                          />
                          Hidden
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateSection(idx, {
                              testCases: sec.testCases.filter((_, k) => k !== tIdx),
                            })
                          }
                          className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(idx, {
                          testCases: [
                            ...(sec.testCases || []),
                            { input: "1", expectedOutput: "1", isHidden: false },
                          ],
                        })
                      }
                      className="text-[11px] text-indigo-400 hover:text-indigo-300 cursor-pointer"
                    >
                      + Add Test Case
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Whiteboard / Design Diff Benchmark Configurator */}
            {sec.type === "whiteboard" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Design Diff / Architecture Reference Elements (comma-separated, hidden benchmark)
                </label>
                <input
                  value={(sec.config?.referenceNodes || []).join(", ")}
                  onChange={(e) =>
                    updateSectionConfig(idx, {
                      referenceNodes: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="e.g. API Gateway, Local Cache, Primary DB, Circuit Breaker"
                  className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {/* 3. Financial / Prioritization Spreadsheet Configurator */}
            {sec.type === "spreadsheet" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  Spreadsheet Column Headers (comma-separated)
                </label>
                <input
                  value={(sec.config?.columns || ["Line Item", "Q1", "Q2", "Q3", "Q4", "Total"]).join(", ")}
                  onChange={(e) =>
                    updateSectionConfig(idx, {
                      columns: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                />
              </div>
            )}

            {/* 4. Data Science SQL / Notebook Configurator */}
            {sec.type === "data_sandbox" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Dataset Table Name</label>
                  <input
                    value={sec.config?.datasetName || "customer_cohorts"}
                    onChange={(e) => updateSectionConfig(idx, { datasetName: e.target.value })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Starter SQL Query</label>
                  <input
                    value={sec.config?.starterQuery || "SELECT * FROM customer_cohorts;"}
                    onChange={(e) => updateSectionConfig(idx, { starterQuery: e.target.value })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs font-mono text-emerald-300"
                  />
                </div>
              </div>
            )}

            {/* 5. Shadow Assessment AI Simulation Configurator */}
            {sec.type === "simulation" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Simulation Scenario Title</label>
                  <input
                    value={sec.config?.scenarioTitle || sec.title}
                    onChange={(e) => updateSectionConfig(idx, { scenarioTitle: e.target.value })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    AI Stakeholder Personas (`Name: Role`, comma-separated)
                  </label>
                  <input
                    value={(
                      sec.config?.personas ||
                      deptCfg.simulationPersonas.map((p) => ({ name: p.name, role: p.role }))
                    )
                      .map((p) => `${p.name}: ${p.role}`)
                      .join(", ")}
                    onChange={(e) =>
                      updateSectionConfig(idx, {
                        personas: e.target.value
                          .split(",")
                          .map((pair) => {
                            const [n, r] = pair.split(":");
                            return n?.trim()
                              ? {
                                  name: n.trim(),
                                  role: (r || "Stakeholder").trim(),
                                  avatar: n
                                    .trim()
                                    .split(/\s+/)
                                    .map((w) => w[0])
                                    .join(""),
                                }
                              : null;
                          })
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {/* 6. Marketing Campaign Simulator Configurator */}
            {sec.type === "campaign_simulator" && (
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Total Budget ($)</label>
                  <input
                    type="number"
                    value={sec.config?.totalBudget || 50000}
                    onChange={(e) => updateSectionConfig(idx, { totalBudget: Number(e.target.value) })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Target Blended CAC ($)</label>
                  <input
                    type="number"
                    value={sec.config?.targetCac || 320}
                    onChange={(e) => updateSectionConfig(idx, { targetCac: Number(e.target.value) })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Target Pipeline ROAS (x)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={sec.config?.targetRoas || 3.5}
                    onChange={(e) => updateSectionConfig(idx, { targetRoas: Number(e.target.value) })}
                    className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Interactive Dual-AI Evaluation Rubric Editor */}
      <div className="glass-card rounded-3xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">Dual-AI Consensus Evaluation Rubric</h2>
            <p className="text-[11px] text-slate-400">
              Total Weight:{" "}
              <strong className={totalRubricWeight === 100 ? "text-emerald-300" : "text-amber-300"}>
                {totalRubricWeight}%
              </strong>{" "}
              (must equal 100%)
            </p>
          </div>
          <button
            type="button"
            onClick={addRubricDimension}
            className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/14 text-xs font-bold text-white cursor-pointer"
          >
            + Add Criterion
          </button>
        </div>

        <div className="space-y-2.5">
          {rubric.map((r, i) => (
            <div
              key={i}
              className="p-3 rounded-2xl bg-white/4 border border-white/8 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
            >
              <input
                required
                value={r.dimension}
                onChange={(e) => updateRubricItem(i, { dimension: e.target.value })}
                placeholder="Dimension name"
                className="sm:col-span-4 rounded-lg bg-black/30 border border-white/10 px-2.5 py-1.5 text-xs font-bold text-white"
              />
              <input
                value={r.description}
                onChange={(e) => updateRubricItem(i, { description: e.target.value })}
                placeholder="What high-bar evidence looks like..."
                className="sm:col-span-6 rounded-lg bg-black/30 border border-white/10 px-2.5 py-1.5 text-xs text-slate-200"
              />
              <div className="sm:col-span-2 flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={r.weight}
                  onChange={(e) => updateRubricItem(i, { weight: Number(e.target.value) })}
                  className="w-16 rounded-lg bg-black/30 border border-white/10 px-2 py-1.5 text-xs font-mono font-bold text-indigo-300"
                />
                <span className="text-xs text-slate-400">%</span>
                {rubric.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setRubric(rubric.filter((_, idx) => idx !== i))}
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
