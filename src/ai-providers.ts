export type AiApiType = "openai" | "anthropic";

export interface AiProviderPreset {
  id: string;
  label: string;
  type: AiApiType;
  base: string;
  model: string;
  placeholderKey?: string;
}

export interface CustomAiConfig {
  providerId: string;
  providerLabel: string;
  apiType: AiApiType;
  apiBase: string;
  apiModel: string;
  apiKey: string;
  verifiedAt: string | null;
  verifiedSignature?: string;
}

export const CUSTOM_AI_STORAGE_KEY = "after-school-ai-provider-v1";

export const AI_PROVIDERS: AiProviderPreset[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    type: "openai",
    base: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    placeholderKey: "sk-...",
  },
  {
    id: "tongyi",
    label: "通义千问",
    type: "openai",
    base: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
    placeholderKey: "sk-...",
  },
  {
    id: "kimi",
    label: "Kimi",
    type: "openai",
    base: "https://api.moonshot.cn/v1",
    model: "moonshot-v1-8k",
    placeholderKey: "sk-...",
  },
  {
    id: "glm",
    label: "智谱 GLM",
    type: "openai",
    base: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-flash",
  },
  {
    id: "doubao",
    label: "豆包",
    type: "openai",
    base: "https://ark.cn-beijing.volces.com/api/v3",
    model: "doubao-1-5-lite-32k-250115",
  },
  {
    id: "openai",
    label: "OpenAI",
    type: "openai",
    base: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    placeholderKey: "sk-...",
  },
  {
    id: "claude",
    label: "Claude",
    type: "anthropic",
    base: "https://api.anthropic.com/v1",
    model: "claude-sonnet-4-20250514",
    placeholderKey: "sk-ant-...",
  },
  {
    id: "gemini",
    label: "Gemini",
    type: "openai",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    placeholderKey: "AIza...",
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    type: "openai",
    base: "https://api.siliconflow.cn/v1",
    model: "Qwen/Qwen2.5-7B-Instruct",
    placeholderKey: "sk-...",
  },
  {
    id: "step",
    label: "阶跃星辰",
    type: "openai",
    base: "https://api.stepfun.com/v1",
    model: "step-1-flash",
  },
  {
    id: "groq",
    label: "Groq",
    type: "openai",
    base: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    placeholderKey: "gsk_...",
  },
  {
    id: "custom",
    label: "自定义",
    type: "openai",
    base: "",
    model: "",
    placeholderKey: "sk-...",
  },
];

export function configSignature(config: {
  apiType: AiApiType;
  apiBase: string;
  apiModel: string;
  apiKey: string;
}): string {
  return [
    config.apiType,
    config.apiBase.trim().replace(/\/+$/, ""),
    config.apiModel.trim(),
    config.apiKey.trim(),
  ].join("|");
}

export function isCustomAiConfigured(config: CustomAiConfig | null): boolean {
  return !!(
    config &&
    config.apiBase.trim() &&
    config.apiModel.trim() &&
    config.apiKey.trim()
  );
}

export function isCustomAiVerified(config: CustomAiConfig | null): boolean {
  if (!isCustomAiConfigured(config) || !config?.verifiedAt) return false;
  if (!config.verifiedSignature) return true;
  return config.verifiedSignature === configSignature(config);
}

