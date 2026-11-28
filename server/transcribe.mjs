/**
 * Stage 3 /api/transcribe handler (shared by Express & Sites Worker).
 *
 * Security & privacy guarantees:
 * - Auth, same-origin, and rate-limiting are enforced by the transport route.
 * - Strict MIME whitelist, duration cap (<= 60s), and decoded audio byte cap (<= 2 MB).
 * - Default NO audio persistence: audio bytes are never written to disk or logged.
 * - Stage 3 does NOT procure or call any cloud ASR provider until explicitly configured.
 */

export const MAX_TRANSCRIBE_BYTES = 2 * 1024 * 1024;
export const MAX_TRANSCRIBE_DURATION_MS = 60_000;
export const MAX_TRANSCRIBE_BODY_BYTES = 3 * 1024 * 1024;
export const ALLOWED_AUDIO_MIME = [
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
];

export function asrConfiguration(env = {}) {
  const endpoint = String(env.ASR_ENDPOINT || "").trim();
  const apiKey = String(env.ASR_API_KEY || "").trim();
  if (!endpoint || !apiKey) return null;
  try {
    if (new URL(endpoint).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return { endpoint, apiKey };
}

function estimateBase64Bytes(base64) {
  const clean = base64.replace(/\s+/g, "");
  if (!clean || clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]+=*$/.test(clean)) {
    return -1;
  }
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.floor((clean.length * 3) / 4) - padding;
}

export async function handleTranscribePayload(body, env = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      status: 400,
      body: { code: "INVALID_AUDIO", stored: false, error: "音频请求格式不正确" },
    };
  }

  const mime = String(body.mimeType || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_AUDIO_MIME.includes(mime)) {
    return {
      status: 400,
      body: {
        code: "INVALID_AUDIO",
        stored: false,
        error: "不支持的音频格式",
      },
    };
  }

  if (
    body.durationMs !== undefined &&
    (typeof body.durationMs !== "number" ||
      !Number.isFinite(body.durationMs) ||
      body.durationMs <= 0)
  ) {
    return {
      status: 400,
      body: {
        code: "INVALID_AUDIO",
        stored: false,
        error: "音频时长参数不正确",
      },
    };
  }

  if (
    typeof body.durationMs === "number" &&
    body.durationMs > MAX_TRANSCRIBE_DURATION_MS
  ) {
    return {
      status: 413,
      body: {
        code: "AUDIO_TOO_LONG",
        stored: false,
        error: "单段录音不得超过 60 秒",
      },
    };
  }

  if (
    body.contextKey !== undefined &&
    (typeof body.contextKey !== "string" || body.contextKey.length > 160)
  ) {
    return {
      status: 400,
      body: {
        code: "INVALID_INPUT",
        stored: false,
        error: "上下文标识不正确",
      },
    };
  }

  if (typeof body.audioBase64 !== "string" || !body.audioBase64.trim()) {
    return {
      status: 400,
      body: {
        code: "INVALID_AUDIO",
        stored: false,
        error: "未收到有效音频内容",
      },
    };
  }

  const byteLength = estimateBase64Bytes(body.audioBase64);
  if (byteLength <= 0) {
    return {
      status: 400,
      body: {
        code: "INVALID_AUDIO",
        stored: false,
        error: "音频编码格式无效",
      },
    };
  }
  if (byteLength > MAX_TRANSCRIBE_BYTES) {
    return {
      status: 413,
      body: {
        code: "AUDIO_TOO_LARGE",
        stored: false,
        error: "音频体积超过 2MB 上限，请缩短录音后重试",
      },
    };
  }

  // Never store audio on disk; verify whether an external ASR engine is configured.
  const config = asrConfiguration(env);
  if (!config) {
    return {
      status: 503,
      body: {
        code: "ASR_NOT_CONFIGURED",
        stored: false,
        error:
          "本阶段暂未接入云端 ASR，音频未保存；请先使用浏览器语音听写或文字拆科",
      },
    };
  }

  // Reserved for future vetted ASR integration; never persists audio.
  return {
    status: 501,
    body: {
      code: "ASR_NOT_ENABLED",
      stored: false,
      error: "云端转写通道尚未启用，音频未保存",
    },
  };
}
