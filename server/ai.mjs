import { prepareGrounded, groundedPrompt, draftConflict } from "./grounded-daily.mjs";
import { parentText } from "../src/weekly.ts";
import { effectiveObservation, homeworkStatuses } from "../src/subject-record.ts";
import { formatParentText } from "../src/text-format.ts";
import { chooseAdvice } from "../src/advice-variants.ts";
import {
  DAILY_PROMPT,
  DAILY_TASKS,
  NATURAL_WRITING,
  WECHAT_PATTERNS,
  ADVICE_WRITING,
  SUBJECT_CONTEXT_RULES,
  STYLE_CONTRACTS,
  LENGTH_CONTRACTS,
  STYLE_PROFILE_GUARD,
} from "./ai-prompt.mjs";
import {
  formatStylePreferencesSummary,
  pickNarrativeAngle,
  resolveStylePreferences,
  validStylePreferences,
} from "../src/voice-style.ts";
import {
  mergeSegmentProposal,
  splitDraftSegments,
  validateRefineProposal,
} from "../src/refine-proposal.ts";
import {
  dailyFeedbackIssue,
  missingDailyFacts,
  dailyWordingHints,
  normalizeSubjectHeadings,
  stripDecorativeEmoji,
} from "./fact-check.mjs";
import { createFeedback } from "../src/feedback.ts";
import { SERVER_AI_BUDGET_MS } from "../src/ai-budget.ts";

export function aiConfiguration(env) {
  const apiKey = env.AI_API_KEY || env.DASHSCOPE_API_KEY;
  const workspace = env.DASHSCOPE_WORKSPACE_ID;
  const apiType = env.AI_API_TYPE === "anthropic" ? "anthropic" : "openai";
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
  const cleanBase = base.replace(/\/+$/, "");
  const endpoint =
    apiType === "anthropic"
      ? /\/messages$/i.test(cleanBase)
        ? cleanBase
        : /\/v\d+$/i.test(cleanBase)
          ? `${cleanBase}/messages`
          : `${cleanBase}/v1/messages`
      : /\/chat\/completions$/i.test(cleanBase)
        ? cleanBase
        : `${cleanBase}/chat/completions`;
  const primaryModel = env.AI_MODEL || "qwen-flash";
  const backupModel =
    env.AI_BACKUP_MODEL !== undefined ? env.AI_BACKUP_MODEL : "qwen-plus";
  const models = [
    ...new Set([primaryModel, backupModel].filter(Boolean)),
  ].slice(0, 2);
  return {
    apiType,
    apiKey,
    endpoint,
    providerLabel:
      typeof env.AI_PROVIDER_LABEL === "string"
        ? env.AI_PROVIDER_LABEL.trim()
        : "",
    models,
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
        if (value.homeworkStatus !== undefined) {
          if (!homeworkStatuses.includes(value.homeworkStatus)) throw Error("status");
          output[k][key].homeworkStatus = value.homeworkStatus;
        }
        if (value.learningNote !== undefined) output[k][key].learningNote = string(value.learningNote, 1000);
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

function renderReference(context) {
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
      true, context.dailyLayout,
    );
  } catch {
    /* A greeting is still safer than an upstream error. */
  }
  return formatParentText(text, context.emoji);
}

function templateFallback(context, reason) {
  return {
    status: 200,
    body: {
      text: context.draft || renderReference(context),
      source: "template",
      fallback: true,
      ...(reason ? { reason } : {}),
    },
  };
}

const retryGuidance = {
  fact_or_layout: "核对称呼、科目行格式，移除记录中没有的评价或科目。",
  contradicted_fact: "依据草稿修正与记录相反的陈述和未经记录的评价。",
  missing_checked_fact: "逐项对照 wordingHints，把漏掉的勾选项补齐。missingFacts中列出具体遗漏项和已认可的措辞，须保留其含义；建议类合并表达，不可省略。",
  style_too_similar: "上次改写与原稿句式过于雷同或混入了非目标语气的词。请在保留全部事实的前提下，严格按“本次目标语气”重写开头、连接方式和建议句式，避免照搬原稿开头。",
  refine_fact_lock: "上次精修提案遗漏了锁定的题号、否定、提醒限定或未完成项，或改动了非指定段落。请严格保留全部锁定事实并只微调指定句段。",
};

/**
 * Robustly extracts and parses a JSON object from grounded model responses,
 * handling Markdown ```json code fences, stray surrounding prose, empty strings, and truncated JSON.
 */
