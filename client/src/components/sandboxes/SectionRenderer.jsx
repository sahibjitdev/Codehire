import { CodeSandbox } from "./CodeSandbox.jsx";
import { WhiteboardSandbox } from "./WhiteboardSandbox.jsx";
import { FinancialSpreadsheetSandbox } from "./FinancialSpreadsheetSandbox.jsx";
import { DataNotebookSandbox } from "./DataNotebookSandbox.jsx";
import { SimulationChatSandbox } from "./SimulationChatSandbox.jsx";
import { CampaignSimulatorSandbox } from "./CampaignSimulatorSandbox.jsx";

export function SectionRenderer({
  section,
  response = {},
  sessionToken,
  sessionStartTime,
  onUpdate,
  onRecordFrame,
}) {
  const type = section?.type || "text";
  const rawContent = response.rawContent ?? section?.config?.starterCode ?? "";
  const payload = response.structuredPayload || {};

  const handleChange = (nextContent, nextPayload = payload) => {
    onUpdate({
      sectionId: section._id,
      sectionTitle: section.title,
      sectionType: type,
      rawContent: nextContent,
      structuredPayload: nextPayload,
      executionResults: response.executionResults || [],
    });
  };

  if (type === "code" || type === "code_review") {
    return (
      <CodeSandbox
        section={section}
        value={rawContent}
        language={payload.language || section?.config?.language || "javascript"}
        sessionStartTime={sessionStartTime}
        onChange={handleChange}
        onRecordFrame={onRecordFrame}
        onExecutionResults={(execResults) =>
          onUpdate({
            sectionId: section._id,
            sectionTitle: section.title,
            sectionType: type,
            rawContent,
            structuredPayload: payload,
            executionResults: execResults,
          })
        }
      />
    );
  }

  if (type === "whiteboard") {
    return (
      <WhiteboardSandbox
        section={section}
        payload={payload}
        textNotes={rawContent}
        onChange={handleChange}
      />
    );
  }

  if (type === "spreadsheet") {
    return (
      <FinancialSpreadsheetSandbox
        section={section}
        payload={payload}
        onChange={handleChange}
      />
    );
  }

  if (type === "data_sandbox") {
    return (
      <DataNotebookSandbox
        section={section}
        payload={payload}
        onChange={handleChange}
      />
    );
  }

  if (type === "simulation") {
    return (
      <SimulationChatSandbox
        section={section}
        sessionToken={sessionToken}
        payload={payload}
        onChange={handleChange}
      />
    );
  }

  if (type === "campaign_simulator") {
    return (
      <CampaignSimulatorSandbox
        section={section}
        payload={payload}
        onChange={handleChange}
      />
    );
  }

  // Default: Rich Written / Case Study / Contract Redline / Policy response
  const wordCount = rawContent.trim() ? rawContent.trim().split(/\s+/).length : 0;
  return (
    <div className="space-y-2">
      <textarea
        rows={11}
        value={rawContent}
        onChange={(e) => handleChange(e.target.value, payload)}
        placeholder="Write your structured solution, assumptions, trade-offs, and actionable recommendations here... (Note: Do not include your name or current employer — submissions are automatically anonymized.)"
        className="w-full rounded-2xl bg-[#111521] border border-white/12 p-4 text-sm text-slate-100 leading-relaxed focus:outline-none focus:border-indigo-400"
      />
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Blind Anonymizer Active — PII, school, and employer markers are stripped automatically.</span>
        <span className="font-mono">{wordCount} words</span>
      </div>
    </div>
  );
}
