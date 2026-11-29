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
}

export interface ServerAiStatus {
  state: "verified" | "unconfigured" | "unavailable";
  mode: "custom" | "env" | "none";
  customEnabled: boolean;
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
 * Security upgrade (AI-01):
 * Remove any legacy plaintext `apiKey` or key-derived `verifiedSignature`
 * stored in localStorage by earlier builds, retaining only non-secret UI hints.
 * Returns true if legacy secrets were found and scrubbed.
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
    // Never return secrets even if an un-scrubbed object exists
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
  authenticated: false,
  requiresToken: false,
  allowedProviders: [],
};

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
        return {
          state:
            body.state === "verified" || body.state === "unavailable"
              ? body.state
              : "unconfigured",
          mode:
            body.mode === "custom" || body.mode === "env" ? body.mode : "none",
          customEnabled: !!body.customEnabled,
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

  // Fallback to legacy /api/ai/status (e.g. older static worker)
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

  return EMPTY_SERVER_AI_STATUS;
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
  error?: string;
}

export async function connectServerProvider(params: {
  providerId: string;
  apiType: AiApiType;
  apiBase?: string;
  apiModel: string;
  apiKey: string;
  accessToken?: string;
  signal?: AbortSignal;
}): Promise<ConnectProviderResult> {
  if (!params.providerId.trim() || !params.apiModel.trim() || !params.apiKey.trim()) {
    return { ok: false, error: "请先选择服务商并完整填写模型名称与 API Key" };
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
      return {
        ok: false,
        code: "NOT_SUPPORTED",
        error: "当前静态站点不支持浏览器自定义连接，请使用本地模板或服务端环境变量配置",
      };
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
  signal?: AbortSignal;
}): Promise<{ ok: boolean; error?: string }> {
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
