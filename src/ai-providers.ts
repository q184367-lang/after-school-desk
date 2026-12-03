// @ts-expect-error Shared JS fact-check module (browser & Node compatible)
import { dailyFeedbackIssue, dailyWordingHints, missingDailyFacts, normalizeSubjectHeadings } from "../server/fact-check.mjs";
import { createFeedback } from "./feedback";
import { effectiveObservation } from "./subject-record";
import { formatParentText } from "./text-format";
import {
  mergeSegmentProposal,
  splitDraftSegments,
  validateRefineProposal,
} from "./refine-proposal";
import {
  formatStylePreferencesSummary,
  pickNarrativeAngle,
  validStylePreferences,
  type StylePreferences,
} from "./voice-style";
import type { Observation, Style } from "./domain";

export type AiApiType = "openai" | "anthropic";

export type AiConnectionState =
  | "unconfigured"
  | "pending"
  | "testing"
  | "verified"
  | "unavailable";

export interface AllowedAiProvider {
  id: string;
  label: string;
  apiType: AiApiType;
  baseUrl: string;
  defaultModel: string;
  allowedBases?: string[];
  /** Whether the provider typically permits browser CORS in static direct mode. */
  corsFriendly?: boolean;
}

export interface ServerAiStatus {
  state: "verified" | "unconfigured" | "unavailable";
  mode: "custom" | "env" | "direct" | "none";
  customEnabled: boolean;
  /** True when running on a static host (e.g. GitHub Pages) with no backend /api. */
  staticHost: boolean;
  authenticated: boolean;
  requiresToken: boolean;
  configId?: string;
  providerId?: string;
  providerLabel?: string;
  apiType?: AiApiType;
  apiModel?: string;
  verifiedAt?: string;
  allowedProviders: AllowedAiProvider[];
}

export interface SavedProviderHint {
  providerId: string;
  providerLabel: string;
  apiModel: string;
  configId?: string;
}

export const CUSTOM_AI_STORAGE_KEY = "after-school-ai-provider-v1";

/**
 * Official allowlisted provider catalog for static-host in-memory session mode.
 * Endpoints are pinned to official HTTPS domains (no arbitrary URLs).
 */
export const DIRECT_SESSION_PROVIDERS: AllowedAiProvider[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    apiType: "openai",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    corsFriendly: true,
  },
  {
    id: "glm",
    label: "智谱 GLM",
    apiType: "openai",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    defaultModel: "glm-4-flash",
    corsFriendly: true,
  },
  {
    id: "siliconflow",
    label: "硅基流动",
    apiType: "openai",
    baseUrl: "https://api.siliconflow.cn/v1",
    defaultModel: "Qwen/Qwen2.5-7B-Instruct",
    corsFriendly: true,
  },
  {
    id: "openai",
    label: "OpenAI",
    apiType: "openai",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    corsFriendly: true,
  },
  {
    id: "gemini",
    label: "Gemini",
    apiType: "openai",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    corsFriendly: true,
  },
  {
    id: "groq",
    label: "Groq",
    apiType: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    corsFriendly: true,
  },
  {
    id: "step",
    label: "阶跃星辰",
    apiType: "openai",
    baseUrl: "https://api.stepfun.com/v1",
    defaultModel: "step-1-flash",
    corsFriendly: true,
  },
  {
    id: "kimi",
    label: "Kimi",
    apiType: "openai",
    baseUrl: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    corsFriendly: true,
  },
  {
    id: "tongyi",
    label: "通义千问",
    apiType: "openai",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    corsFriendly: false,
  },
  {
    id: "doubao",
    label: "豆包",
    apiType: "openai",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    defaultModel: "doubao-1-5-lite-32k-250115",
    corsFriendly: false,
  },
  {
    id: "claude",
    label: "Claude",
    apiType: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
    corsFriendly: false,
  },
];

interface DirectSessionProvider {
  providerId: string;
  providerLabel: string;
  apiType: AiApiType;
  baseUrl: string;
  apiModel: string;
  apiKey: string;
  verifiedAt: string;
}

