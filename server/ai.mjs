import { DAILY_PROMPT } from "./ai-prompt.mjs";
import {
  acceptDailyFeedback,
  dailyWordingHints,
  normalizeSubjectHeadings,
  stripDecorativeEmoji,
} from "./fact-check.mjs";
import { createFeedback } from "../src/feedback.ts";
import { SERVER_AI_BUDGET_MS } from "../src/ai-budget.ts";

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

function templateRecord(record = {}) {
  return {
    homework: "未核实",
    quality: "未记录",
    focus: "未记录",
    ...record,
    attitudes: record.attitudes || [],
    improvements: record.improvements || [],
    event: record.event || "",
  };
}

function templateFallback(context, reason) {
  let text = `${context.name}家长您好！`;
  try {
    text = createFeedback(
      context.name,
      {
        studentId: "template",
        date: context.date,
        record: templateRecord(context.record),
        text: "",
        status: "未记录",
        sentAt: null,
        updatedAt: new Date().toISOString(),
      },
      context.style,
      context.emoji,
      0,
      context.length || "简短",
    );
  } catch {
    /* A greeting is still safer than an upstream error. */
  }
  if (!context.emoji) text = stripDecorativeEmoji(text);
  return {
    status: 200,
    body: {
      text,
      source: "template",
      fallback: true,
      ...(reason ? { reason } : {}),
    },
  };
}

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
  const started = Date.now();
  const remaining = () => SERVER_AI_BUDGET_MS - (Date.now() - started);
  const modelInput = JSON.stringify({
    ...context,
    wordingHints: dailyWordingHints(context.record),
  });
  // One attempt, then a single retry. A lone configured model is retried once.
  const attempts =
    config.models.length > 1
      ? config.models.slice(0, 2)
      : [config.models[0], config.models[0]];
  for (const model of attempts) {
    if (remaining() < 1500) break;
    try {
      const upstream = await fetch(config.endpoint, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(Math.min(15000, remaining() - 400)),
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
            { role: "user", content: modelInput },
          ],
        }),
      });
      if (!upstream.ok) {
        await upstream.body?.cancel().catch(() => {});
        // Auth and request-shape errors will not improve on a second call.
        if ([401, 403].includes(upstream.status))
          return templateFallback(context, "MODEL_AUTH_ERROR");
        const retryable = [408, 429].includes(upstream.status) || upstream.status >= 500;
        if (!retryable) return templateFallback(context);
        continue;
      }
      const result = await upstream.json();
      let text = result?.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim() || text.length > 5000)
        continue;
      if (!context.emoji) text = stripDecorativeEmoji(text);
      text = normalizeSubjectHeadings(text);
      if (!acceptDailyFeedback(text, context.name, context.record)) continue;
      return { status: 200, body: { text: text.trim(), model, source: "ai" } };
    } catch {
      /* Timeout, network, or a broken payload can use the one retry. */
    }
  }
  return templateFallback(context);
}
