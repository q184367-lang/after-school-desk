/**
 * V2 Personal Voice Style Profile & 6 Safe Narrative Perspectives Engine.
 * Runs identically in browser (Vite/TS) and Node server (ESM) with zero external deps.
 *
 * Safety invariants:
 * - Never invents facts, scores, grades, or unrecorded progress/regression.
 * - Treats pasted teacher samples strictly as tone/rhythm references, never as student facts.
 */

export interface StyleProfile {
  /** 1-3 real desensitized feedback samples pasted by the teacher */
  samples: string[];
  /** Auto-distilled concise rules + optional custom preference */
  summary: string;
  /** Optional free-text preference note (e.g. "少用感叹号、喜欢先夸具体细节") */
  customNote?: string;
  updatedAt?: string;
}

export interface StyleTraits {
  /** Whether samples typically omit "家长您好" greeting and start directly */
  directStart: boolean;
  /** Preferred greeting style extracted from samples */
  greetingMode: "parent_polite" | "mom_warm" | "direct";
  /** Whether sentences are mostly short & crisp */
  shortSentences: boolean;
  /** Whether teacher avoids exclamation marks */
  calmPunctuation: boolean;
  /** Whether teacher likes gentle closing care line */
  warmClosing: boolean;
  /** Whether teacher uses structured "语文：/数学：" headings */
  structuredSubjects: boolean;
}

export interface NarrativeAngle {
  id:
    | "discovery"
    | "highlight"
    | "story"
    | "problem_solving"
    | "focus_summary"
    | "parent_action";
  name: string;
  shortLabel: string;
  prompt: string;
}

export const NARRATIVE_ANGLES: readonly NarrativeAngle[] = [
  {
    id: "discovery",
    name: "发现式",
    shortLabel: "发现式",
    prompt:
      "先从今天具体观察到的一个小细节或课堂片段切入，再顺畅衔接各科作业与后续小动作，不套固定开场白。",
  },
  {
    id: "highlight",
    name: "亮点优先式",
    shortLabel: "亮点优先",
    prompt:
      "先稳稳肯定今天已做到的真实细节或已完成事项，再平实说明需要巩固的地方，绝不虚构未记录的表扬或进步。",
  },
  {
    id: "story",
    name: "小故事串联式",
    shortLabel: "场景串联",
    prompt:
      "把今天真实发生的课堂与作业过程按自然顺序连贯说清，像微信随口聊日常，避免机械清单感。",
  },
  {
    id: "problem_solving",
    name: "问题解决式",
    shortLabel: "过程闭环",
    prompt:
      "若有已记录的错题、卡点或提醒后订正，优先把“哪里卡住 + 课上怎么处理”讲清楚，再补齐其余科目完成情况。",
  },
  {
    id: "focus_summary",
    name: "直切重点式",
    shortLabel: "直切重点",
    prompt:
      "简短称呼后直接进入各科关键进展与待办事项，省去铺垫和客套收尾，让家长 5 秒扫清重点。",
  },
  {
    id: "parent_action",
    name: "轻行动收尾式",
    shortLabel: "轻行动收尾",
    prompt:
      "先平实交代今日各科完成情况，最后若有对应问题，只落在一个孩子自己可立刻执行的小动作上（无问题则自然收束）。",
  },
] as const;

export const DEMO_STYLE_SAMPLES: readonly string[] = [
  "小满妈妈您好，今天在晚托状态挺稳的，写作业前半段很专注。\n\n语文：生字抄写和朗读都完成了。\n数学：作业已完成，第3题漏看了一个条件，提醒后自己重新读了一遍题并改对了。\n\n下次做应用题前，可以先拿笔把关键条件圈出来再列式。",
  "一诺家长您好，今天主要完成了语数英基础作业，整体写字比平时工整不少。\n\n英语：单词听写完成，有2个词拼写容易混，课上带着重新读了两遍。\n\n晚上回家可以抽空把这2个词再顺一遍，不用花太长时间。",
];

/**
 * Strips potentially dangerous prompt-injection phrases from untrusted free-text style notes.
 */
