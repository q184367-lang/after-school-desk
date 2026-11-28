import { generateDaily } from "./ai.mjs";

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc/i,
  /^\[?fd/i,
];

export function isAllowedUpstreamUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes(".")) return false;
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) return false;
  return true;
}

export function resolveUpstreamEndpoint(apiType, apiBase) {
  const clean = String(apiBase || "").trim().replace(/\/+$/, "");
  if (apiType === "anthropic") {
    if (/\/messages$/i.test(clean)) return clean;
    if (/\/v\d+$/i.test(clean)) return `${clean}/messages`;
    return `${clean}/v1/messages`;
  }
  if (/\/chat\/completions$/i.test(clean)) return clean;
  if (/(\/v\d+|\/openai|\/compatible-mode\/v\d+)$/i.test(clean)) {
    return `${clean}/chat/completions`;
  }
  return `${clean}/v1/chat/completions`;
}

function normalizeOpenAiBaseForDaily(apiBase) {
  const clean = String(apiBase || "").trim().replace(/\/+$/, "");
  if (/\/chat\/completions$/i.test(clean)) {
    return clean.replace(/\/chat\/completions$/i, "");
  }
  if (/(\/v\d+|\/openai|\/compatible-mode\/v\d+)$/i.test(clean)) {
    return clean;
  }
  return `${clean}/v1`;
}

function validateProviderInput(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { error: "AI 配置格式不正确" };
  }
  const apiType = input.apiType === "anthropic" ? "anthropic" : "openai";
  const apiBase = typeof input.apiBase === "string" ? input.apiBase.trim() : "";
  const apiModel =
    typeof input.apiModel === "string" ? input.apiModel.trim() : "";
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  if (!apiBase || !apiModel || !apiKey) {
    return { error: "请完整填写 API 地址、模型名称和 API Key" };
  }
  if (apiBase.length > 300 || apiModel.length > 120 || apiKey.length > 300) {
    return { error: "API 配置字段过长" };
  }
  if (!isAllowedUpstreamUrl(apiBase)) {
    return { error: "API 地址仅支持公网 HTTPS 域名" };
  }
  return { apiType, apiBase, apiModel, apiKey };
}

export async function testCustomProvider(input) {
  const validated = validateProviderInput(input);
  if ("error" in validated) {
    return { status: 400, body: { ok: false, error: validated.error } };
  }
  const endpoint = resolveUpstreamEndpoint(validated.apiType, validated.apiBase);
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const isAnthropic = validated.apiType === "anthropic";
    const headers = isAnthropic
      ? {
          "Content-Type": "application/json",
          "x-api-key": validated.apiKey,
          "anthropic-version": "2023-06-01",
        }
      : {
          "Content-Type": "application/json",
          Authorization: `Bearer ${validated.apiKey}`,
        };
    const payload = isAnthropic
      ? {
          model: validated.apiModel,
          max_tokens: 16,
          messages: [{ role: "user", content: "只回复四个字：连接成功" }],
        }
      : {
          model: validated.apiModel,
          max_tokens: 16,
          temperature: 0,
          messages: [{ role: "user", content: "只回复四个字：连接成功" }],
        };
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const upstreamMsg =
        typeof data?.error?.message === "string"
          ? data.error.message
          : typeof data?.message === "string"
            ? data.message
            : "";
      const safeError =
        response.status === 401 || response.status === 403
          ? "API Key 无效或无该模型权限"
          : response.status === 404
            ? "模型不存在或 API 地址路径有误"
            : upstreamMsg
              ? upstreamMsg.replaceAll(validated.apiKey, "***").slice(0, 140)
              : `上游服务商返回错误 (${response.status})`;
      return {
        status: 200,
        body: { ok: false, error: safeError },
      };
    }
    const reply = isAnthropic
      ? data?.content?.[0]?.text
      : data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return {
        status: 200,
        body: { ok: false, error: "服务商返回内容为空，请确认模型名称正确" },
      };
    }
    return {
      status: 200,
      body: {
        ok: true,
        latencyMs: Date.now() - started,
        reply: reply.trim().slice(0, 40),
      },
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      status: 200,
      body: {
        ok: false,
        error: isTimeout
          ? "连接超时，请检查网络或更换服务商地址"
          : "无法连接目标 API 服务商，请检查网络或地址是否正确",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function callCustomDaily(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { status: 400, body: { code: "INVALID_INPUT", error: "请求格式不正确" } };
  }
  const validated = validateProviderInput(body.provider);
  if ("error" in validated) {
    return { status: 400, body: { code: "INVALID_INPUT", error: validated.error } };
  }
  const payload = body.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { status: 400, body: { code: "INVALID_INPUT", error: "缺少反馈生成内容" } };
  }

  if (validated.apiType === "openai") {
    return generateDaily(payload, {
      AI_API_KEY: validated.apiKey,
      AI_BASE_URL: normalizeOpenAiBaseForDaily(validated.apiBase),
      AI_MODEL: validated.apiModel,
      AI_BACKUP_MODEL: validated.apiModel,
    });
  }

  // Anthropic direct adapter
  const endpoint = resolveUpstreamEndpoint("anthropic", validated.apiBase);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const systemPrompt =
      "你是晚托班老师的家长反馈文案助手。请严格只根据老师提供的当日观察事实生成自然、真诚、简练的家长反馈；禁止编造任何未记录的学科、题号、分数或行为细节，禁止使用 Markdown 格式，禁止空洞套话。";
    const userPrompt = JSON.stringify({
      name: payload.name || "",
      operation: payload.operation || "generate",
      style: payload.style || "自然亲切",
      length: payload.length || "简短",
      instruction: payload.instruction || "",
      draft: payload.feedback?.text || "",
      record: payload.feedback?.record || {},
    });
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": validated.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: validated.apiModel,
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        status: 502,
        body: {
          code: response.status === 401 || response.status === 403 ? "MODEL_AUTH_ERROR" : "MODELS_UNAVAILABLE",
          error:
            response.status === 401 || response.status === 403
              ? "API Key 或模型权限无效"
              : "AI 服务暂不可用，请稍后重试",
        },
      };
    }
    const text = data?.content?.[0]?.text;
    if (typeof text !== "string" || !text.trim()) {
      return {
        status: 502,
        body: { code: "MODELS_UNAVAILABLE", error: "AI 未返回有效文案，请重试" },
      };
    }
    return {
      status: 200,
      body: { text: text.trim(), model: validated.apiModel },
    };
  } catch {
    return {
      status: 502,
      body: { code: "MODELS_UNAVAILABLE", error: "连接 AI 服务失败，请稍后重试" },
    };
  } finally {
    clearTimeout(timer);
  }
}
