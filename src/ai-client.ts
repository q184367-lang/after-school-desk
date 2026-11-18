import { CLIENT_AI_TIMEOUT_MS } from "./ai-budget";
export { CLIENT_AI_TIMEOUT_MS };
export const AI_CONFIG_PROBLEM = "AI 配置有问题，请联系维护人员。";
const messages: Record<string, string> = {
  AI_NOT_CONFIGURED: "AI 服务尚未配置，请联系维护人员",
  MODEL_AUTH_ERROR: "千问密钥或模型权限无效，请联系维护人员",
  MODEL_REQUEST_ERROR: "AI 接口配置有误，请联系维护人员",
  MODELS_UNAVAILABLE: "AI 暂不可用或结果未通过检查，请稍后重试",
  INVALID_INPUT: "记录格式不正确，请检查后重试",
  REQUEST_TOO_LARGE: "记录过长，请精简后重试",
};
export async function requestDailyAI(
  body: unknown,
  signal?: AbortSignal,
  token = "",
): Promise<{ text: string; model?: string; fallback?: boolean; reason?: string; reviewNote?: string }> {
  let response: Response;
  try {
    response = await fetch("/api/polish", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify((() => {
        const input = body as {feedback?: import("./domain").Feedback};
        if (!input?.feedback) return body;
        const f=input.feedback;
        return {...input,feedback:{studentId:f.studentId,date:f.date,record:f.record,text:f.text,generationCount:f.generationCount}};
      })()),
      signal,
    });
  } catch (error) {
    throw Error(
      error instanceof Error && error.name === "AbortError"
        ? "AI 请求超时，请稍后重试"
        : "网络连接失败，请检查网络后重试",
    );
  }
  if ([401, 403].includes(response.status))
    throw Error(
      token
        ? "服务访问口令不正确，请检查后重试"
        : "登录状态已失效，请刷新页面重新登录",
    );
  if ([404, 405].includes(response.status))
    throw Error("AI 接口尚未上线，请联系维护人员");
  if (response.status === 429) throw Error("操作较频繁，请稍后重试");
  if (!response.headers.get("Content-Type")?.includes("application/json"))
    throw Error("未收到 AI 响应，请刷新页面检查登录状态");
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
    ...(fallback
      ? {
          fallback: true,
          ...(typeof result.reviewNote === "string" ? {reviewNote:result.reviewNote} : {}),
          ...(typeof result.reason === "string" ? { reason: result.reason } : {}),
        }
      : typeof result.model === "string"
        ? { model: result.model }
        : {}),
  };
}