export function parseGroundedJson(raw) {
  if (typeof raw !== "string") throw Error("empty_grounded_json");
  let cleaned = raw.trim();
  if (!cleaned) throw Error("empty_grounded_json");
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) cleaned = fenceMatch[1].trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw Error("truncated_grounded_json");
  }
  const parsed = JSON.parse(cleaned.slice(start, end + 1));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw Error("invalid_grounded_json");
  }
  return parsed;
}
const OPERATION_TEMPERATURE = {
  generate: 0.35,
  polish: 0.45,
  restyle: 0.55,
  refine: 0.45,
};
const normalizeCompare = (value) =>
  String(value || "").replace(/[\s，,。！？!?;；：:、]/g, "");
function styleNeedsRetry(text, context) {
  if (context.operation !== "restyle" || !context.draft) return false;
  const before = normalizeCompare(context.draft);
  const after = normalizeCompare(text);
  if (before && before === after) return true;
  if (context.style === "简洁专业" && /(?:不妨|慢慢|哦|呀|呢|啦)/.test(text))
    return true;
  return false;
}
const correctionPrompt =
  "上次生成的文案未通过核对。referenceDraft仅用于核对观察事实，不是要复制的成品模板。把missingFacts融入正文，requiredLearningNotes原句独立保留，不省略句中的学科或时间词，不改写一遍后又重复抄原句。重试仍须给出针对当天困难的具体建议，依据具体学习情况及suggestionPlan，避开近期已用做法；不能以检查为由取消建议或套用固定模板结尾。全部已选关注项仍须保留，可合并表达。";

