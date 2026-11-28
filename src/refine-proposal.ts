/**
 * Stage 2 Segment-Targeted Refine Proposal Engine with Strict Fact Locking.
 * Shared across browser UI and Node server (`server/ai.mjs`).
 *
 * Guarantees:
 * - Question numbers, numeric facts, negations, reminders ("提醒后"),
 *   unfinished/pending items, and subject attribution are locked against mutation.
 * - Any refine proposal that drops a locked fact, flips a negation, promotes
 *   "提醒后" to "主动/独立", invents an unrecorded subject, or injects banned
 *   clichés is rejected while keeping the original draft untouched.
 */

export interface FactLock {
  kind: "number" | "negation_todo" | "reminder" | "subject";
  token: string;
  label: string;
}

export interface RefineValidationResult {
  ok: boolean;
  reason?: string;
  missingLocks?: string[];
  inventedClaims?: string[];
}

export interface RefineProposal {
  original: string;
  proposed: string;
  instruction: string;
  targetSegmentIndex?: number;
  source: "ai" | "local";
  lockedCount: number;
  diff: DiffSegment[];
}

export interface DiffSegment {
  index: number;
  kind: "same" | "changed";
  before: string;
  after: string;
}

const normalizeSpace = (s: string) => s.replace(/\s+/g, "");

