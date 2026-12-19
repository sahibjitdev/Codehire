/**
 * Isolated Client Web Worker for Instant JS, TypeScript, and Python (Pyodide WASM) Feedback
 * Network APIs (fetch, XMLHttpRequest, WebSocket) are explicitly shadowed inside JS user execution.
 */

import ts from "typescript";

let pyodideInstance = null;

async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  const pyodideModule = await import(
    /* @vite-ignore */ "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.mjs"
  );
  pyodideInstance = await pyodideModule.loadPyodide({
    indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/",
  });
  return pyodideInstance;
}

function extractJsFnName(code) {
  const fnDecl = code.match(/function\s+([a-zA-Z_$][\w$]*)\s*\(/);
  if (fnDecl) return fnDecl[1];
  const arrowDecl = code.match(/(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:async\s*)?\(/);
  if (arrowDecl) return arrowDecl[1];
  return null;
}

function extractPythonFnName(code) {
  const match = code.match(/def\s+([a-zA-Z_][\w]*)\s*\(/);
  return match ? match[1] : null;
}

async function runPythonTests(code, testCases) {
  const pyodide = await ensurePyodide();
  const fnName = extractPythonFnName(code);
  const results = [];

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    if (tc.isHidden) {
      results.push({
        testIndex: i + 1,
        input: "[Hidden Edge Case]",
        expectedOutput: "[Hidden]",
        actualOutput: "[Verified on Submit]",
        passed: null,
        isHidden: true,
        error: "",
      });
      continue;
    }

    const start = performance.now();
    try {
      let stdout = "";
      pyodide.setStdout({ batched: (msg) => { stdout += msg + "\n"; } });
      await pyodide.runPythonAsync(code);

      let actual = "";
      if (fnName) {
        pyodide.globals.set("__raw_input__", tc.input);
        const pyRes = await pyodide.runPythonAsync(`
import json
try:
    _parsed = json.loads(__raw_input__)
except Exception:
    _parsed = __raw_input__

if isinstance(_parsed, list) and ${fnName}.__code__.co_argcount > 1:
    _out = ${fnName}(*_parsed)
else:
    _out = ${fnName}(_parsed)
json.dumps(_out) if isinstance(_out, (dict, list, bool)) else str(_out)
`);
        actual = String(pyRes ?? "").trim();
      } else {
        actual = stdout.trim();
      }

      const expected = String(tc.expectedOutput ?? "").trim();
      let passed = actual === expected;
      if (!passed) {
        try {
          passed = JSON.stringify(JSON.parse(actual)) === JSON.stringify(JSON.parse(expected));
        } catch {
          // ignore
        }
      }

      results.push({
        testIndex: i + 1,
        input: tc.input,
        expectedOutput: expected,
        actualOutput: actual,
        passed,
        isHidden: false,
        executionTimeMs: Math.round(performance.now() - start),
        error: "",
      });
    } catch (err) {
      results.push({
        testIndex: i + 1,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: "",
        passed: false,
        isHidden: false,
        executionTimeMs: Math.round(performance.now() - start),
        error: err.message || String(err),
      });
    }
  }
  return results;
}

function runJsOrTsTests(rawCode, language, testCases) {
  const jsCode =
    language === "typescript"
      ? ts.transpileModule(rawCode, {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
        }).outputText
      : rawCode;

  const fnName = extractJsFnName(jsCode);
  const results = [];

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    if (tc.isHidden) {
      results.push({
        testIndex: i + 1,
        input: "[Hidden Edge Case]",
        expectedOutput: "[Hidden]",
        actualOutput: "[Verified Server-Side on Submit]",
        passed: null,
        isHidden: true,
        error: "",
      });
      continue;
    }

    const start = performance.now();
    try {
      const logs = [];
      const mockConsole = {
        log: (...a) => logs.push(a.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ")),
        error: (...a) => logs.push(a.map(String).join(" ")),
        warn: (...a) => logs.push(a.map(String).join(" ")),
      };

      let parsedInput;
      let isArgs = false;
      try {
        parsedInput = JSON.parse(tc.input);
        isArgs = Array.isArray(parsedInput);
      } catch {
        parsedInput = tc.input;
      }

      const callExpr = fnName
        ? `if (typeof ${fnName} === "function") { return (__isArgs__ && ${fnName}.length > 1) ? ${fnName}(...__input__) : ${fnName}(__input__); }`
        : "";

      // Shadow network & worker globals to prevent exfiltration
      const body = `
        "use strict";
        const fetch = undefined;
        const XMLHttpRequest = undefined;
        const WebSocket = undefined;
        const importScripts = undefined;
        const console = __console__;
        const input = __input__;
        ${jsCode}
        ${callExpr}
      `;

      const runner = new Function("__console__", "__input__", "__isArgs__", body);
      const ret = runner(mockConsole, parsedInput, isArgs);
      const actual =
        ret !== undefined
          ? typeof ret === "object"
            ? JSON.stringify(ret)
            : String(ret)
          : logs.join("\n").trim();

      const expected = String(tc.expectedOutput ?? "").trim();
      let passed = actual.trim() === expected;
      if (!passed) {
        try {
          passed = JSON.stringify(JSON.parse(actual)) === JSON.stringify(JSON.parse(expected));
        } catch {
          // ignore
        }
      }

      results.push({
        testIndex: i + 1,
        input: tc.input,
        expectedOutput: expected,
        actualOutput: actual,
        passed,
        isHidden: false,
        executionTimeMs: Math.round((performance.now() - start) * 100) / 100,
        error: "",
      });
    } catch (err) {
      results.push({
        testIndex: i + 1,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        actualOutput: "",
        passed: false,
        isHidden: false,
        executionTimeMs: Math.round(performance.now() - start),
        error: err.message || String(err),
      });
    }
  }

  return results;
}

self.onmessage = async (e) => {
  const { code = "", language = "javascript", testCases = [] } = e.data || {};
  try {
    const lang = String(language).toLowerCase();
    const results =
      lang === "python"
        ? await runPythonTests(code, testCases)
        : runJsOrTsTests(code, lang, testCases);
    self.postMessage({ results });
  } catch (err) {
    self.postMessage({
      results: [
        {
          testIndex: 1,
          input: "",
          expectedOutput: "",
          actualOutput: "",
          passed: false,
          error: err.message || "Sandbox worker error",
        },
      ],
    });
  }
};
