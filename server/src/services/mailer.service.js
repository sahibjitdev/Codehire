/**
 * Lightweight Zero-Bloat Transactional Email Dispatcher
 * - Supports Resend HTTP API when RESEND_API_KEY is configured (zero native SMTP deps).
 * - Falls back to structured JSON outbox logging in development when unconfigured.
 */

export async function sendTransactionalEmail({ to, subject, html, text }) {
  if (!to) return { sent: false, provider: "skipped" };

  if (process.env.RESEND_API_KEY) {
    try {
      const from = process.env.EMAIL_FROM || "CodeHire <noreply@codehire.cloud>";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      });
      return { sent: res.ok, provider: "resend", status: res.status };
    } catch (err) {
      console.warn("Resend email delivery error:", err.message);
      return { sent: false, provider: "resend", error: err.message };
    }
  }

  if (!process.env.VITEST) {
    console.log(`📧 [Transactional Outbox] To: ${to} | Subject: ${subject}`);
  }
  return { sent: true, provider: "console-outbox" };
}
