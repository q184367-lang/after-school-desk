import { DAILY_PROMPT } from "./ai-prompt.mjs";
import { validParentFeedback } from "./feedback-validation.mjs";

export function aiConfiguration(env) {
  const apiKey = env.AI_API_KEY || env.DASHSCOPE_API_KEY;
  const workspace = env.DASHSCOPE_WORKSPACE_ID;
  const base =
    env.AI_BASE_URL ||
    (workspace && /^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(workspace)
      ? `https://${workspace}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`
      : "");
  if (!apiKey || !base) return null;
  try {
    if (new URL(base).protocol !== "https:") return null;
  } catch {
    return null;
  }
  return {
    apiKey,
    endpoint: base.replace(/\/$/, "") + "/chat/completions",
    models: [
      ...new Set([
        env.AI_MODEL || "qwen-flash",
        env.AI_BACKUP_MODEL || "qwen-plus",
      ]),
    ].slice(0, 2),
  };
}

// Only observed facts reach the model. Never spread records containing internal scores.
function parentRecord(input) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("record");
  const output = {};
  const string = (value, max = 2000) => {
    if (typeof value !== "string" || value.length > max) throw Error("string");
    return value;
  };
  const list = (value) => {
    if (!Array.isArray(value) || value.length > 40) throw Error("list");
    return value.map((v) => string(v, 500));
  };
  for (const k of [
    "homework",
    "quality",
    "focus",
    "event",
    "handwriting",
    "discipline",
  ])
    if (input[k] !== undefined) output[k] = string(input[k]);
  for (const k of ["attitudes", "improvements"])
    if (input[k] !== undefined) output[k] = list(input[k]);
  for (const k of ["subjectChecks", "accuracy", "details"]) {
    if (input[k] === undefined) continue;
    if (!input[k] || typeof input[k] !== "object" || Array.isArray(input[k]))
      throw Error(k);
    output[k] = {};
    const allowed =
      k === "details"
        ? [
            "chinese",
            "math",
            "english",
            "habits",
            "routine",
            "social",
            "family",
          ]
        : ["chinese", "math", "english"];
    for (const key of allowed) {
      const value = input[k][key];
      if (value === undefined) continue;
      if (k === "details") output[k][key] = list(value);
      if (k === "accuracy") {
        if (
          value !== null &&
          (typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0 ||
            value > 100)
        )
          throw Error("accuracy");
        output[k][key] = value;
      }
      if (k === "subjectChecks") {
        if (!value || typeof value !== "object" || Array.isArray(value))
          throw Error("checks");
        output[k][key] = {};
        for (const field of ["inspection", "correction"])
          if (value[field] !== undefined)
            output[k][key][field] = string(value[field], 100);
      }
    }
  }
  return output;
}
const failure = (status, code, error) => ({ status, body: { code, error } });

export async function generateDaily(input, env) {
  let context;
  try {
    const { name, feedback, style, emoji, operation, length } = input || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 50 ||
      !feedback ||
      !["自然亲切", "简洁专业", "温和鼓励"].includes(style) ||
      typeof feedback.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(feedback.date) ||
      (operation !== undefined &&
        !["generate", "polish"].includes(operation)) ||
      (length !== undefined && !["简短", "详细"].includes(length)) ||
      (operation === "polish" &&
        (typeof feedback.text !== "string" ||
          !feedback.text.trim() ||
          feedback.text.length > 5000))
    )
      throw Error("input");
    context = {
      name,
      date: feedback.date,
      record: parentRecord(feedback.record),
      style,
      emoji: !!emoji,
      length: length || "简短",
      ...(operation === "polish" ? { draft: feedback.text } : {}),
    };
  } catch {
    return failure(400, "INVALID_INPUT", "请求格式不正确，请检查记录后重试");
  }
  const allowedSubjects = [
    { id: "chinese", name: "语文" },
    { id: "math", name: "数学" },
    { id: "english", name: "英语" },
  ]
    .filter(
      (s) =>
        Object.values(context.record.subjectChecks?.[s.id] || {}).some(
          Boolean,
        ) ||
        typeof context.record.accuracy?.[s.id] === "number" ||
        context.record.details?.[s.id]?.length ||
        context.record.event?.includes(s.name),
    )
    .map((s) => s.name);
  const layout = `本次允许输出的科目行仅有：${allowedSubjects.join("、") || "无（不输出任何科目行）"}。其他科目整行省略。只输出姓名问候、有事实的正文和可选的一句建议。`;
  const config = aiConfiguration(env);
  if (!config)
    return failure(503, "AI_NOT_CONFIGURED", "AI 未配置，请使用基础模板");
  for (const model of config.models) {
    try {
      const upstream = await fetch(config.endpoint, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          ...(model.startsWith("qwen-") ? { enable_thinking: false } : {}),
          temperature: 0.3,
          max_tokens: 900,
          messages: [
            { role: "system", content: DAILY_PROMPT + "\n" + layout },
            { role: "user", content: JSON.stringify(context) },
          ],
        }),
      });
      if (!upstream.ok) {
        await upstream.body?.cancel().catch(() => {});
        if ([401, 403].includes(upstream.status))
          return failure(
            502,
            "MODEL_AUTH_ERROR",
            "千问密钥或模型权限无效，请联系维护人员",
          );
        if (![408, 429].includes(upstream.status) && upstream.status < 500)
          return failure(
            502,
            "MODEL_REQUEST_ERROR",
            "AI 接口配置有误，请联系维护人员",
          );
        continue;
      }
      const result = await upstream.json();
      const text = result?.choices?.[0]?.message?.content;
      if (
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 5000 ||
        (input.operation &&
          !validParentFeedback(text, context.name, context.record))
      )
        continue;
      return { status: 200, body: { text: text.trim(), model } };
    } catch {
      /* Network, timeout and malformed output may use one backup model. */
    }
  }
  return failure(
    502,
    "MODELS_UNAVAILABLE",
    "AI 暂不可用或结果未通过检查，请稍后重试",
  );
}