export function splitDraftSegments(text: string): string[] {
  return String(text || "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Merges a proposed replacement for a single segment back into the full draft,
 * guaranteeing every other segment remains byte-for-byte identical.
 */
export function mergeSegmentProposal(
  original: string,
  targetSegmentIndex: number,
  replacementSegment: string,
): string {
  const parts = original.split(/(\n+)/);
  let segCursor = 0;
  const out = [...parts];
  for (let i = 0; i < out.length; i += 2) {
    if (!out[i].trim()) continue;
    if (segCursor === targetSegmentIndex) {
      out[i] = replacementSegment.trim();
      break;
    }
    segCursor += 1;
  }
  return out.join("").trim();
}

const QUESTION_NUMBER_PATTERNS: RegExp[] = [
  /第\s*\d+\s*[题问页行段课单元次章]/g,
  /第[一二三四五六七八九十百]+\s*[题问页行段课单元次章]/g,
  /\b(?:U|Unit\s*)\d+\b/gi,
  /\d+\s*[道个处遍题页次行]/g,
];

interface NegationRule {
  id: string;
  detect: RegExp;
  preserve: RegExp;
  forbidFlip?: RegExp;
}

const NEGATION_TODO_RULES: NegationRule[] = [
  {
    id: "未完成事项",
    detect: /未完成|还没(?:有)?完成|没(?:有)?写完|尚未完成/,
    preserve: /未完成|还没(?:有)?完成|没(?:有)?写完|尚未完成|待完成/,
    forbidFlip: /作业(?:已|已经)?全部完成|作业已完成|作业都完成了/,
  },
  {
    id: "待订正事项",
    detect: /尚未订正|还没(?:有)?订正|待订正|未订正/,
    preserve: /尚未订正|还没(?:有)?订正|待订正|未订正/,
    forbidFlip: /错题已经订正|错题已订正|已经改好/,
  },
  {
    id: "遗漏/漏看事实",
    detect: /漏看|漏写|漏答|漏读|漏字|漏标|漏填|遗漏/,
    preserve: /漏看|漏写|漏答|漏读|漏字|漏标|漏填|遗漏/,
  },
  {
    id: "作业留在学校",
    detect: /留在学校/,
    preserve: /留在学校/,
  },
  {
    id: "作业在学校已上交",
    detect: /在学校已上交|校内已交|已在学校交/,
    preserve: /上交|交了|已交/,
  },
  {
    id: "没有布置作业",
    detect: /没有布置|无作业/,
    preserve: /没有布置|没布置|无作业/,
  },
];

const BANNED_CLICHES = [
  "值得肯定的进步",
  "状态比较稳定",
  "摸清解题思路",
  "整体表现良好",
  "总体表现良好",
  "相信在家校共同努力下",
  "希望继续保持",
];

const SUBJECT_NAMES = ["语文", "数学", "英语"] as const;

export function extractFactLocks(
  original: string,
  extraSourceText = "",
): FactLock[] {
  const combined = [original, extraSourceText].filter(Boolean).join("\n");
  const locks: FactLock[] = [];
  const seen = new Set<string>();

  const push = (lock: FactLock) => {
    const key = `${lock.kind}:${normalizeSpace(lock.token)}`;
    if (seen.has(key)) return;
    seen.add(key);
    locks.push(lock);
  };

  for (const rx of QUESTION_NUMBER_PATTERNS) {
    const matches = original.match(rx) || [];
    for (const m of matches) {
      push({ kind: "number", token: m.trim(), label: `题号/数字「${m.trim()}」` });
    }
  }

  for (const rule of NEGATION_TODO_RULES) {
    if (rule.detect.test(original)) {
      push({ kind: "negation_todo", token: rule.id, label: rule.id });
    }
  }

  if (/提醒后|提醒才|需要提醒/.test(combined)) {
    push({ kind: "reminder", token: "提醒", label: "「提醒后/需提醒」限定" });
  }

  for (const subj of SUBJECT_NAMES) {
    if (original.includes(subj)) {
      push({ kind: "subject", token: subj, label: `学科「${subj}」` });
    }
  }

  return locks;
}

/**
 * Validates that a refine proposal preserves every locked fact, question number,
 * negation, reminder qualifier, unfinished item, and subject boundary.
 */
export function validateRefineProposal(
  original: string,
  proposed: string,
  extraSourceText = "",
  targetSegmentIndex?: number,
): RefineValidationResult {
  const origTrim = original.trim();
  const propTrim = proposed.trim();
  if (!propTrim) {
    return { ok: false, reason: "精修提案为空，已保留原稿" };
  }
  if (origTrim === propTrim) {
    return { ok: false, reason: "提案与原稿一致，无需修改" };
  }

  // If scoped to a single segment, all other segments must remain untouched.
  if (targetSegmentIndex !== undefined) {
    const origSegs = splitDraftSegments(origTrim);
    const propSegs = splitDraftSegments(propTrim);
    if (origSegs.length !== propSegs.length) {
      return {
        ok: false,
        reason: "指定句段精修改变了段落数量，已拦截并保留原稿",
      };
    }
    for (let i = 0; i < origSegs.length; i++) {
      if (i !== targetSegmentIndex && origSegs[i] !== propSegs[i]) {
        return {
          ok: false,
          reason: `第 ${i + 1} 段不在本次指定精修范围内却被改动，已拦截并保留原稿`,
        };
      }
    }
  }

  const locks = extractFactLocks(origTrim, extraSourceText);
  const missingLocks: string[] = [];
  const inventedClaims: string[] = [];
  const normProp = normalizeSpace(propTrim);

  for (const lock of locks) {
    if (lock.kind === "number") {
      if (!normProp.includes(normalizeSpace(lock.token))) {
        missingLocks.push(lock.label);
      }
    } else if (lock.kind === "negation_todo") {
      const rule = NEGATION_TODO_RULES.find((r) => r.id === lock.token);
      if (rule) {
        if (!rule.preserve.test(propTrim)) {
          missingLocks.push(lock.label);
        } else if (
          rule.forbidFlip &&
          rule.forbidFlip.test(propTrim) &&
          !rule.forbidFlip.test(origTrim)
        ) {
          inventedClaims.push(`与原稿「${lock.label}」冲突的表述`);
        }
      }
    } else if (lock.kind === "reminder") {
      if (!/提醒|引导/.test(propTrim)) {
        missingLocks.push(lock.label);
      }
      for (const bannedPromote of ["主动", "独立", "积极"]) {
        if (
          propTrim.includes(bannedPromote) &&
          !origTrim.includes(bannedPromote) &&
          !extraSourceText.includes(bannedPromote)
        ) {
          inventedClaims.push(`不得把提醒后改写为「${bannedPromote}」`);
        }
      }
    } else if (lock.kind === "subject") {
      if (!propTrim.includes(lock.token)) {
        missingLocks.push(lock.label);
      }
    }
  }

  // Prevent inventing unrecorded subjects
  for (const subj of SUBJECT_NAMES) {
    if (
      propTrim.includes(subj) &&
      !origTrim.includes(subj) &&
      !extraSourceText.includes(subj)
    ) {
      inventedClaims.push(`原稿未记录的学科「${subj}」`);
    }
  }

  // Prevent injecting banned clichés not present in original
  for (const phrase of BANNED_CLICHES) {
    if (propTrim.includes(phrase) && !origTrim.includes(phrase)) {
      inventedClaims.push(`空泛套话「${phrase}」`);
    }
  }

  if (missingLocks.length || inventedClaims.length) {
    const parts: string[] = [];
    if (missingLocks.length) {
      parts.push(`遗漏锁定事实：${missingLocks.join("、")}`);
    }
    if (inventedClaims.length) {
      parts.push(`引入未核实内容：${inventedClaims.join("、")}`);
    }
    return {
      ok: false,
      reason: `精修提案未通过事实锁校验（${parts.join("；")}），已保留原稿`,
      missingLocks,
      inventedClaims,
    };
  }

  return { ok: true };
}

export function buildRefineDiff(original: string, proposed: string): DiffSegment[] {
  const beforeSegs = splitDraftSegments(original);
  const afterSegs = splitDraftSegments(proposed);
  const count = Math.max(beforeSegs.length, afterSegs.length);
  const diff: DiffSegment[] = [];
  for (let i = 0; i < count; i++) {
    const before = beforeSegs[i] ?? "";
    const after = afterSegs[i] ?? "";
    diff.push({
      index: i,
      kind: before === after ? "same" : "changed",
      before,
      after,
    });
  }
  return diff;
}

/**
 * Generates a strictly fact-preserving local segment refine proposal when AI is offline.
 * Never drops numbers, negations, reminders, or unfinished items.
 */
export function buildLocalSegmentProposal(
  original: string,
  instruction: string,
  targetSegmentIndex?: number,
): string | null {
  const segs = splitDraftSegments(original);
  if (!segs.length) return null;

  const rewriteOne = (segment: string): string => {
    let next = segment;
    if (/温和|柔和|鼓励|亲切/.test(instruction)) {
      next = next
        .replace(/^今日/, "今天")
        .replace(/建议：/, "下次可以试着")
        .replace(/；/g, "，");
    } else if (/专业|干练|简洁|精简|短一点|压缩/.test(instruction)) {
      next = next
        .replace(/今天主要进行了/g, "今日进行了")
        .replace(/整体来看/g, "")
        .replace(/不妨先/g, "先")
        .replace(/可以试着/g, "")
        .replace(/！/g, "。");
    } else if (/少用感叹号|去掉感叹号|平和/.test(instruction)) {
      next = next.replace(/！/g, "。");
    } else if (/省略问候|去掉开头|不要问候/.test(instruction)) {
      next = next.replace(/^[^\n，,！!]{1,8}家长[，、 ]*您好[，,！!]\s*/u, "");
    }
    return next.trim();
  };

  if (targetSegmentIndex !== undefined) {
    const target = segs[targetSegmentIndex];
    if (!target) return null;
    const rewritten = rewriteOne(target);
    if (!rewritten || rewritten === target) return null;
    return mergeSegmentProposal(original, targetSegmentIndex, rewritten);
  }

  const rewrittenAll = segs.map(rewriteOne).join("\n\n");
  return rewrittenAll !== original.trim() ? rewrittenAll : null;
}