export async function generateDaily(input, env) {
  let context;
  try {
    const {
      name,
      feedback,
      style,
      emoji,
      operation,
      length,
      instruction,
      targetSegmentIndex,
      stylePreferences,
      styleProfile,
      recentAngles,
    } = input || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 50 ||
      !feedback ||
      !["自然亲切", "简洁专业", "温和鼓励"].includes(style) ||
      typeof feedback.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(feedback.date) ||
      (operation !== undefined &&
        !["generate", "polish", "restyle", "refine"].includes(operation)) ||
      (length !== undefined && !["简短", "详细"].includes(length)) ||
      (["polish", "restyle", "refine"].includes(operation) &&
        (typeof feedback.text !== "string" ||
          !feedback.text.trim() ||
          feedback.text.length > 5000)) ||
      (operation === "refine" &&
        (typeof instruction !== "string" ||
          !instruction.trim() ||
          instruction.length > 200)) ||
      (targetSegmentIndex !== undefined &&
        (!Number.isInteger(targetSegmentIndex) ||
          targetSegmentIndex < 0 ||
          targetSegmentIndex >= 20))
    )
      throw Error("input");
    // Stage 2: Only controlled enum preferences may reach the model.
    // Raw observation samples are NEVER forwarded upstream.
    let resolvedStylePreferences = null;
    if (stylePreferences !== undefined && stylePreferences !== null) {
      if (!validStylePreferences(stylePreferences)) throw Error("stylePreferences");
      resolvedStylePreferences = { ...stylePreferences };
    } else if (styleProfile !== undefined && styleProfile !== null) {
      if (typeof styleProfile !== "object" || Array.isArray(styleProfile))
        throw Error("styleProfile");
      const rawSamples =
        styleProfile.samples === undefined ? [] : styleProfile.samples;
      if (
        !Array.isArray(rawSamples) ||
        rawSamples.length > 3 ||
        !rawSamples.every((s) => typeof s === "string" && s.length <= 1200)
      )
        throw Error("styleProfile");
      if (
        styleProfile.summary !== undefined &&
        (typeof styleProfile.summary !== "string" ||
          styleProfile.summary.length > 600)
      )
        throw Error("styleProfile");
      if (
        styleProfile.customNote !== undefined &&
        (typeof styleProfile.customNote !== "string" ||
          styleProfile.customNote.length > 300)
      )
        throw Error("styleProfile");
      resolvedStylePreferences = resolveStylePreferences(styleProfile);
    }
    let validatedRecentAngles = [];
    if (recentAngles !== undefined) {
      if (
        !Array.isArray(recentAngles) ||
        recentAngles.length > 6 ||
        !recentAngles.every((a) => typeof a === "string" && a.length <= 40)
      )
        throw Error("recentAngles");
      validatedRecentAngles = recentAngles;
    }
    const recent = input.recentFeedbacks || [];
    if (!Array.isArray(recent) || recent.length > 7) throw Error("recent");
    const seenDates = new Set();
    const recentFeedbacks = recent.map((row) => {
      const age = (Date.parse(feedback.date + "T00:00:00Z") - Date.parse(row.date + "T00:00:00Z")) / 86400000;
      if (!row || typeof feedback.studentId !== "string" || row.studentId !== feedback.studentId || typeof row.id !== "string" || row.id.length>150 || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || !(age>0&&age<=30) || seenDates.has(row.date) || typeof row.content !== "string" || row.content.length>600 || (row.mode && row.mode !== "after-school")) throw Error("recent");
      seenDates.add(row.date);
      return {id:row.id,date:row.date,content:parentText(row.content),record:row.record ? effectiveObservation(parentRecord(row.record)) : {}};
    });
    context = {
      name,
      dailyLayout: typeof feedback.studentId === "string",
      recentFeedbacks,
      operation: operation || "generate",
      date: feedback.date,
      record: effectiveObservation(parentRecord(feedback.record)),
      style,
      emoji: !!emoji,
      length: length || "简短",
      recentAngles: validatedRecentAngles,
      ...(resolvedStylePreferences
        ? {
            teacherStylePreferences: resolvedStylePreferences,
            teacherStyleSummary: formatStylePreferencesSummary(
              resolvedStylePreferences,
            ),
          }
        : {}),
      ...(["polish", "restyle", "refine"].includes(operation)
        ? { draft: feedback.text }
        : {}),
      ...(operation === "refine"
        ? {
            refineInstruction: String(instruction).trim(),
            ...(targetSegmentIndex !== undefined ? { targetSegmentIndex } : {}),
          }
        : {}),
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
  const layout = `本次允许谈及的科目仅有：${allowedSubjects.join("、") || "无（不输出任何科目）"}。其他科目省略；涉及具体学科记录时按“语文：… / 数学：… / 英语：…”每科独立一行（科目间单换行，开场、分科与建议三大块间空一行）。只输出有事实的正文和可选的一句建议，问候可省略。`;
  const config = aiConfiguration(env);
  if (!config)
    return failure(503, "AI_NOT_CONFIGURED", "AI 未配置，请使用基础模板");
  const started = Date.now();
  const remaining = () => SERVER_AI_BUDGET_MS - (Date.now() - started);
  const rotation = [...context.name + context.date].reduce((sum, char) => sum + char.charCodeAt(0), 0)
    + (Number.isSafeInteger(input?.feedback?.generationCount) ? input.feedback.generationCount : 0);
  const recentText = context.recentFeedbacks.map(row=>row.content).join("\n");
  const suggestionPlan = (context.record.improvements || []).map((label) => ({label, wording: chooseAdvice(label, rotation, (context.draft || "") + "\n" + recentText)}));
  const modern = context.dailyLayout || Object.values(context.record.subjectChecks || {}).some(c => c.homeworkStatus !== undefined || c.learningNote !== undefined);
  const evidence =
    modern && context.operation !== "refine"
      ? prepareGrounded(context, rotation, recentText)
      : null;
  const conflict = evidence && draftConflict(context.draft, context.record);
  if (conflict) return {status: 200, body:{text:context.draft, fallback:true, reason:"DRAFT_CONFLICT", reviewNote:conflict}};
  const {
    recentFeedbacks: _history,
    recentAngles: _angles,
    teacherStyleSummary: _styleSummary,
    ...today
  } = context;
  const selectedAngle = pickNarrativeAngle(rotation, context.recentAngles);
  const openingAngle = `切入角度：${selectedAngle.name}——${selectedAngle.prompt}`;
  const avoidOpening =
    context.draft && context.operation !== "generate"
      ? context.draft.trim().slice(0, 14)
      : "";
  const refineSegments =
    context.operation === "refine" && context.draft
      ? splitDraftSegments(context.draft)
      : [];
  const targetSegmentText =
    context.targetSegmentIndex !== undefined &&
    refineSegments[context.targetSegmentIndex]
      ? refineSegments[context.targetSegmentIndex]
      : "";
  const modelInput = {
    ...today,
    wordingHints: dailyWordingHints(context.record),
    suggestionPlan,
    requiredLearningNotes: Object.entries(context.record.subjectChecks || {}).filter(([,check])=>check.learningNote?.trim()).map(([subject,check])=>({subject,text:check.learningNote.trim()})),
    openingAngle,
    narrativeAngle: {
      id: selectedAngle.id,
      name: selectedAngle.name,
      guide: selectedAngle.prompt,
    },
    ...(avoidOpening ? { avoidOpening } : {}),
    ...(context.refineInstruction
      ? { refineInstruction: context.refineInstruction }
      : {}),
    ...(targetSegmentText
      ? {
          targetSegmentIndex: context.targetSegmentIndex,
          targetSegmentText,
        }
      : {}),
  };
  // One attempt, then a single retry. A lone configured model is retried once.
  const attempts =
    config.models.length > 1
      ? config.models.slice(0, 2)
      : [config.models[0], config.models[0]];
  let issue = "";
  let missingFacts = [];
  let retainedAdvice = "";
  let stripOptionalParams = false;
  const adviceSentence = /(?:建议[：:]?|下次(?:可以|先|不妨)|接下来可以)[^。！？\n]+[。！？]?/u;
  for (const [attemptIndex, model] of attempts.entries()) {
    if (remaining() < 1500) break;
    const systemPrompt = evidence
      ? [
          groundedPrompt,
          `本次叙事视角【${selectedAngle.name}】：${selectedAngle.prompt}`,
          context.teacherStyleSummary
            ? `${STYLE_PROFILE_GUARD}\n老师个人表达偏好：${context.teacherStyleSummary}`
            : "",
        ]
          .filter(Boolean)
          .join("\n")
      : [
          DAILY_PROMPT,
          STYLE_CONTRACTS[context.style],
          LENGTH_CONTRACTS[context.length],
          openingAngle,
          context.teacherStyleSummary
            ? `${STYLE_PROFILE_GUARD}\n老师个人表达偏好：${context.teacherStyleSummary}`
            : "",
          NATURAL_WRITING,
          WECHAT_PATTERNS,
          ADVICE_WRITING,
          SUBJECT_CONTEXT_RULES,
          DAILY_TASKS[context.operation],
          targetSegmentText
            ? `本次只精修第 ${context.targetSegmentIndex + 1} 段（targetSegmentText），仅输出修改后的该单段正文，不要输出其他段落，严禁删改题号、否定、提醒限定和未完成项。`
            : "",
          layout,
          issue &&
            (context.operation === "generate"
              ? correctionPrompt
              : "上次改写未通过检查。仍以原draft的事实为底稿，只修正未通过的部分，不用模板替换人工修改。"),
          retryGuidance[issue],
        ]
          .filter(Boolean)
          .join("\n");
    const input = evidence
      ? {
          operation: context.operation,
          style: context.style,
          length: context.length,
          narrativeAngle: selectedAngle.name,
          ...(context.teacherStylePreferences
            ? { teacherStylePreferences: context.teacherStylePreferences }
            : {}),
          facts: evidence.facts,
          actions: evidence.actions,
          ...(issue ? { retry: "核对每行的ID与可用编号" } : {}),
        }
      : {
          ...modelInput,
          ...(issue ? { missingFacts } : {}),
          ...(issue && context.operation === "generate"
            ? {
                referenceDraft: renderReference({
                  ...context,
                  record: { ...context.record, improvements: [] },
                }),
              }
            : {}),
        };
    try {
      const isAnthropic = config.apiType === "anthropic";
      const temperature = OPERATION_TEMPERATURE[context.operation] ?? 0.35;
      const effectiveSystem =
        isAnthropic && evidence
          ? `${systemPrompt}\n请只输出一个合法的 JSON 对象，不要附加任何说明文字。`
          : systemPrompt;
      const upstream = await fetch(config.endpoint, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(Math.min(15000, remaining() - 400)),
        headers: isAnthropic
          ? {
              "x-api-key": config.apiKey,
              "anthropic-version": "2023-06-01",
              "Content-Type": "application/json",
            }
          : {
              Authorization: `Bearer ${config.apiKey}`,
              "Content-Type": "application/json",
            },
        body: JSON.stringify(
          isAnthropic
            ? {
                model,
                max_tokens: 900,
                temperature,
                system: effectiveSystem,
                messages: [{ role: "user", content: JSON.stringify(input) }],
              }
            : {
                model,
                ...(!stripOptionalParams && model.startsWith("qwen-")
                  ? { enable_thinking: false }
                  : {}),
                ...(evidence ? { response_format: { type: "json_object" } } : {}),
                temperature,
                max_tokens: 900,
                messages: [
                  { role: "system", content: effectiveSystem },
                  { role: "user", content: JSON.stringify(input) },
                ],
              },
        ),
      });
      if (!upstream.ok) {
        await upstream.body?.cancel().catch(() => {});
        if ([401, 403].includes(upstream.status))
          return templateFallback(context, "MODEL_AUTH_ERROR");
        // Stage 2: Upstream 400 must NOT skip backup model / parameter-safe retry.
        if (upstream.status === 400 && attemptIndex < attempts.length - 1) {
          stripOptionalParams = true;
          continue;
        }
        const retryable = [408, 429].includes(upstream.status) || upstream.status >= 500;
        if (!retryable) return templateFallback(context);
        continue;
      }
      const result = await upstream.json();
      let text = isAnthropic
        ? result?.content?.find((part) => part?.type === "text")?.text ??
          result?.content?.[0]?.text
        : result?.choices?.[0]?.message?.content;
      if (typeof text !== "string" || !text.trim() || text.length > 5000)
        continue;
      if (evidence) {
        try {
          const parsed = parseGroundedJson(text);
          const parentCopy = evidence.render(parsed);
          if (!parentCopy.trim()) return templateFallback(context);
          return {
            status: 200,
            body: {
              text: parentCopy,
              model,
              ...(config.providerLabel ? { providerLabel: config.providerLabel } : {}),
              source: "ai",
              angleId: selectedAngle.id,
            },
          };
        } catch {
          issue = "unsupported_evidence";
          continue;
        }
      }
      if (targetSegmentText && context.draft) {
        text = mergeSegmentProposal(
          context.draft,
          context.targetSegmentIndex,
          text.trim(),
        );
      }
      text = formatParentText(normalizeSubjectHeadings(text), context.emoji);
      if (retainedAdvice && !adviceSentence.test(text)) text = text.trim() + "\n\n" + retainedAdvice;
      if (context.operation === "refine" && context.draft) {
        const recordNoteText = [
          context.record.event || "",
          ...Object.values(context.record.subjectChecks || {}).map(
            (c) => c?.learningNote || "",
          ),
        ].join("\n");
        const lockCheck = validateRefineProposal(
          context.draft,
          text,
          recordNoteText,
          context.targetSegmentIndex,
        );
        if (!lockCheck.ok) {
          issue = "refine_fact_lock";
          continue;
        }
      }
      issue = dailyFeedbackIssue(text, context.name, context.record);
      if (!issue && attemptIndex === 0 && styleNeedsRetry(text, context)) {
        issue = "style_too_similar";
        continue;
      }
      if (issue === "missing_checked_fact" && !retainedAdvice) {
        const candidate = text.match(adviceSentence)?.[0] || "";
        if (!/\d+\s*(?:分钟|小时|次|遍|天)/.test(candidate)) retainedAdvice = candidate;
      }
      if (issue) {
        missingFacts = missingDailyFacts(text, context.record);
        if (issue === "missing_checked_fact" && attemptIndex === attempts.length - 1 && missingFacts.length) {
          // Only restore known selected facts; never repair contradictory or invented claims.
          const factual = missingFacts.filter((item) => !context.record.improvements?.includes(item.label));
          const suggestions = missingFacts.filter((item) => context.record.improvements?.includes(item.label));
          const repaired = [text.trim(), ...factual.map((item) => /[。！？]$/.test(item.wording.trim()) ? item.wording.trim() : item.wording.trim() + "。"), suggestions.length ? "建议：" + suggestions.map((item) => suggestionPlan.find((plan) => plan.label === item.label)?.wording || item.wording).join("；") + "。" : ""].filter(Boolean).join("\n\n");
          if (!dailyFeedbackIssue(repaired, context.name, context.record))
            return {
              status: 200,
              body: {
                text: repaired,
                model,
                ...(config.providerLabel ? { providerLabel: config.providerLabel } : {}),
                source: "ai",
                factsRestored: true,
                angleId: selectedAngle.id,
              },
            };
        }
        continue;
      }
      return {
        status: 200,
        body: {
          text: text.trim(),
          model,
          ...(config.providerLabel ? { providerLabel: config.providerLabel } : {}),
          source: "ai",
          angleId: selectedAngle.id,
        },
      };
    } catch {
      /* Timeout, network, or a broken payload can use the one retry. */
    }
  }
  if (issue) console.info("daily_ai_output_rejected", issue);
  return templateFallback(context);
}
