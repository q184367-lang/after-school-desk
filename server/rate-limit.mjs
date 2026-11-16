// In-memory, best-effort limit. Each process or Worker isolate has its own map,
// and isolates do not share counters. A client can exceed 10 requests per
// minute when requests land on different instances. This is not a global quota.

const WINDOW_MS = 60_000;
const LIMIT = 10;
const buckets = new Map();

function read(headers, name) {
  if (headers && typeof headers.get === "function") return headers.get(name) || "";
  if (!headers) return "";
  return headers[name] || headers[name.toLowerCase()] || "";
}

export function clientIp(headers) {
  const cf = read(headers, "cf-connecting-ip").split(",")[0].trim();
  if (cf) return cf;
  const forwarded = read(headers, "x-forwarded-for").split(",")[0].trim();
  if (forwarded) return forwarded;
  const real = read(headers, "x-real-ip").trim();
  if (real) return real;
  return "unknown";
}

export function allowRequest(ip, now = Date.now()) {
  const recent = (buckets.get(ip) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= LIMIT) {
    buckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  buckets.set(ip, recent);
  return true;
}

export function resetRateLimits() {
  buckets.clear();
}
