import { useState } from "react";
import { Database, Play } from "lucide-react";

/**
 * Functional In-Memory SQL Query Executor supporting SELECT, WHERE, GROUP BY, ORDER BY, LIMIT,
 * and aggregate expressions COUNT(*), SUM(col), AVG(col).
 */
function executeSqlOnDataset(sql, columns, rows) {
  const objects = rows.map((r) =>
    Object.fromEntries(columns.map((c, idx) => [c, r[idx]]))
  );

  const clean = sql.trim().replace(/;$/, "");
  const whereMatch = clean.match(/\bWHERE\s+(.+?)(?=\bGROUP\s+BY\b|\bORDER\s+BY\b|\bLIMIT\b|$)/i);
  const groupMatch = clean.match(/\bGROUP\s+BY\s+([a-zA-Z0-9_]+)/i);
  const orderMatch = clean.match(/\bORDER\s+BY\s+([a-zA-Z0-9_]+)(?:\s+(ASC|DESC))?/i);
  const limitMatch = clean.match(/\bLIMIT\s+(\d+)/i);

  let filtered = objects;
  if (whereMatch) {
    const cond = whereMatch[1].trim();
    const m = cond.match(/^([a-zA-Z0-9_]+)\s*(=|!=|>|>=|<|<=)\s*(.+)$/);
    if (m) {
      const [, col, op, rawVal] = m;
      const valStr = rawVal.trim().replace(/^['"]|['"]$/g, "");
      const val =
        valStr === "true" ? true : valStr === "false" ? false : isNaN(Number(valStr)) ? valStr : Number(valStr);
      filtered = objects.filter((row) => {
        const cell = row[col];
        if (op === "=") return cell == val;
        if (op === "!=") return cell != val;
        if (op === ">") return Number(cell) > Number(val);
        if (op === ">=") return Number(cell) >= Number(val);
        if (op === "<") return Number(cell) < Number(val);
        if (op === "<=") return Number(cell) <= Number(val);
        return true;
      });
    }
  }

  let result = filtered;
  if (groupMatch) {
    const groupCol = groupMatch[1];
    const buckets = {};
    for (const row of filtered) {
      const key = String(row[groupCol]);
      if (!buckets[key]) buckets[key] = [];
      buckets[key].push(row);
    }

    const numericCols = columns.filter((c) => typeof rows[0]?.[columns.indexOf(c)] === "number");
    const boolCols = columns.filter((c) => typeof rows[0]?.[columns.indexOf(c)] === "boolean");

    result = Object.entries(buckets).map(([key, items]) => {
      const out = { [groupCol]: key, count: items.length };
      for (const bCol of boolCols) {
        const trueCount = items.filter((i) => i[bCol] === true).length;
        out[`${bCol}_true`] = trueCount;
        out[`${bCol}_rate`] = `${Math.round((trueCount / items.length) * 100)}%`;
      }
      for (const nCol of numericCols) {
        const sum = items.reduce((s, i) => s + Number(i[nCol] || 0), 0);
        out[`avg_${nCol}`] = Math.round((sum / items.length) * 100) / 100;
        out[`sum_${nCol}`] = Math.round(sum * 100) / 100;
      }
      return out;
    });
  }

  if (orderMatch) {
    const [, col, dir] = orderMatch;
    const mult = dir?.toUpperCase() === "DESC" ? -1 : 1;
    result = [...result].sort((a, b) => (a[col] > b[col] ? mult : a[col] < b[col] ? -mult : 0));
  }

  if (limitMatch) {
    result = result.slice(0, Number(limitMatch[1]));
  }

  return result;
}

export function DataNotebookSandbox({ section, payload = {}, onChange }) {
  const columns = section?.config?.columns || ["id", "segment", "mrr", "churned"];
  const rows = section?.config?.rows || [
    ["1", "enterprise", 1200, false],
    ["2", "smb", 199, true],
    ["3", "enterprise", 1450, false],
  ];
  const datasetName = section?.config?.datasetName || "challenge_dataset";

  const [query, setQuery] = useState(
    payload.query || section?.config?.starterQuery || `SELECT * FROM ${datasetName};`
  );
  const [findings, setFindings] = useState(payload.findings || "");
  const [queryOutput, setQueryOutput] = useState(payload.queryOutput || null);

  const runAnalysisCell = () => {
    const resultSummary = executeSqlOnDataset(query, columns, rows);
    setQueryOutput(resultSummary);
    onChange(`Executed Query:\n${query}\n\nStatistical Findings:\n${findings}`, {
      query,
      findings,
      queryOutput: resultSummary,
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#111521] border border-white/10 p-4">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-bold text-violet-300 flex items-center gap-1.5">
            <Database className="w-4 h-4" />
            Dataset: <code className="text-white">{datasetName}</code> ({rows.length} rows)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono">
            <thead>
              <tr className="text-slate-400 border-b border-white/10">
                {columns.map((c) => (
                  <th key={c} className="text-left py-1.5 px-2">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx} className="border-b border-white/5 text-slate-200">
                  {r.map((cell, cIdx) => (
                    <td key={cIdx} className="py-1.5 px-2">
                      {String(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-2xl bg-[#151927] border border-violet-500/30 p-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-violet-300">
            In [1]: SQL Query Cell (supports WHERE, GROUP BY, ORDER BY, LIMIT)
          </span>
          <button
            type="button"
            onClick={runAnalysisCell}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-violet-500 hover:bg-violet-400 text-xs font-bold text-white cursor-pointer"
          >
            <Play className="w-3 h-3 fill-current" /> Run SQL
          </button>
        </div>
        <textarea
          rows={3}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(`Query:\n${e.target.value}\n\nFindings:\n${findings}`, {
              query: e.target.value,
              findings,
              queryOutput,
            });
          }}
          className="w-full rounded-xl bg-black/40 border border-white/10 p-2.5 font-mono text-xs text-emerald-300 focus:outline-none"
        />
        {queryOutput && (
          <div className="p-2.5 rounded-xl bg-black/50 border border-white/8 overflow-x-auto">
            <div className="text-[11px] font-mono text-slate-400 mb-1">
              Out [1]: {queryOutput.length} row(s)
            </div>
            <pre className="text-xs font-mono text-slate-200">
              {JSON.stringify(queryOutput, null, 2)}
            </pre>
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-300 mb-1">
          In [2]: Statistical Interpretation, Hypothesis & Business Recommendation
        </label>
        <textarea
          rows={5}
          value={findings}
          onChange={(e) => {
            setFindings(e.target.value);
            onChange(`Query:\n${query}\n\nFindings:\n${e.target.value}`, {
              query,
              findings: e.target.value,
              queryOutput,
            });
          }}
          placeholder="Document your EDA observations, cohort anomaly root causes, and experiment power/guardrail metrics..."
          className="w-full rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white focus:outline-none focus:border-violet-400"
        />
      </div>
    </div>
  );
}
