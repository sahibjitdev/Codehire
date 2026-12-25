/**
 * Shared Origin Normalization & Validation for Express CORS and Socket.IO
 * Prevents silent WebSocket connection failures on Vercel preview URLs, custom subdomains,
 * or CLIENT_URL values configured with trailing slashes.
 */

export function normalizeOrigin(url = "") {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function buildAllowedOrigins(extra = []) {
  return [
    "http://localhost:5173",
    "http://localhost:4173",
    process.env.CLIENT_URL,
    process.env.CLIENT_URL_PREVIEW,
    ...extra,
  ]
    .filter(Boolean)
    .map(normalizeOrigin);
}

export function isOriginAllowed(origin, allowedOrigins = []) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  const normalizedList = allowedOrigins.map(normalizeOrigin);

  if (normalizedList.includes(normalized)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) return true;
  if (/^https:\/\/([a-z0-9-]+\.)?codehire\.cloud$/i.test(normalized)) return true;

  return false;
}