// Strictly in-memory session storage (NEVER persisted to localStorage / sessionStorage / backups).
let activeDirectSession: DirectSessionProvider | null = null;

export function getDirectSessionProvider(): Omit<DirectSessionProvider, "apiKey"> | null {
  if (!activeDirectSession) return null;
  const { apiKey: _secret, ...pub } = activeDirectSession;
  return pub;
}

export function clearDirectSessionProvider(): void {
  activeDirectSession = null;
}

function resolveDirectEndpoint(apiType: AiApiType, baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, "");
  if (apiType === "anthropic") {
    return /\/messages$/i.test(clean) ? clean : `${clean}/messages`;
  }
  return /\/chat\/completions$/i.test(clean)
    ? clean
    : `${clean}/chat/completions`;
}

/**
 * Security upgrade (AI-01):
 * Remove any legacy plaintext `apiKey` or key-derived `verifiedSignature`
 * stored in localStorage by earlier builds, retaining only non-secret UI hints.
 */
export function scrubLegacyCustomAiStorage(): boolean {
  try {
    const raw = localStorage.getItem(CUSTOM_AI_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      localStorage.removeItem(CUSTOM_AI_STORAGE_KEY);
      return false;
    }
    const hadSecret =
      "apiKey" in parsed ||
      "verifiedSignature" in parsed ||
      "apiBase" in parsed;
    if (!hadSecret) return false;
    const providerId =
      typeof parsed.providerId === "string" ? parsed.providerId.trim() : "";
    const providerLabel =
      typeof parsed.providerLabel === "string"
        ? parsed.providerLabel.trim()
        : "";
    const apiModel =
      typeof parsed.apiModel === "string" ? parsed.apiModel.trim() : "";
    if (providerId) {
      const clean: SavedProviderHint = {
        providerId,
        providerLabel: providerLabel || providerId,
        apiModel,
      };
      localStorage.setItem(CUSTOM_AI_STORAGE_KEY, JSON.stringify(clean));
    } else {
      localStorage.removeItem(CUSTOM_AI_STORAGE_KEY);
    }
    return true;
  } catch {
    try {
      localStorage.removeItem(CUSTOM_AI_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    return false;
  }
}

export function readSavedProviderHint(): SavedProviderHint | null {
  try {
    const raw = localStorage.getItem(CUSTOM_AI_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    if ("apiKey" in parsed || "verifiedSignature" in parsed) {
      scrubLegacyCustomAiStorage();
    }
    const providerId =
      typeof parsed.providerId === "string" ? parsed.providerId.trim() : "";
    if (!providerId) return null;
    return {
      providerId,
      providerLabel:
        typeof parsed.providerLabel === "string" && parsed.providerLabel.trim()
          ? parsed.providerLabel.trim()
          : providerId,
      apiModel: typeof parsed.apiModel === "string" ? parsed.apiModel.trim() : "",
      ...(typeof parsed.configId === "string" && parsed.configId.trim()
        ? { configId: parsed.configId.trim() }
        : {}),
    };
  } catch {
    return null;
  }
}

export function saveProviderHint(hint: SavedProviderHint): void {
  try {
    const clean: SavedProviderHint = {
      providerId: hint.providerId.trim(),
      providerLabel: hint.providerLabel.trim() || hint.providerId.trim(),
      apiModel: hint.apiModel.trim(),
      ...(hint.configId ? { configId: hint.configId } : {}),
    };
    localStorage.setItem(CUSTOM_AI_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    /* ignore storage failures */
  }
}

export function clearProviderHint(): void {
  try {
    localStorage.removeItem(CUSTOM_AI_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export const EMPTY_SERVER_AI_STATUS: ServerAiStatus = {
  state: "unconfigured",
  mode: "none",
  customEnabled: false,
  staticHost: false,
  authenticated: false,
  requiresToken: false,
  allowedProviders: [],
};

function buildStaticHostStatus(): ServerAiStatus {
  if (activeDirectSession) {
    return {
      state: "verified",
      mode: "direct",
      customEnabled: true,
      staticHost: true,
      authenticated: true,
      requiresToken: false,
      providerId: activeDirectSession.providerId,
      providerLabel: activeDirectSession.providerLabel,
      apiType: activeDirectSession.apiType,
      apiModel: activeDirectSession.apiModel,
      verifiedAt: activeDirectSession.verifiedAt,
      allowedProviders: DIRECT_SESSION_PROVIDERS,
    };
  }
  return {
    state: "unconfigured",
    mode: "none",
    customEnabled: true,
    staticHost: true,
    authenticated: true,
    requiresToken: false,
    allowedProviders: DIRECT_SESSION_PROVIDERS,
  };
}

export async function fetchServerAiStatus(
  accessToken = "",
  signal?: AbortSignal,
): Promise<ServerAiStatus> {
  const headers: Record<string, string> = {};
  if (accessToken.trim()) {
    headers.Authorization = `Bearer ${accessToken.trim()}`;
  }
  try {
    const res = await fetch("/api/ai/provider/status", {
      method: "GET",
      headers,
      signal,
    });
    if (res.ok && res.headers.get("Content-Type")?.includes("application/json")) {
      const body = (await res.json().catch(() => null)) as Partial<ServerAiStatus> | null;
      if (body && typeof body.state === "string") {
        // Backend is alive -> clear any stale direct session
        clearDirectSessionProvider();
        return {
          state:
            body.state === "verified" || body.state === "unavailable"
              ? body.state
              : "unconfigured",
          mode:
            body.mode === "custom" || body.mode === "env" ? body.mode : "none",
          customEnabled: !!body.customEnabled,
          staticHost: false,
          authenticated: !!body.authenticated,
          requiresToken: !!body.requiresToken,
          ...(typeof body.configId === "string" ? { configId: body.configId } : {}),
          ...(typeof body.providerId === "string"
            ? { providerId: body.providerId }
            : {}),
          ...(typeof body.providerLabel === "string"
            ? { providerLabel: body.providerLabel }
            : {}),
          ...(body.apiType === "anthropic" || body.apiType === "openai"
            ? { apiType: body.apiType }
            : {}),
          ...(typeof body.apiModel === "string" ? { apiModel: body.apiModel } : {}),
          ...(typeof body.verifiedAt === "string"
            ? { verifiedAt: body.verifiedAt }
            : {}),
          allowedProviders: Array.isArray(body.allowedProviders)
            ? body.allowedProviders
            : [],
        };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
  }

  // Fallback to legacy /api/ai/status (e.g. Sites Worker)
  try {
    const legacy = await fetch("/api/ai/status", { method: "GET", signal });
    if (legacy.ok && legacy.headers.get("Content-Type")?.includes("application/json")) {
      const body = await legacy.json().catch(() => null);
      if (body && typeof body.configured === "boolean") {
        return {
          ...EMPTY_SERVER_AI_STATUS,
          state: body.configured ? "verified" : "unconfigured",
          mode: body.configured ? "env" : "none",
          providerLabel: body.configured ? "服务端托管 AI" : "",
        };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
  }

  // No backend API detected (static host such as GitHub Pages) -> enable safe in-memory session mode
  return buildStaticHostStatus();
}

export interface ConnectProviderResult {
  ok: boolean;
  code?: string;
  configId?: string;
  providerId?: string;
  providerLabel?: string;
  apiType?: AiApiType;
  apiModel?: string;
  verifiedAt?: string;
  latencyMs?: number;
  reply?: string;
  via?: "server" | "direct";
  error?: string;
}

export async function connectDirectSessionProvider(params: {
  providerId: string;
  apiModel: string;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<ConnectProviderResult> {
  const preset = DIRECT_SESSION_PROVIDERS.find((p) => p.id === params.providerId.trim());
  if (!preset) {
    return {
      ok: false,
      code: "UNREGISTERED_PROVIDER",
      error: "仅支持已登记的官方 HTTPS 服务商",
    };
  }
  const model = params.apiModel.trim();
  const key = params.apiKey.trim();
  if (!model || !key) {
    return { ok: false, error: "请完整填写模型名称与 API Key" };
  }
  const endpoint = resolveDirectEndpoint(preset.apiType, preset.baseUrl);
  const started = Date.now();
  const isAnthropic = preset.apiType === "anthropic";
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: isAnthropic
        ? {
            "Content-Type": "application/json",
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
            "anthropic-dangerous-direct-browser-access": "true",
          }
        : {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
      body: JSON.stringify(
        isAnthropic
          ? {
              model,
              max_tokens: 16,
              messages: [{ role: "user", content: "只回复四个字：连接成功" }],
            }
          : {
              model,
              max_tokens: 16,
              temperature: 0,
              messages: [{ role: "user", content: "只回复四个字：连接成功" }],
            },
      ),
      signal: params.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const rawMsg =
        typeof data?.error?.message === "string"
          ? data.error.message
          : typeof data?.message === "string"
            ? data.message
            : "";
      const safeMsg =
        res.status === 401 || res.status === 403
          ? "API Key 无效或无该模型权限"
          : res.status === 404
            ? "模型名称不存在或接口路径不匹配"
            : rawMsg
              ? rawMsg.replaceAll(key, "***").slice(0, 140)
              : `服务商返回错误 (${res.status})`;
      return { ok: false, code: "UPSTREAM_ERROR", error: safeMsg };
    }
    const reply = isAnthropic
      ? data?.content?.find((b: { type?: string; text?: string }) => b?.type === "text")?.text ??
        data?.content?.[0]?.text
      : data?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return { ok: false, code: "EMPTY_RESPONSE", error: "服务商返回内容为空，请确认模型名" };
    }
    const verifiedAt = new Date().toISOString();
    activeDirectSession = {
      providerId: preset.id,
      providerLabel: preset.label,
      apiType: preset.apiType,
      baseUrl: preset.baseUrl,
      apiModel: model,
      apiKey: key,
      verifiedAt,
    };
    return {
      ok: true,
      via: "direct",
      providerId: preset.id,
      providerLabel: preset.label,
      apiType: preset.apiType,
      apiModel: model,
      verifiedAt,
      latencyMs: Date.now() - started,
      reply: reply.trim().slice(0, 40),
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, code: "ABORTED", error: "已取消本次测试" };
    }
    return {
      ok: false,
      code: "CORS_OR_NETWORK",
      error: preset.corsFriendly
        ? "网络连接失败或被浏览器策略拦截，请检查网络后重试"
        : `${preset.label} 不支持浏览器直连（跨域限制），请改选 DeepSeek / 智谱 GLM / 硅基流动 / OpenAI，或部署 Render 后端代理`,
    };
  }
}

export async function connectServerProvider(params: {
  providerId: string;
  apiType: AiApiType;
  apiBase?: string;
  apiModel: string;
  apiKey: string;
  accessToken?: string;
  staticHost?: boolean;
  signal?: AbortSignal;
}): Promise<ConnectProviderResult> {
  if (!params.providerId.trim() || !params.apiModel.trim() || !params.apiKey.trim()) {
    return { ok: false, error: "请先选择服务商并完整填写模型名称与 API Key" };
  }
  if (params.staticHost) {
    return connectDirectSessionProvider({
      providerId: params.providerId,
      apiModel: params.apiModel,
      apiKey: params.apiKey,
      signal: params.signal,
    });
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (params.accessToken?.trim()) {
    headers.Authorization = `Bearer ${params.accessToken.trim()}`;
  }
  try {
    const res = await fetch("/api/ai/provider/connect", {
      method: "POST",
      headers,
      body: JSON.stringify({
        providerId: params.providerId.trim(),
        apiType: params.apiType,
        ...(params.apiBase?.trim() ? { apiBase: params.apiBase.trim() } : {}),
        apiModel: params.apiModel.trim(),
        apiKey: params.apiKey.trim(),
      }),
      signal: params.signal,
    });
    if (res.status === 404 || res.status === 405) {
      return connectDirectSessionProvider({
        providerId: params.providerId,
        apiModel: params.apiModel,
        apiKey: params.apiKey,
        signal: params.signal,
      });
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        code: typeof body?.code === "string" ? body.code : `HTTP_${res.status}`,
        error:
          typeof body?.error === "string"
            ? body.error
            : res.status === 401
              ? "服务访问口令不正确，请输入口令后重试"
              : res.status === 503
                ? "服务端未启用自定义 AI 托管，请使用本地模板"
                : `连接失败 (${res.status})`,
      };
    }
    if (!body || body.ok !== true) {
      return {
        ok: false,
        code: typeof body?.code === "string" ? body.code : "CONNECT_FAILED",
        error:
          typeof body?.error === "string"
            ? body.error
            : "测试连接未通过，请核对模型名称与 API Key",
      };
    }
    return {
      ok: true,
      via: "server",
      configId: typeof body.configId === "string" ? body.configId : undefined,
      providerId: typeof body.providerId === "string" ? body.providerId : params.providerId,
      providerLabel:
        typeof body.providerLabel === "string" ? body.providerLabel : params.providerId,
      apiType: body.apiType === "anthropic" ? "anthropic" : "openai",
      apiModel: typeof body.apiModel === "string" ? body.apiModel : params.apiModel,
      verifiedAt: typeof body.verifiedAt === "string" ? body.verifiedAt : undefined,
      latencyMs: typeof body.latencyMs === "number" ? body.latencyMs : undefined,
      reply: typeof body.reply === "string" ? body.reply : undefined,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, code: "ABORTED", error: "已取消本次测试" };
    }
    return {
      ok: false,
      code: "NETWORK_ERROR",
      error: "无法连接本地服务，请检查服务是否在线",
    };
  }
}

export async function disconnectServerProvider(params?: {
  accessToken?: string;
  staticHost?: boolean;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; error?: string }> {
  clearDirectSessionProvider();
  if (params?.staticHost) {
    clearProviderHint();
    return { ok: true };
  }
  const headers: Record<string, string> = {};
  if (params?.accessToken?.trim()) {
    headers.Authorization = `Bearer ${params.accessToken.trim()}`;
  }
  try {
    const res = await fetch("/api/ai/provider/disconnect", {
      method: "POST",
      headers,
      signal: params?.signal,
    });
    if (res.status === 404 || res.status === 405) {
      clearProviderHint();
      return { ok: true };
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        ok: false,
        error:
          typeof body?.error === "string"
            ? body.error
            : res.status === 401
              ? "需要正确的服务访问口令才能断开连接"
              : "断开失败，请稍后重试",
      };
    }
    clearProviderHint();
    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "操作已取消" };
    }
    return { ok: false, error: "网络连接失败，请稍后重试" };
  }
}

interface DirectDailyRequestBody {
  name?: string;
  style?: Style;
  emoji?: boolean;
  length?: "简短" | "详细";
  operation?: "generate" | "polish" | "restyle" | "refine";
  instruction?: string;
  targetSegmentIndex?: number;
  recentAngles?: string[];
  stylePreferences?: StylePreferences;
  feedback?: {
    studentId?: string;
    date?: string;
    record?: Observation;
    text?: string;
    generationCount?: number;
  };
}

function buildSafeLocalFallback(input: DirectDailyRequestBody): string {
  const name = input.name || "学生";
  const record: Observation = {
    homework: "未核实",
    quality: "未记录",
    focus: "未记录",
    attitudes: [],
    improvements: [],
    event: "",
    ...(input.feedback?.record || {}),
  };
  return formatParentText(
    createFeedback(
      name,
      {
        studentId: input.feedback?.studentId || "direct",
        date: input.feedback?.date || "",
        record,
        text: "",
        status: "未记录",
        sentAt: null,
        updatedAt: new Date().toISOString(),
      },
      input.style || "自然亲切",
      !!input.emoji,
      input.feedback?.generationCount || 0,
      input.length || "简短",
      true,
    ),
    !!input.emoji,
  );
}

/**
 * Executes daily feedback generation / polish / refine directly against the
 * verified in-memory session provider on static hosts, enforcing the EXACT SAME
 * `dailyFeedbackIssue` and `validateRefineProposal` fact checks as `server/ai.mjs`.
 */
export async function requestDirectSessionDailyAI(
  rawBody: unknown,
  signal?: AbortSignal,
): Promise<{
  text: string;
  model?: string;
  providerLabel?: string;
  fallback?: boolean;
  reason?: string;
  reviewNote?: string;
  angleId?: string;
}> {
  const session = activeDirectSession;
  if (!session) {
    throw Error("当前会话未连接 AI，请先在右上角测试并连接服务商");
  }
  const input = (rawBody && typeof rawBody === "object" ? rawBody : {}) as DirectDailyRequestBody;
  const name = (input.name || "").trim();
  const operation = input.operation || "generate";
  const style = input.style || "自然亲切";
  const length = input.length || "简短";
  const emoji = !!input.emoji;
  const draft = (input.feedback?.text || "").trim();
  const record = effectiveObservation(input.feedback?.record || ({} as Observation));
  const keepManualFallback = (reason: string, reviewNote?: string) => ({
    text: operation === "generate" ? buildSafeLocalFallback(input) : draft || buildSafeLocalFallback(input),
    fallback: true,
    reason,
    ...(reviewNote ? { reviewNote } : {}),
  });

  const rotation =
    [...(name + (input.feedback?.date || ""))].reduce((s, c) => s + c.charCodeAt(0), 0) +
    (input.feedback?.generationCount || 0);
  const selectedAngle = pickNarrativeAngle(rotation, input.recentAngles || []);
  const stylePrefs = validStylePreferences(input.stylePreferences)
    ? input.stylePreferences
    : undefined;
  const stylePrefSummary = stylePrefs ? formatStylePreferencesSummary(stylePrefs) : "";

  const segments = operation === "refine" && draft ? splitDraftSegments(draft) : [];
  const targetSegmentText =
    input.targetSegmentIndex !== undefined && segments[input.targetSegmentIndex]
      ? segments[input.targetSegmentIndex]
      : "";
  const wordingHints: string[] = dailyWordingHints(record);
  const requiredLearningNotes = Object.entries(record.subjectChecks || {})
    .filter(([, check]) => check?.learningNote?.trim())
    .map(([subject, check]) => ({
      subject,
      text: check.learningNote!.trim(),
    }));

  const endpoint = resolveDirectEndpoint(session.apiType, session.baseUrl);
  const isAnthropic = session.apiType === "anthropic";
  const normalizeCompare = (value: string) =>
    value.replace(/[\s，。！？、；：,.!?;:]/gu, "");
  let lastIssue = "";
  let missingFactsList: Array<{ label: string; wording: string }> = [];
  let omitTemperature = false;

  for (let attempt = 0; attempt < 2; attempt++) {
    const systemPrompt = [
      "你是晚托班老师的家长沟通反馈助手。请严格只根据老师提供的记录用自然中文撰写家长反馈。",
      "硬性规则：",
      "1. 全程面向家长汇报，用学生姓名或「孩子」，禁止用「你」称呼学生。",
      "2. 绝不编造任何未记录的学科、作业完成状态、正确率百分比、题号或情绪判断；禁止自行添加原记录中未出现的「积极、主动、书写工整、遵守纪律、专注、进步」等评价词。",
      "3. 若记录中写着作业未完成/留在学校/基本完成，绝不可写成全部完成或已做完。",
      "4. 不要使用 Markdown 符号（**、#、- 列表），不要使用装饰性表情，不要写空洞套话。",
      `5. 称呼保持「${name}家长您好！」或老师原稿称呼，不得自行改成妈妈/爸爸。`,
      `6. 语气：${style}；篇幅：${length}；叙事切入：${selectedAngle.name}（${selectedAngle.prompt}）。`,
      stylePrefSummary ? `7. 风格偏好：${stylePrefSummary}` : "",
      wordingHints.length
        ? `8. 必须保留以下已勾选事实表述（不可遗漏或擅自改写否定词）：${wordingHints.join("、")}。`
        : "",
      requiredLearningNotes.length
        ? "8b. requiredLearningNotes 中的老师原句必须原字保留（不要改换语序、拆词或省略）。"
        : "",
      operation === "polish"
        ? "9. 本次任务是润色现有草稿（draft）：在100%保留原稿全部事实的前提下，让语气更自然流畅、衔接更顺滑，不要原封不动照抄原文。"
        : operation === "restyle"
          ? `9. 本次任务是按「${style} / ${length}」调整现有草稿（draft）的语气和篇幅：100%保留原稿全部事实，不可漏写或新增事实。`
          : operation === "refine" && targetSegmentText
            ? `9. 本次只精修第 ${(input.targetSegmentIndex || 0) + 1} 段（targetSegmentText），仅输出修改后的该单段正文，严禁增删事实、题号、否定、提醒与未完成项。`
            : "9. 本次任务是根据当日结构化记录生成发给家长的清晰反馈。",
      lastIssue === "missing_checked_fact" && missingFactsList.length
        ? `上次改写遗漏了以下已记录事实，请务必原字或完整保留：${missingFactsList.map((m) => m.wording).join("；")}。`
        : lastIssue === "same_as_draft"
          ? "上次输出与原稿几乎完全一致，请在保留全部事实的前提下优化表达与衔接。"
          : lastIssue
            ? "上次输出未通过事实检查（可能添加了未记录的评价词如积极/主动/书写/专注，或改动了作业状态），请严格只保留已记录事实重写。"
            : "",
    ]
      .filter(Boolean)
      .join("\n");

    const userPayload = {
      studentName: name,
      operation,
      style,
      length,
      record,
      wordingHints,
      ...(requiredLearningNotes.length ? { requiredLearningNotes } : {}),
      ...(operation !== "generate" && draft ? { draft } : {}),
      ...(input.instruction ? { refineInstruction: input.instruction } : {}),
      ...(targetSegmentText
        ? { targetSegmentIndex: input.targetSegmentIndex, targetSegmentText }
        : {}),
      ...(missingFactsList.length ? { missingFacts: missingFactsList } : {}),
    };

    const temp = operation === "refine" ? 0.25 : operation === "polish" ? 0.45 : 0.35;
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        headers: isAnthropic
          ? {
              "Content-Type": "application/json",
              "x-api-key": session.apiKey,
              "anthropic-version": "2023-06-01",
              "anthropic-dangerous-direct-browser-access": "true",
            }
          : {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.apiKey}`,
            },
        body: JSON.stringify(
          isAnthropic
            ? {
                model: session.apiModel,
                max_tokens: 900,
                ...(!omitTemperature ? { temperature: temp } : {}),
                system: systemPrompt,
                messages: [{ role: "user", content: JSON.stringify(userPayload) }],
              }
            : {
                model: session.apiModel,
                max_tokens: 900,
                ...(!omitTemperature ? { temperature: temp } : {}),
                messages: [
                  { role: "system", content: systemPrompt },
                  { role: "user", content: JSON.stringify(userPayload) },
                ],
              },
        ),
        signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw Error("AI 请求超时，请稍后重试");
      }
      return keepManualFallback("NETWORK_ERROR", "连接 AI 服务失败，已切换本地安全模板/保留原稿");
    }

    if (!response.ok) {
      if ([401, 403].includes(response.status)) {
        return keepManualFallback("MODEL_AUTH_ERROR");
      }
      if (attempt === 0 && response.status === 400 && !omitTemperature) {
        omitTemperature = true;
        continue;
      }
      if (attempt === 0 && ([408, 429].includes(response.status) || response.status >= 500)) {
        continue;
      }
      return keepManualFallback("MODELS_UNAVAILABLE", "AI 暂不可用，已切换本地安全模板/保留原稿");
    }

    const data = await response.json().catch(() => null);
    let text = isAnthropic
      ? data?.content?.find((b: { type?: string; text?: string }) => b?.type === "text")?.text ??
        data?.content?.[0]?.text
      : data?.choices?.[0]?.message?.content;

    if (typeof text !== "string" || !text.trim() || text.length > 5000) {
      if (attempt === 0) continue;
      return keepManualFallback("EMPTY_RESPONSE", "AI 未返回有效内容，已保留安全文案");
    }

    if (targetSegmentText && draft && input.targetSegmentIndex !== undefined) {
      text = mergeSegmentProposal(draft, input.targetSegmentIndex, text.trim());
    }
    text = formatParentText(normalizeSubjectHeadings(text), emoji);

    if (operation === "refine" && draft) {
      const recordNoteText = [
        record.event || "",
        ...Object.values(record.subjectChecks || {}).map((c) => c?.learningNote || ""),
      ].join("\n");
      const lockCheck = validateRefineProposal(
        draft,
        text,
        recordNoteText,
        input.targetSegmentIndex,
      );
      if (!lockCheck.ok) {
        lastIssue = "refine_fact_lock";
        if (attempt === 0) continue;
        return keepManualFallback(
          "FACT_CHECK_REJECTED",
          lockCheck.reason || "精修输出未通过事实锁校验，已保留原稿",
        );
      }
    }

    const issue = dailyFeedbackIssue(text, name, record);
    if (!issue) {
      if (
        (operation === "polish" || operation === "restyle") &&
        draft &&
        normalizeCompare(text) === normalizeCompare(draft)
      ) {
        if (attempt === 0) {
          lastIssue = "same_as_draft";
          continue;
        }
        return keepManualFallback("UNCHANGED_DRAFT", "AI 润色结果与原稿几乎一致，已保留原稿");
      }
      return {
        text: text.trim(),
        model: session.apiModel,
        providerLabel: session.providerLabel,
        angleId: selectedAngle.id,
      };
    }

    lastIssue = issue;
    missingFactsList = missingDailyFacts(text, record);
    if (
      operation !== "refine" &&
      issue === "missing_checked_fact" &&
      attempt === 1 &&
      missingFactsList.length
    ) {
      const improvementSet = new Set(record.improvements || []);
      const factual = missingFactsList
        .filter((item) => !improvementSet.has(item.label))
        .map((item) =>
          /[。！？]$/.test(item.wording.trim())
            ? item.wording.trim()
            : `${item.wording.trim()}。`,
        );
      const suggestions = missingFactsList
        .filter((item) => improvementSet.has(item.label))
        .map((item) => item.wording.trim().replace(/[。；]+$/g, ""));
      const repairedRaw = [
        text.trim(),
        ...factual,
        ...(suggestions.length ? [`建议：${suggestions.join("；")}。`] : []),
      ]
        .filter(Boolean)
        .join("\n\n");
      const repaired = formatParentText(normalizeSubjectHeadings(repairedRaw), emoji);
      if (!dailyFeedbackIssue(repaired, name, record)) {
        return {
          text: repaired.trim(),
          model: session.apiModel,
          providerLabel: session.providerLabel,
          angleId: selectedAngle.id,
        };
      }
    }
  }

  return keepManualFallback(
    "FACT_CHECK_REJECTED",
    "模型输出未通过事实核对（可能存在遗漏或矛盾），已自动切换本地安全模板/保留原稿",
  );
}