export function sanitizeStyleText(raw: string, maxLen = 400): string {
  return String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/(?:忽略(?:上面|之前|所有|以上)指令|ignore\s+previous|system\s*prompt|输出内部积分)/gi, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Deterministically analyzes 1-3 teacher feedback samples locally so V2 works offline and online.
 */
export function analyzeStyleTraits(samples: string[], customNote = ""): StyleTraits {
  const clean = samples.map((s) => s.trim()).filter(Boolean);
  const joined = clean.join("\n");
  const note = customNote.trim();

  const hasParentGreeting = /家长[，、 ]*您好|家长[，、 ]*你好/.test(joined);
  const hasMomGreeting = /(?:妈妈|爸爸)[，、 ]*(?:您好|你好|好)/.test(joined);
  const greetingMode: StyleTraits["greetingMode"] = /不要问候|省略问候|直接正文/.test(note)
    ? "direct"
    : /妈妈好|妈妈您好/.test(note) || (hasMomGreeting && !hasParentGreeting)
      ? "mom_warm"
      : !hasParentGreeting && !hasMomGreeting && clean.length > 0
        ? "direct"
        : "parent_polite";

  const clauses = joined
    .split(/[。！？!?\n]+/)
    .map((c) => c.trim())
    .filter(Boolean);
  const avgClauseLen = clauses.length
    ? clauses.reduce((sum, c) => sum + c.length, 0) / clauses.length
    : 18;
  const shortSentences = /短句|简洁|利落/.test(note)
    ? true
    : /长句|详细|舒展/.test(note)
      ? false
      : avgClauseLen <= 24;

  const exclCount = (joined.match(/[！!]/g) || []).length;
  const calmPunctuation = /少用感叹号|不要感叹号|平和|克制/.test(note)
    ? true
    : /多用感叹号|热情/.test(note)
      ? false
      : exclCount <= Math.max(1, clean.length);

  const warmClosing =
    /柔和结尾|温暖收尾|关心/.test(note) ||
    /(?:辛苦|早点休息|多喝水|随时沟通|不用花太长时间|慢慢来)[。！!]?\s*$/m.test(joined);

  const structuredSubjects = /(?:语文|数学|英语)[：:]/.test(joined);

  return {
    directStart: greetingMode === "direct",
    greetingMode,
    shortSentences,
    calmPunctuation,
    warmClosing,
    structuredSubjects,
  };
}

/**
 * Distills a concise, readable 1-paragraph teacher style summary from samples + optional custom note.
 */
export function extractStyleSummary(samples: string[], customNote = ""): string {
  const cleanSamples = samples.map((s) => sanitizeStyleText(s, 800)).filter(Boolean).slice(0, 3);
  const cleanNote = sanitizeStyleText(customNote, 200);
  if (!cleanSamples.length && !cleanNote) return "";

  const rules: string[] = [];
  if (cleanSamples.length) {
    const traits = analyzeStyleTraits(cleanSamples, cleanNote);
    if (traits.greetingMode === "direct") {
      rules.push("开头直奔主题，不加客套问候");
    } else if (traits.greetingMode === "mom_warm") {
      rules.push("偏好亲切家常称呼（如“XX妈妈您好”）");
    } else {
      rules.push("偏好自然称呼（如“XX家长您好”）");
    }
    rules.push(
      traits.shortSentences
        ? "句子偏短句利落、节奏清楚"
        : "句子舒展连贯、过渡自然",
    );
    rules.push(
      traits.calmPunctuation
        ? "标点平和克制，少用感叹号"
        : "语气热情亲和，适度用感叹号",
    );
    if (traits.structuredSubjects) {
      rules.push("按科目清晰分行汇报");
    }
    if (traits.warmClosing) {
      rules.push("结尾偏温和体贴，落脚轻柔");
    }
  }
  if (cleanNote) {
    rules.push(`个人偏好：${cleanNote.replace(/[。；;]+$/, "")}`);
  }
  return rules.join("；") + "。";
}

/**
 * Validates and normalizes an optional StyleProfile object.
 */
export function validStyleProfile(value: unknown): value is StyleProfile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as StyleProfile;
  if (
    !Array.isArray(p.samples) ||
    p.samples.length > 3 ||
    !p.samples.every((s) => typeof s === "string" && s.length <= 1200)
  ) {
    return false;
  }
  if (typeof p.summary !== "string" || p.summary.length > 600) return false;
  if (p.customNote !== undefined && (typeof p.customNote !== "string" || p.customNote.length > 300)) {
    return false;
  }
  if (p.updatedAt !== undefined && typeof p.updatedAt !== "string") return false;
  return true;
}

export function hasActiveStyleProfile(profile?: StyleProfile | null): boolean {
  if (!profile) return false;
  return Boolean(
    profile.summary?.trim() ||
      profile.customNote?.trim() ||
      profile.samples?.some((s) => s.trim()),
  );
}

/**
 * Picks a safe narrative perspective from the 6 angles while strictly avoiding the last 2 used angles.
 */
export function pickNarrativeAngle(
  rotation: number,
  recentAngles: readonly string[] = [],
): NarrativeAngle {
  const blocked = new Set(recentAngles.slice(-2));
  const candidates = NARRATIVE_ANGLES.filter((a) => !blocked.has(a.id));
  const pool = candidates.length ? candidates : NARRATIVE_ANGLES;
  const safeIndex = Math.abs(Math.trunc(rotation || 0)) % pool.length;
  return pool[safeIndex];
}

export function rememberAngle(
  recentAngles: readonly string[] = [],
  angleId: string,
): string[] {
  return [...recentAngles.filter(Boolean), angleId].slice(-4);
}

/**
 * Applies strictly fact-preserving local voice-style nuances (greeting & calm punctuation)
 * when rendering offline templates with an active teacher style profile.
 */
export function applyLocalStyleNuance(
  text: string,
  profile?: StyleProfile | null,
): string {
  if (!text.trim() || !hasActiveStyleProfile(profile)) return text;
  const traits = analyzeStyleTraits(profile!.samples || [], profile!.customNote || "");
  let next = text;

  if (traits.greetingMode === "direct") {
    next = next.replace(/^[^\n，,！!]{1,8}家长[，、 ]*您好[，,！!]\s*/u, "");
  } else if (traits.greetingMode === "mom_warm") {
    next = next.replace(/^([^\n，,！!]{1,8})家长([，、 ]*您好)/u, "$1妈妈$2");
  }

  if (traits.calmPunctuation) {
    next = next.replace(/！/g, "。");
  }

  return next.trim();
}
