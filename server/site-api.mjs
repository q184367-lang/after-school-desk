import { aiConfiguration, generateDaily } from "./ai.mjs";
import { generateSiteWeekly } from "./site-weekly.mjs";
import {
  handleTranscribePayload,
  MAX_TRANSCRIBE_BODY_BYTES,
} from "./transcribe.mjs";
import { allowRequest, workerClientIp } from "./rate-limit.mjs";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// This Worker is deployed only behind the existing owner-private Sites access gate.
// Sites validates both browser sign-in and service authorization before dispatch.
export async function handleSiteApi(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/ai/status" && request.method === "GET") {
    const config = aiConfiguration(env);
    return json({ configured: !!config });
  }
  if (url.pathname === "/api/ai/provider/status" && request.method === "GET") {
    const config = aiConfiguration(env);
    return json({
      state: config ? "verified" : "unconfigured",
      mode: config ? "env" : "none",
      customEnabled: false,
      authenticated: true,
      requiresToken: false,
      providerLabel: config ? config.providerLabel || "服务端托管 AI" : "",
      apiType: config ? config.apiType : undefined,
      apiModel: config ? config.models[0] || "" : "",
      allowedProviders: [],
    });
  }
  if (["/api/polish", "/api/site-weekly", "/api/transcribe"].includes(url.pathname)) {
    const isTranscribe = url.pathname === "/api/transcribe";
    if (!allowRequest(workerClientIp(request.headers)))
      return json(
        {
          code: "RATE_LIMITED",
          ...(isTranscribe ? { stored: false } : {}),
          error: "操作较频繁，请稍后重试",
        },
        429,
      );
    if (request.method !== "POST")
      return json({ code: "METHOD_NOT_ALLOWED", error: "请使用 POST" }, 405);
    const origin = request.headers.get("Origin");
    if (
      (origin && origin !== url.origin) ||
      request.headers.get("Sec-Fetch-Site") === "cross-site"
    )
      return json(
        { code: "CROSS_SITE_REQUEST", error: "请在工作台内重试" },
        403,
      );
    if (
      !request.headers
        .get("Content-Type")
        ?.toLowerCase()
        .startsWith("application/json")
    )
      return json({ code: "INVALID_INPUT", error: "请求格式不正确" }, 400);
    if (!isTranscribe && !aiConfiguration(env))
      return json(
        { code: "AI_NOT_CONFIGURED", error: "AI 未配置，请使用基础模板" },
        503,
      );
    const maxBytes = isTranscribe ? MAX_TRANSCRIBE_BODY_BYTES : 64 * 1024;
    const reader = request.body?.getReader();
    let size = 0,
      text = "";
    const decoder = new TextDecoder();
    if (reader)
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBytes) {
            await reader.cancel();
            return json(
              {
                code: isTranscribe ? "AUDIO_TOO_LARGE" : "REQUEST_TOO_LARGE",
                ...(isTranscribe ? { stored: false } : {}),
                error: isTranscribe
                  ? "音频体积超过上限，请缩短录音后重试"
                  : "记录过长，请精简后重试",
              },
              413,
            );
          }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      } catch {
        return json({ code: "INVALID_INPUT", error: "请求读取失败" }, 400);
      }
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ code: "INVALID_INPUT", error: "请求格式不正确" }, 400);
    }
    const result = isTranscribe
      ? await handleTranscribePayload(body, env)
      : url.pathname === "/api/site-weekly"
        ? await generateSiteWeekly(body, env)
        : await generateDaily(body, env);
    return json(result.body, result.status);
  }
  if (
    url.pathname.startsWith("/api/internal/") ||
    url.pathname === "/api/weekly"
  )
    return json(
      { error: "云端成长数据服务未开启，请使用本机保存和规则周报" },
      503,
    );
  return json({ error: "接口不存在" }, 404);
}
