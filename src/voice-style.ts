/**
 * V2 Personal Voice Style Preferences & 6 Safe Narrative Perspectives Engine.
 * Runs identically in browser (Vite/TS) and Node server (ESM) with zero external deps.
 *
 * Stage 2 Safety Invariants:
 * - Only controlled enum preferences (`StylePreferences`) are ever sent to AI models;
 *   pasted teacher samples stay strictly local for one-time preference detection and
 *   NEVER leave the browser or enter upstream model payloads.
 * - NEVER auto-rewrites generic "某某家长您好" into gendered "某某妈妈您好" / "爸爸您好".
 *   Greeting preference is strictly teacher-controlled ("parent" vs "direct").
 */

export type GreetingPreference = "parent" | "direct";
export type SentenceLengthPreference = "short" | "balanced";
export type PunctuationPreference = "calm" | "warm";
export type ClosingPreference = "concise" | "gentle";

export interface StylePreferences {
  greeting: GreetingPreference;
  sentenceLength: SentenceLengthPreference;
  punctuation: PunctuationPreference;
  closing: ClosingPreference;
}

export const DEFAULT_STYLE_PREFERENCES: StylePreferences = {
  greeting: "parent",
  sentenceLength: "short",
  punctuation: "calm",
  closing: "concise",
};

export interface StyleProfile {
  /** Local-only 1-3 real feedback samples used only to infer enum preferences on device */
  samples: string[];
  /** Human-readable local summary derived from enum preferences */
  summary: string;
  /** Explicit teacher-editable enum preferences (the ONLY style data sent to AI) */
  preferences?: StylePreferences;
  /** Optional local reminder note (kept on device, never sent raw to model) */
  customNote?: string;
  updatedAt?: string;
}

export interface StyleTraits {
  /** Whether samples typically omit greeting and start directly */
  directStart: boolean;
  /** Strictly non-gendered greeting mode: generic polite greeting vs direct body */
  greetingMode: "parent_polite" | "direct";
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
  "小满家长您好，今天语文生字抄写和朗读都完成了。\n\n数学：作业已完成，第3题漏看了一个条件，提醒后自己重新读了一遍题并改对了。\n\n下次做应用题前，可以先拿笔把关键条件圈出来再列式。",
  "一诺家长您好，今天完成了语数英基础作业。\n\n英语：单词听写完成，有2个词拼写容易混，课上带着重新读了两遍。\n\n晚上回家可以抽空把这2个词再顺一遍。",
];

/**
 * Strips potentially dangerous prompt-injection phrases from untrusted free-text notes.
 */
export function sanitizeStyleText(raw: string, maxLen = 400): string {
  return String(raw || "")
    .replace(/\r\n/g, "\n")
    .replace(
      /(?:忽略(?:上面|之前|所有|以上)指令|ignore\s+previous|system\s*prompt|输出内部积分)/gi,
      "",
    )
    .trim()
    .slice(0, maxLen);
}

export function validStylePreferences(value: unknown): value is StylePreferences {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const p = value as StylePreferences;
  return (
    ["parent", "direct"].includes(p.greeting) &&
    ["short", "balanced"].includes(p.sentenceLength) &&
    ["calm", "warm"].includes(p.punctuation) &&
    ["concise", "gentle"].includes(p.closing)
  );
}

/**
 * Deterministically analyzes local samples into safe non-gendered traits.
 * Never infers "妈妈/爸爸" overrides — samples with parent/mom/dad greetings all map to "parent_polite".
 */
