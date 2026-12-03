import { CLIENT_AI_TIMEOUT_MS } from "./ai-budget";
import { checkSiteSession } from "./site-session";
import {
  getDirectSessionProvider,
  requestDirectSessionDailyAI,
} from "./ai-providers";
export { CLIENT_AI_TIMEOUT_MS };
export const AI_CONFIG_PROBLEM = "AI 配置有问题，请联系维护人员。";
const messages: Record<string, string> = {
  AI_NOT_CONFIGURED: "AI 服务尚未配置，请联系维护人员",
  MODEL_AUTH_ERROR: "模型密钥或模型权限无效，请检查 AI 配置",
  MODEL_REQUEST_ERROR: "AI 接口配置有误，请检查后重试",
  MODELS_UNAVAILABLE: "AI 暂不可用或结果未通过检查，请稍后重试",
  INVALID_INPUT: "记录格式不正确，请检查后重试",
  CROSS_SITE_REQUEST: "请从晚托工作台页面重新发起请求",
  REQUEST_TOO_LARGE: "记录过长，请精简后重试",
};
export async function requestDailyAI(
  body: unknown,
  signal?: AbortSignal,
  token = "",
): Promise<{
  text: string;
  model?: string;
  providerLabel?: string;
  fallback?: boolean;
  reason?: string;
  reviewNote?: string;
  angleId?: string;
}> {
  const sanitizedBody = (() => {
    const input = body as { feedback?: import("./domain").Feedback };
    if (!input?.feedback) return body;
    const f = input.feedback;
    return {
      ...input,
      feedback: {
        studentId: f.studentId,
        date: f.date,
        record: f.record,
        text: f.text,
        generationCount: f.generationCount,
      },
    };
  })();
  if (getDirectSessionProvider()) {
    return requestDirectSessionDailyAI(sanitizedBody, signal);
  }
  let response: Response;
  try {
    response = await fetch("/api/polish", {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(sanitizedBody),
      signal,
    });
  } catch (error) {
    throw Error(
      error instanceof Error && error.name === "AbortError"
        ? "AI 请求超时，请稍后重试"
        : "网络连接失败，请检查网络后重试",
    );
  }
  if (!token) checkSiteSession(response);
  if (token && [401, 403].includes(response.status))
    throw Error("服务访问口令不正确，请检查后重试");
  if (response.status === 401)
    throw Error("本机服务需要验证，请刷新页面或输入服务访问口令");
  if ([404, 405].includes(response.status))
    throw Error("AI 接口尚未上线，请先点击「连接 AI 服务」配置模型，或联系维护人员");
  if (response.status === 429) throw Error("操作较频繁，请稍后重试");
  if (!response.headers.get("Content-Type")?.includes("application/json"))
    throw Error(
      response.status === 403
        ? "当前请求无法访问工作台的 AI 服务"
        : "未收到有效的 AI 服务响应，请稍后重试",
    );
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(
      messages[result?.code] ||
        (response.status === 503
          ? messages.AI_NOT_CONFIGURED
          : "AI 服务暂不可用，请稍后重试"),
    );
  if (typeof result?.text !== "string" || !result.text.trim())
    throw Error("AI 未返回有效文案，请重试");
  const fallback = result.source === "template" || result.fallback === true;
  return {
    text: result.text.trim(),
    ...(typeof result.angleId === "string" ? { angleId: result.angleId } : {}),
    ...(typeof result.providerLabel === "string" && result.providerLabel.trim()
      ? { providerLabel: result.providerLabel.trim() }
      : {}),
    ...(fallback
      ? {
          fallback: true,
          ...(typeof result.reviewNote === "string"
            ? { reviewNote: result.reviewNote }
            : {}),
          ...(typeof result.reason === "string" ? { reason: result.reason } : {}),
        }
      : typeof result.model === "string"
        ? { model: result.model }
        : {}),
  };
}
