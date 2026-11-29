import { randomUUID } from "node:crypto";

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

export const REGISTERED_PROVIDERS = [
  {
    id: "deepseek",
    label: "DeepSeek",
    apiType: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
  },
  {
    id: "tongyi",
    label: "通义千问",
    apiType: "openai",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
  },
  {
    id: "kimi",
    label: "Kimi",
    apiType: "openai",
    baseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
  },
  {
    id: "glm",
    label: "智谱 GLM",
    apiType: "openai",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
  },
  {
    id: "doubao",
    label: "豆包",
    apiType: "openai",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-1-5-lite-32k-250115",
  },
  {
    id: "openai",
    label: "OpenAI",
    apiType: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
  },
  {
    id: "claude",
    label: "Claude",
    apiType: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
  },
  {
    id: "gemini",
    label: "Gemini",
    apiType: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    apiType: "openai",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "Qwen/Qwen2.5-7B-Instruct",
  },
  {
    id: "step",
    label: "阶跃星辰",
    apiType: "openai",
    baseUrl: "https://api.stepfun.com/v1",
    defaultModel: "step-1-flash",
  },
  {
    id: "groq",
    label: "Groq",
    apiType: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
  },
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
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!host || !host.includes(".")) return false;
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) return false;
  return true;
}

function normalizeBase(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function getMaintainerAllowedEndpoints(env = {}) {
  const raw = typeof env?.ALLOWED_AI_ENDPOINTS === "string" ? env.ALLOWED_AI_ENDPOINTS : "";
  if (!raw.trim()) return [];
  return raw
    .split(",")
    .map((item) => normalizeBase(item))
    .filter((item) => isAllowedUpstreamUrl(item));
}

export function getAllowedProviders(env = {}) {
  const extraEndpoints = getMaintainerAllowedEndpoints(env);
  const list = REGISTERED_PROVIDERS.map((p) => ({
    id: p.id,
    label: p.label,
    apiType: p.apiType,
    baseUrl: p.baseUrl,
    defaultModel: p.defaultModel,
  }));
  if (extraEndpoints.length > 0) {
    list.push({
      id: "custom",
      label: "维护方登记端点",
      apiType: "openai",
      baseUrl: extraEndpoints[0],
      defaultModel: "",
      allowedBases: extraEndpoints,
    });
  }
  return list;
}

export function resolveUpstreamEndpoint(apiType, apiBase) {
  const clean = normalizeBase(apiBase);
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

export function validateRegisteredProviderInput(input, env = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { code: "INVALID_INPUT", error: "AI 配置格式不正确" };
  }
  const providerId =
    typeof input.providerId === "string" ? input.providerId.trim() : "";
  const apiModel =
    typeof input.apiModel === "string" ? input.apiModel.trim() : "";
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  const suppliedBase =
    typeof input.apiBase === "string" ? normalizeBase(input.apiBase) : "";

  if (!providerId || !apiModel || !apiKey) {
    return {
      code: "INVALID_INPUT",
      error: "请完整选择服务商并填写模型名称与 API Key",
    };
  }
  if (apiModel.length > 120 || apiKey.length > 300 || suppliedBase.length > 300) {
    return { code: "INVALID_INPUT", error: "API 配置字段过长" };
  }

  const registered = REGISTERED_PROVIDERS.find((p) => p.id === providerId);
  if (registered) {
    // Reject mismatched custom URLs on built-in presets before making any outbound call.
    if (suppliedBase && suppliedBase !== normalizeBase(registered.baseUrl)) {
      return {
        code: "UNREGISTERED_ENDPOINT",
        error: `服务商 ${registered.label} 仅允许使用登记端点，禁止任意改写地址`,
      };
    }
    if (!isAllowedUpstreamUrl(registered.baseUrl)) {
      return { code: "UNREGISTERED_ENDPOINT", error: "端点未通过安全校验" };
    }
    return {
      providerId: registered.id,
      providerLabel: registered.label,
      apiType: registered.apiType,
      apiBase: registered.baseUrl,
      apiModel,
      apiKey,
    };
  }

  // Only maintainer-registered extra endpoints via ALLOWED_AI_ENDPOINTS are allowed for custom
  if (providerId === "custom") {
    const allowedExtras = getMaintainerAllowedEndpoints(env);
    if (!suppliedBase || !allowedExtras.includes(suppliedBase)) {
      return {
        code: "UNREGISTERED_ENDPOINT",
        error: "该自定义 API 地址未在服务端 ALLOWED_AI_ENDPOINTS 白名单中登记",
      };
    }
    const apiType = input.apiType === "anthropic" ? "anthropic" : "openai";
    return {
      providerId: "custom",
      providerLabel: "自定义登记端点",
      apiType,
      apiBase: suppliedBase,
      apiModel,
      apiKey,
    };
  }

  return {
    code: "UNREGISTERED_PROVIDER",
    error: "所选服务商未在服务端白名单中登记",
  };
}

export async function testRegisteredProvider(input, env = {}) {
  const validated = validateRegisteredProviderInput(input, env);
  if ("error" in validated) {
    return {
      status: 400,
      body: { ok: false, code: validated.code, error: validated.error },
    };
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
      redirect: "error",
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
            ? "模型不存在或服务商接口路径不匹配"
            : upstreamMsg
              ? upstreamMsg.replaceAll(validated.apiKey, "***").slice(0, 140)
              : `上游服务商返回错误 (${response.status})`;
      return {
        status: 200,
        body: { ok: false, code: "UPSTREAM_ERROR", error: safeError },
      };
    }
    const reply = isAnthropic
      ? data?.content?.find((part) => part?.type === "text")?.text ??
        data?.content?.[0]?.text
      : data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return {
        status: 200,
        body: {
          ok: false,
          code: "EMPTY_RESPONSE",
          error: "服务商返回内容为空，请确认模型名称正确",
        },
      };
    }
    const verifiedAt = new Date().toISOString();
    const configId = randomUUID();
    return {
      status: 200,
      verifiedRecord: {
        configId,
        providerId: validated.providerId,
        providerLabel: validated.providerLabel,
        apiType: validated.apiType,
        apiBase: validated.apiBase,
        apiModel: validated.apiModel,
        apiKey: validated.apiKey,
        verifiedAt,
      },
      body: {
        ok: true,
        configId,
        providerId: validated.providerId,
        providerLabel: validated.providerLabel,
        apiType: validated.apiType,
        apiModel: validated.apiModel,
        verifiedAt,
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
        code: isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        error: isTimeout
          ? "连接超时，请检查网络后重试"
          : "无法连接目标服务商或遇到非法重定向，已中止请求",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createCustomProviderStore() {
  /** @type {null | { configId: string; providerId: string; providerLabel: string; apiType: "openai" | "anthropic"; apiBase: string; apiModel: string; apiKey: string; verifiedAt: string }} */
  let active = null;
  return {
    setActive(record) {
      active = record ? { ...record } : null;
    },
    clear() {
      active = null;
    },
    getActive() {
      return active;
    },
    getPublicMeta() {
      if (!active) return null;
      return {
        configId: active.configId,
        providerId: active.providerId,
        providerLabel: active.providerLabel,
        apiType: active.apiType,
        apiModel: active.apiModel,
        verifiedAt: active.verifiedAt,
      };
    },
    toEnv() {
      if (!active) return null;
      return {
        AI_API_TYPE: active.apiType,
        AI_API_KEY: active.apiKey,
        AI_BASE_URL: active.apiBase,
        AI_MODEL: active.apiModel,
        AI_BACKUP_MODEL: "",
        AI_PROVIDER_LABEL: active.providerLabel,
      };
    },
  };
}
