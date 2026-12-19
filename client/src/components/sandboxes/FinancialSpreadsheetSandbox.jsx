import { useState } from "react";
import { Calculator } from "lucide-react";

/**
 * Evaluates spreadsheet formulas like =SUM(B1:E1), =AVERAGE(B1:D1), and arithmetic cell refs =B1*C1*D1/E1
 * Column A = index 0, B = index 1, etc. Row 1 = index 0.
 */
function evaluateGrid(grid) {
  const getCellNumeric = (colLetter, rowOneBased, depth = 0) => {
    if (depth > 8) return 0;
    const c = colLetter.toUpperCase().charCodeAt(0) - 65;
    const r = Number(rowOneBased) - 1;
    const raw = grid[r]?.[c];
    if (raw === undefined || raw === null || raw === "") return 0;
    const str = String(raw).trim();
    if (!str.startsWith("=")) return parseFloat(str) || 0;
    return computeFormula(str, depth + 1);
  };

  const expandRange = (startRef, endRef, depth) => {
    const m1 = startRef.match(/^([A-Z])(\d+)$/i);
    const m2 = endRef.match(/^([A-Z])(\d+)$/i);
    if (!m1 || !m2) return [];
    const c1 = m1[1].toUpperCase().charCodeAt(0) - 65;
    const c2 = m2[1].toUpperCase().charCodeAt(0) - 65;
    const r1 = Number(m1[2]);
    const r2 = Number(m2[2]);
    const vals = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
        vals.push(getCellNumeric(String.fromCharCode(65 + c), r, depth));
      }
    }
    return vals;
  };

  const computeFormula = (formula, depth = 0) => {
    let expr = formula.slice(1).trim();

    // Handle SUM(A1:D1) and AVERAGE(A1:D1)
    expr = expr.replace(/SUM\(([A-Z]\d+):([A-Z]\d+)\)/gi, (_, a, b) => {
      const vals = expandRange(a, b, depth);
      return String(vals.reduce((s, v) => s + v, 0));
    });

    expr = expr.replace(/AVERAGE\(([A-Z]\d+):([A-Z]\d+)\)/gi, (_, a, b) => {
      const vals = expandRange(a, b, depth);
      return vals.length ? String(vals.reduce((s, v) => s + v, 0) / vals.length) : "0";
    });

    // Replace individual cell references like B1, C3
    expr = expr.replace(/\b([A-Z])(\d+)\b/gi, (_, col, row) =>
      String(getCellNumeric(col, row, depth))
    );

    if (!/^[0-9+\-*/().\s]+$/.test(expr)) return 0;
    try {
      const val = Function(`"use strict"; return (${expr});`)();
      return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
    } catch {
      return 0;
    }
  };

  return grid.map((row) =>
    row.map((cell) => {
      const str = String(cell ?? "");
      if (!str.startsWith("=")) return str;
      return String(computeFormula(str));
    })
  );
}

export function FinancialSpreadsheetSandbox({ section, payload = {}, onChange }) {
  const columns = section?.config?.columns || ["Metric / Item", "Col B", "Col C", "Col D", "Col E", "Total (F)"];
  const [grid, setGrid] = useState(
    payload.grid ||
      section?.config?.initialGrid || [
        ["ARR / Output", "100", "125", "160", "210", "=SUM(B1:E1)"],
        ["Direct Cost", "35", "40", "48", "58", "=SUM(B2:E2)"],
        ["Net Contribution", "=B1-B2", "=C1-C2", "=D1-D2", "=E1-E2", "=SUM(B3:E3)"],
      ]
  );
  const [selectedCell, setSelectedCell] = useState({ r: 0, c: 1 });
  const [showFormulas, setShowFormulas] = useState(false);

  const computed = evaluateGrid(grid);

  const updateCell = (r, c, val) => {
    const nextGrid = grid.map((row, rIdx) =>
      row.map((cell, cIdx) => (rIdx === r && cIdx === c ? val : cell))
    );
    setGrid(nextGrid);
    const nextComputed = evaluateGrid(nextGrid);
    const formulaCount = nextGrid.flat().filter((x) => String(x).startsWith("=")).length;

    const summaryLines = nextComputed.map((row, idx) => `Row ${idx + 1}: ${row.join(" | ")}`).join("\n");
    onChange(
      `Financial / Prioritization Model (${formulaCount} dynamic formulas tracked):\n${summaryLines}`,
      { grid: nextGrid, computed: nextComputed, formulaCount }
    );
  };

  const addRow = () => {
    const nextGrid = [...grid, Array(columns.length).fill("")];
    setGrid(nextGrid);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161A26] p-2.5 rounded-xl border border-white/10">
        <div className="flex items-center gap-2 text-xs">
          <Calculator className="w-4 h-4 text-teal-400" />
          <span className="font-mono text-teal-300 font-bold">
            {String.fromCharCode(65 + selectedCell.c)}
            {selectedCell.r + 1}
          </span>
          <input
            value={grid[selectedCell.r]?.[selectedCell.c] ?? ""}
            onChange={(e) => updateCell(selectedCell.r, selectedCell.c, e.target.value)}
            placeholder="Enter value or formula (e.g. =SUM(B1:E1) or =B1*0.25)"
            className="w-72 sm:w-96 rounded-lg bg-black/35 border border-white/12 px-2.5 py-1 font-mono text-xs text-white focus:outline-none focus:border-teal-400"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormulas((s) => !s)}
            className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/14 text-xs text-slate-200 cursor-pointer"
          >
            {showFormulas ? "Show Computed Values" : "Audit Formulas (=)"}
          </button>
          <button
            type="button"
            onClick={addRow}
            className="px-2.5 py-1 rounded-lg bg-teal-500/20 text-teal-300 text-xs font-semibold cursor-pointer"
          >
            + Row
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#111521]">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-white/5 text-slate-300">
              <th className="p-2 border-b border-r border-white/10 w-10 text-center font-mono">#</th>
              {columns.map((col, idx) => (
                <th key={idx} className="p-2.5 border-b border-r border-white/10 text-left font-semibold">
                  <span className="text-[10px] font-mono text-teal-400 mr-1.5">
                    [{String.fromCharCode(65 + idx)}]
                  </span>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.map((row, rIdx) => (
              <tr key={rIdx} className="border-b border-white/6">
                <td className="p-2 border-r border-white/10 text-center font-mono text-slate-500 bg-white/3">
                  {rIdx + 1}
                </td>
                {columns.map((_, cIdx) => {
                  const raw = row[cIdx] ?? "";
                  const isFormula = String(raw).startsWith("=");
                  const isSelected = selectedCell.r === rIdx && selectedCell.c === cIdx;
                  return (
                    <td
                      key={cIdx}
                      onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                      className={`p-0 border-r border-white/8 ${
                        isSelected ? "ring-2 ring-teal-400 inset-0" : ""
                      }`}
                    >
                      <input
                        value={
                          isSelected || showFormulas
                            ? raw
                            : computed[rIdx]?.[cIdx] ?? raw
                        }
                        onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                        onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                        className={`w-full px-2.5 py-2 bg-transparent focus:outline-none font-mono text-xs ${
                          isFormula && !isSelected
                            ? "text-teal-300 font-semibold"
                            : "text-slate-100"
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
