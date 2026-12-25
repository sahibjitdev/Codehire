/**
 * Isolated Worker Thread for Node VM JavaScript/TypeScript Execution
 * Keeps infinite loops and heavy CPU computation off the main Express & Socket.IO event loop.
 */

import { parentPort, workerData } from "node:worker_threads";
import vm from "node:vm";

function extractPrimaryFunctionName(code) {
  const fnDecl = code.match(/function\s+([a-zA-Z_$][\w$]*)\s*\(/);
  if (fnDecl) return fnDecl[1];
  const arrowDecl = code.match(/(?:const|let|var)\s+([a-zA-Z_$][\w$]*)\s*=\s*(?:async\s*)?\(/);
  if (arrowDecl) return arrowDecl[1];
  return null;
}

function runTestSuite({ executableCode, testCases = [], timeoutMs = 1500 }) {
  const fnName = extractPrimaryFunctionName(executableCode);

  return testCases.map((tc, index) => {
    const start = performance.now();
    const logs = [];

    const sandbox = Object.create(null);
    sandbox.console = Object.freeze({
      log: (...args) =>
        logs.push(args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ")),
      error: (...args) => logs.push(args.map(String).join(" ")),
      warn: (...args) => logs.push(args.map(String).join(" ")),
    });
    sandbox.Math = Math;
    sandbox.JSON = JSON;
    sandbox.Array = Array;
    sandbox.Object = Object;
    sandbox.String = String;
    sandbox.Number = Number;
    sandbox.Boolean = Boolean;
    sandbox.Date = Date;
    sandbox.RegExp = RegExp;
    sandbox.Map = Map;
    sandbox.Set = Set;
    sandbox.Error = Error;
    sandbox.parseInt = parseInt;
    sandbox.parseFloat = parseFloat;
    sandbox.isNaN = isNaN;
    sandbox.isFinite = isFinite;

    let parsedInput;
    let isArgsArray = false;
    try {
      parsedInput = JSON.parse(tc.input);
      isArgsArray = Array.isArray(parsedInput);
    } catch {
      parsedInput = tc.input;
    }

    sandbox.__INPUT__ = parsedInput;
    sandbox.__IS_ARGS__ = isArgsArray;

    const invocationSnippet = fnName
      ? `typeof ${fnName} === "function" ? (__IS_ARGS__ && ${fnName}.length > 1 ? ${fnName}(...__INPUT__) : ${fnName}(__INPUT__)) : undefined`
      : "undefined";

    const wrappedScript = `
      "use strict";
      ${executableCode}
      ;(${invocationSnippet});
    `;

    try {
      const context = vm.createContext(sandbox, {
        codeGeneration: { strings: false, wasm: false },
      });
      const script = new vm.Script(wrappedScript);
      const returnVal = script.runInContext(context, { timeout: timeoutMs });
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;

      let actual = "";
      if (returnVal !== undefined) {
        actual = typeof returnVal === "object" ? JSON.stringify(returnVal) : String(returnVal);
      } else {
        actual = logs.join("\n").trim();
      }

      const expected = String(tc.expectedOutput ?? "").trim();
      let passed = actual.trim() === expected;
      if (!passed) {
        try {
          passed = JSON.stringify(JSON.parse(actual)) === JSON.stringify(JSON.parse(expected));
        } catch {
          // keep string match
        }
      }

      return {
        testIndex: index + 1,
        input: tc.isHidden ? "[Hidden Edge Case]" : tc.input,
        expectedOutput: tc.isHidden ? "[Hidden]" : expected,
        actualOutput: tc.isHidden ? (passed ? "[Matched]" : "[Mismatch]") : actual,
        passed,
        isHidden: Boolean(tc.isHidden),
        executionTimeMs: elapsedMs,
        error: "",
      };
    } catch (err) {
      return {
        testIndex: index + 1,
        input: tc.isHidden ? "[Hidden Edge Case]" : tc.input,
        expectedOutput: tc.isHidden ? "[Hidden]" : tc.expectedOutput,
        actualOutput: "",
        passed: false,
        isHidden: Boolean(tc.isHidden),
        executionTimeMs: Math.round(performance.now() - start),
        error: err.message || "Execution error",
      };
    }
  });
}

const results = runTestSuite(workerData || {});
parentPort?.postMessage({ results });
