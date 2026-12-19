/**
 * Zero-Auth Anti-Fraud & Behavioral Telemetry Analyzer (Section 10)
 * Evaluates fingerprint reuse, paste bursts, impossible completion velocity, and tab switching.
 */

export function evaluateAntiFraud({
  telemetry = {},
  timeTakenSeconds = 0,
  timeLimitMinutes = 45,
  totalContentLength = 0,
  duplicateFingerprintCount = 0,
}) {
  const flags = [];
  let riskScore = 0;

  if (duplicateFingerprintCount > 0) {
    flags.push({
      code: "DUPLICATE_DEVICE_FINGERPRINT",
      severity: "high",
      description: `Device fingerprint matched ${duplicateFingerprintCount} prior session(s) on this challenge link.`,
    });
    riskScore += 35;
  }

  const pasteCount = Number(telemetry.pasteCount || 0);
  if (pasteCount >= 6) {
    flags.push({
      code: "HIGH_CLIPBOARD_PASTE_FREQUENCY",
      severity: pasteCount >= 12 ? "high" : "medium",
      description: `Detected ${pasteCount} clipboard paste events during the session.`,
    });
    riskScore += pasteCount >= 12 ? 30 : 18;
  }

  const tabSwitches = Number(telemetry.tabSwitches || 0);
  if (tabSwitches >= 8) {
    flags.push({
      code: "EXCESSIVE_TAB_FOCUS_LOSS",
      severity: tabSwitches >= 15 ? "high" : "medium",
      description: `Candidate left the challenge tab ${tabSwitches} times.`,
    });
    riskScore += tabSwitches >= 15 ? 25 : 14;
  }

  const expectedMinSeconds = Math.max(90, timeLimitMinutes * 60 * 0.08);
  if (timeTakenSeconds > 0 && timeTakenSeconds < expectedMinSeconds && totalContentLength > 600) {
    flags.push({
      code: "IMPOSSIBLE_COMPLETION_VELOCITY",
      severity: "high",
      description: `Submitted ${totalContentLength} characters in only ${timeTakenSeconds}s (<8% of allocated time).`,
    });
    riskScore += 30;
  }

  const typingWpm = Number(telemetry.typingWpm || 0);
  if (typingWpm > 175) {
    flags.push({
      code: "ANOMALOUS_TYPING_SPEED",
      severity: "medium",
      description: `Measured burst typing rate of ${typingWpm} WPM suggests bulk external insertion.`,
    });
    riskScore += 18;
  }

  return {
    fraudFlags: flags,
    fraudRiskScore: Math.min(100, riskScore),
  };
}