export function readCustomAiConfig(): CustomAiConfig | null {
  try {
    const raw = localStorage.getItem(CUSTOM_AI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomAiConfig>;
    if (!parsed || typeof parsed !== "object") return null;
    const apiType: AiApiType =
      parsed.apiType === "anthropic" ? "anthropic" : "openai";
    const preset = AI_PROVIDERS.find((p) => p.id === parsed.providerId);
    return {
      providerId: typeof parsed.providerId === "string" ? parsed.providerId : "custom",
      providerLabel:
        typeof parsed.providerLabel === "string" && parsed.providerLabel.trim()
          ? parsed.providerLabel.trim()
          : preset?.label || "自定义",
      apiType,
      apiBase: typeof parsed.apiBase === "string" ? parsed.apiBase : "",
      apiModel: typeof parsed.apiModel === "string" ? parsed.apiModel : "",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      verifiedAt: typeof parsed.verifiedAt === "string" ? parsed.verifiedAt : null,
      verifiedSignature:
        typeof parsed.verifiedSignature === "string"
          ? parsed.verifiedSignature
          : undefined,
    };
  } catch {
    return null;
  }
}

export function saveCustomAiConfig(config: CustomAiConfig): CustomAiConfig {
  const normalized: CustomAiConfig = {
    ...config,
    apiBase: config.apiBase.trim(),
    apiModel: config.apiModel.trim(),
    apiKey: config.apiKey.trim(),
  };
  try {
    localStorage.setItem(CUSTOM_AI_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    /* ignore storage quota failures */
  }
  return normalized;
}

export function clearCustomAiConfig(): void {
  try {
    localStorage.removeItem(CUSTOM_AI_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function resolveProviderEndpoint(apiType: AiApiType, apiBase: string): string {
  const clean = apiBase.trim().replace(/\/+$/, "");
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

export interface CustomAiTestResult {
  ok: boolean;
  latencyMs?: number;
  reply?: string;
  via?: "proxy" | "direct";
  error?: string;
}

async function directTestConnection(
  config: Pick<CustomAiConfig, "apiType" | "apiBase" | "apiModel" | "apiKey">,
  signal?: AbortSignal,
): Promise<CustomAiTestResult> {
  const started = Date.now();
  let endpoint: string;
  try {
    endpoint = resolveProviderEndpoint(config.apiType, config.apiBase);
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "API 地址必须使用 https:// 协议" };
    }
  } catch {
    return { ok: false, error: "API 地址格式不正确" };
  }

  try {
    const isAnthropic = config.apiType === "anthropic";
    const headers: Record<string, string> = isAnthropic
      ? {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        }
      : {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey.trim()}`,
        };
    const payload = isAnthropic
      ? {
          model: config.apiModel.trim(),
          max_tokens: 16,
          messages: [{ role: "user", content: "只回复四个字：连接成功" }],
        }
      : {
          model: config.apiModel.trim(),
          max_tokens: 16,
          temperature: 0,
          messages: [{ role: "user", content: "只回复四个字：连接成功" }],
        };
    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        data?.error?.message ||
        data?.message ||
        (res.status === 401 || res.status === 403
          ? "API Key 无效或无该模型权限"
          : `服务商返回错误 (${res.status})`);
      return { ok: false, error: String(msg).slice(0, 140) };
    }
    const reply = isAnthropic
      ? data?.content?.[0]?.text
      : data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return { ok: false, error: "服务商返回内容为空，请检查模型名称" };
    }
    return {
      ok: true,
      latencyMs: Date.now() - started,
      reply: reply.trim().slice(0, 40),
      via: "direct",
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "连接超时，请检查网络或 API 地址" };
    }
    return {
      ok: false,
      error: "浏览器直连被拦截（跨域或网络异常），请通过本机服务启动后再测试",
    };
  }
}

export async function testCustomAiConnection(
  config: Pick<CustomAiConfig, "apiType" | "apiBase" | "apiModel" | "apiKey">,
): Promise<CustomAiTestResult> {
  if (!config.apiBase.trim() || !config.apiModel.trim() || !config.apiKey.trim()) {
    return { ok: false, error: "请先完整填写 API 地址、模型名称和 API Key" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    // Try local Express backend proxy first to avoid browser CORS blocks
    try {
      const proxyRes = await fetch("/api/ai/custom-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiType: config.apiType,
          apiBase: config.apiBase.trim(),
          apiModel: config.apiModel.trim(),
          apiKey: config.apiKey.trim(),
        }),
        signal: controller.signal,
      });
      if (proxyRes.status !== 404 && proxyRes.status !== 405) {
        const body = await proxyRes.json().catch(() => null);
        if (body && typeof body.ok === "boolean") {
          return {
            ok: body.ok,
            latencyMs: typeof body.latencyMs === "number" ? body.latencyMs : undefined,
            reply: typeof body.reply === "string" ? body.reply : undefined,
            via: "proxy",
            error: typeof body.error === "string" ? body.error : undefined,
          };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return { ok: false, error: "连接超时，请检查网络或 API 地址" };
      }
      // Fall back to direct browser request when proxy is unavailable
    }
    return await directTestConnection(config, controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

export async function requestCustomDailyAI(
  config: CustomAiConfig,
  body: unknown,
  signal?: AbortSignal,
): Promise<{
  text: string;
  model?: string;
  fallback?: boolean;
  reason?: string;
  reviewNote?: string;
  angleId?: string;
}> {
  // Prefer local backend proxy so grounded fact-check & zero-CORS work identically
  try {
    const proxyRes = await fetch("/api/ai/custom-daily", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: {
          apiType: config.apiType,
          apiBase: config.apiBase.trim(),
          apiModel: config.apiModel.trim(),
          apiKey: config.apiKey.trim(),
        },
        payload: body,
      }),
      signal,
    });
    if (proxyRes.status !== 404 && proxyRes.status !== 405) {
      const result = await proxyRes.json().catch(() => null);
      if (!proxyRes.ok) {
        throw Error(
          typeof result?.error === "string"
            ? result.error
            : "自定义 AI 服务暂不可用，请检查配置",
        );
      }
      if (typeof result?.text !== "string" || !result.text.trim()) {
        throw Error("AI 未返回有效文案，请重试");
      }
      const fallback = result.source === "template" || result.fallback === true;
      return {
        text: result.text.trim(),
        ...(typeof result.angleId === "string" ? { angleId: result.angleId } : {}),
        ...(fallback
          ? {
              fallback: true,
              ...(typeof result.reviewNote === "string"
                ? { reviewNote: result.reviewNote }
                : {}),
              ...(typeof result.reason === "string" ? { reason: result.reason } : {}),
            }
          : { model: typeof result.model === "string" ? result.model : config.apiModel }),
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw Error("AI 请求超时，请稍后重试");
    }
    if (err instanceof Error && !/Failed to fetch|NetworkError/i.test(err.message)) {
      throw err;
    }
  }

  // Fallback: direct browser call for static-only hosting
  const endpoint = resolveProviderEndpoint(config.apiType, config.apiBase);
  const input = (body && typeof body === "object" ? body : {}) as {
    name?: string;
    operation?: string;
    instruction?: string;
    style?: string;
    length?: string;
    feedback?: { date?: string; record?: unknown; text?: string };
  };
  const systemPrompt =
    "你是晚托班老师的家长沟通文案助手。严格只根据老师提供的记录写发给家长的自然中文反馈，绝不编造未记录的事实、题号、分数或学科细节，不要使用 Markdown 语法或套话空话。";
  const userPrompt = JSON.stringify({
    studentName: input.name || "",
    operation: input.operation || "generate",
    style: input.style || "自然亲切",
    length: input.length || "简短",
    instruction: input.instruction || "",
    draft: input.feedback?.text || "",
    record: input.feedback?.record || {},
  });
  const isAnthropic = config.apiType === "anthropic";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: isAnthropic
      ? {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey.trim(),
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        }
      : {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey.trim()}`,
        },
    body: JSON.stringify(
      isAnthropic
        ? {
            model: config.apiModel.trim(),
            max_tokens: 900,
            system: systemPrompt,
            messages: [{ role: "user", content: userPrompt }],
          }
        : {
            model: config.apiModel.trim(),
            max_tokens: 900,
            temperature: 0.5,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          },
    ),
    signal,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw Error(
      data?.error?.message || `AI 接口返回错误 (${res.status})，请检查配置`,
    );
  }
  const text = isAnthropic
    ? data?.content?.[0]?.text
    : data?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw Error("AI 未返回有效文案，请重试");
  }
  return { text: text.trim(), model: config.apiModel.trim() };
}
