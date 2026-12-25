/**
 * SSRF-Hardened & HMAC-Signed Outbound Webhook Dispatcher
 * Blocks loopback, private RFC1918, link-local (169.254.0.0/16 cloud metadata), and IPv6 local targets.
 */

import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { Integration } from "../models/index.js";
import { getJwtSecret } from "../socket.js";

function isPrivateOrReservedIp(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true; // Cloud metadata SSRF vector
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true; // CGNAT
    if (parts[0] >= 224) return true; // Multicast / reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (
      lower === "::1" ||
      lower === "::" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:192.168.") ||
      lower.startsWith("::ffff:169.254.")
    ) {
      return true;
    }
  }
  return false;
}

export async function validateSafeWebhookTarget(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid webhook URL format");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Webhook URL must use https:// (or http:// in non-prod)");
  }
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    throw new Error("Production webhook URLs must use https://");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Internal or loopback webhook hosts are blocked by SSRF policy");
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private or loopback IP addresses are blocked by SSRF policy");
    }
    return parsed.toString();
  }

  const records = await dns.lookup(host, { all: true });
  if (!records.length) {
    throw new Error(`Unable to resolve webhook hostname: ${host}`);
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error("Webhook hostname resolves to a private/internal IP (blocked by SSRF policy)");
    }
  }

  return parsed.toString();
}

export async function dispatchWebhookUrl(webhookUrl, eventName, payload) {
  const start = Date.now();
  try {
    const safeUrl = await validateSafeWebhookTarget(webhookUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const bodyObj = safeUrl.includes("hooks.slack.com")
        ? {
            text: `⚡ *CodeHire [${eventName}]*: ${payload.summary || JSON.stringify(payload)}`,
          }
        : {
            event: eventName,
            timestamp: new Date().toISOString(),
            data: payload,
          };

      const serialized = JSON.stringify(bodyObj);
      const signature = crypto
        .createHmac("sha256", getJwtSecret())
        .update(serialized)
        .digest("hex");

      const res = await fetch(safeUrl, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-CodeHire-Event": eventName,
          "X-CodeHire-Signature": `sha256=${signature}`,
        },
        body: serialized,
        signal: controller.signal,
      });

      return {
        ok: res.ok,
        status: res.status,
        latencyMs: Date.now() - start,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      error: err.message,
    };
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