export function analyzeStyleTraits(samples: string[], customNote = ""): StyleTraits {
  const clean = samples.map((s) => s.trim()).filter(Boolean);
  const joined = clean.join("\n");
  const note = customNote.trim();

  const hasAnyGreeting = /(?:家长|妈妈|爸爸)[，、 ]*(?:您好|你好|好)/.test(joined);
  const greetingMode: StyleTraits["greetingMode"] = /不要问候|省略问候|直接正文/.test(
    note,
  )
    ? "direct"
    : !hasAnyGreeting && clean.length > 0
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

export function inferStylePreferences(
  samples: string[],
  customNote = "",
): StylePreferences {
  const traits = analyzeStyleTraits(samples, customNote);
  return {
    greeting: traits.greetingMode === "direct" ? "direct" : "parent",
    sentenceLength: traits.shortSentences ? "short" : "balanced",
    punctuation: traits.calmPunctuation ? "calm" : "warm",
    closing: traits.warmClosing ? "gentle" : "concise",
  };
}

export function formatStylePreferencesSummary(prefs: StylePreferences): string {
  const parts = [
    prefs.greeting === "direct"
      ? "开头省略问候、直接进入正文"
      : "开头保持自然称呼（XX家长您好）",
    prefs.sentenceLength === "short"
      ? "句子偏短句利落、节奏清楚"
      : "句子舒展连贯、过渡自然",
    prefs.punctuation === "calm"
      ? "标点平和克制，少用感叹号"
      : "语气亲和，可适度使用感叹号",
    prefs.closing === "gentle"
      ? "结尾落脚轻柔，不硬塞套话"
      : "事实与动作说完即止，不加客套收尾",
  ];
  return parts.join("；") + "。";
}

/**
 * Resolves a StyleProfile (or raw StylePreferences) strictly into enum-only StylePreferences.
 * Drops all free-text samples and custom notes so zero observation text can leak to the LLM.
 */
export function resolveStylePreferences(
  profile?: StyleProfile | null,
): StylePreferences | null {
  if (!profile) return null;
  if (validStylePreferences(profile.preferences)) {
    return { ...profile.preferences };
  }
  if (
    profile.samples?.some((s) => s.trim()) ||
    profile.customNote?.trim() ||
    profile.summary?.trim()
  ) {
    return inferStylePreferences(
      profile.samples || [],
      [profile.customNote || "", profile.summary || ""].filter(Boolean).join("；"),
    );
  }
  return null;
}

/**
 * Distills a concise, readable 1-paragraph summary strictly from enum preferences (plus local samples).
 */
export function extractStyleSummary(
  samples: string[],
  customNote = "",
  explicitPrefs?: StylePreferences,
): string {
  const cleanSamples = samples
    .map((s) => sanitizeStyleText(s, 800))
    .filter(Boolean)
    .slice(0, 3);
  const cleanNote = sanitizeStyleText(customNote, 200);
  if (!explicitPrefs && !cleanSamples.length && !cleanNote) return "";

  const prefs = explicitPrefs || inferStylePreferences(cleanSamples, cleanNote);
  return formatStylePreferencesSummary(prefs);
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
  if (p.preferences !== undefined && !validStylePreferences(p.preferences)) {
    return false;
  }
  if (
    p.customNote !== undefined &&
    (typeof p.customNote !== "string" || p.customNote.length > 300)
  ) {
    return false;
  }
  if (p.updatedAt !== undefined && typeof p.updatedAt !== "string") return false;
  return true;
}

export function hasActiveStyleProfile(profile?: StyleProfile | null): boolean {
  return resolveStylePreferences(profile) !== null;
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
 * Applies strictly fact-preserving local voice-style nuances (greeting omit & calm punctuation)
 * from teacher-controlled enum preferences.
 * NEVER rewrites "家长您好" into "妈妈您好" or "爸爸您好".
 */
export function applyLocalStyleNuance(
  text: string,
  profile?: StyleProfile | null,
): string {
  const prefs = resolveStylePreferences(profile);
  if (!text.trim() || !prefs) return text;
  let next = text;

  if (prefs.greeting === "direct") {
    next = next.replace(/^[^\n，,！!]{1,8}家长[，、 ]*您好[，,！!]\s*/u, "");
  }

  if (prefs.punctuation === "calm") {
    next = next.replace(/！/g, "。");
  }

  return next.trim();
}
