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

/** Sites worker: Cloudflare's client IP, otherwise one shared bucket. Never X-Forwarded-For. */
export function workerClientIp(headers) {
  const cf = read(headers, "cf-connecting-ip").split(",")[0].trim();
  return cf || "unknown";
}

export function clientIp(headers, options = {}) {
  const cf = read(headers, "cf-connecting-ip").split(",")[0].trim();
  if (cf) return cf;
  // X-Forwarded-For is client-controlled unless a trusted proxy wrote it.
  if (options.trustForwarded) {
    const forwarded = read(headers, "x-forwarded-for").split(",")[0].trim();
    if (forwarded) return forwarded;
    const real = read(headers, "x-real-ip").trim();
    if (real) return real;
  }
  if (options.socketAddress) return String(options.socketAddress);
  if (options.trustForwarded !== false && !options.socketAddress) {
    const forwarded = read(headers, "x-forwarded-for").split(",")[0].trim();
    if (forwarded) return forwarded;
  }
  return options.socketAddress || "unknown";
}

function evict(now) {
  for (const [key, times] of buckets) {
    const recent = times.filter((time) => now - time < WINDOW_MS);
    if (recent.length) buckets.set(key, recent);
    else buckets.delete(key);
  }
}

export function allowRequest(ip, now = Date.now()) {
  evict(now);
  const recent = buckets.get(ip) || [];
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  buckets.set(ip, recent);
  return true;
}

export function rateLimitSize() {
  return buckets.size;
}

export function resetRateLimits() {
  buckets.clear();
}
