/**
 * Real Outbound Webhook Dispatcher for Connected Integrations
 * Sends genuine JSON POST payloads to Slack, Teams, Zapier, Greenhouse, Lever, etc.
 */

import { Integration } from "../models/index.js";

export async function dispatchWebhookUrl(webhookUrl, eventName, payload) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const body =
      webhookUrl.includes("hooks.slack.com")
        ? {
            text: `⚡ *CodeHire [${eventName}]*: ${payload.summary || JSON.stringify(payload)}`,
          }
        : {
            event: eventName,
            timestamp: new Date().toISOString(),
            data: payload,
          };

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CodeHire-Event": eventName,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    return {
      ok: res.ok,
      status: res.status,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      error: err.message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function dispatchOrgWebhooks(orgId, eventName, payload) {
  try {
    const active = await Integration.find({
      orgId,
      isConnected: true,
      webhookUrl: { $ne: "" },
    });
    if (!active.length) return;

    await Promise.allSettled(
      active.map(async (integration) => {
        const res = await dispatchWebhookUrl(integration.webhookUrl, eventName, payload);
        if (res.ok) {
          integration.lastSyncedAt = new Date();
          await integration.save();
        }
      })
    );
  } catch (err) {
    console.warn("Outbound webhook error:", err.message);
  }
}
