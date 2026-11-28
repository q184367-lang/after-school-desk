import { homeworkStatuses, type HomeworkStatus } from "./subject-record";
import { validScore, type DailyScore } from "./growth";
import { validWeekly, type WeeklyFeedback } from "./weekly";
import { createFeedback } from "./feedback";
import { validStyleProfile, type StyleProfile } from "./voice-style";
import {
  handwritingOptions,
  disciplineOptions,
  inspectionOptions,
  correctionOptions,
  type Inspection,
  type Correction,
} from "./feedback-options";
export type Status = "未记录" | "待审核" | "待发送" | "已发送";
export type Style = "自然亲切" | "简洁专业" | "温和鼓励";
export interface Student {
  id: string;
  importKeys?: string[];
  name: string;
  grade: string;
  active: boolean;
  createdAt: string;
}
export interface SubjectCheck {
  homeworkStatus?: HomeworkStatus;
  learningNote?: string;
  inspection?: Inspection;
  correction?: Correction;
}
export interface Observation {
  subjectChecks?: Partial<Record<"chinese" | "math" | "english", SubjectCheck>>;
  handwriting?: string;
  discipline?: string;
  accuracy?: Partial<Record<"chinese" | "math" | "english", number | null>>;
  details?: Record<string, string[]>;
  homework: string;
  quality: string;
  focus: string;
  attitudes: string[];
  improvements: string[];
  event: string;
}
export interface Feedback {
  mode?: string;
  studentId: string;
  date: string;
  record: Observation;
  text: string;
  status: Status;
  sentAt: string | null;
  updatedAt: string;
  generationCount?: number;
  generatedFrom?: string;
  previousDraft?: { text: string; source?: string };
  copiedAt?: string | null;
  draftSource?: "ai" | "template";
  /** Narrative angle ID used when generating this draft (for V2 anti-repetition rotation). */
  angleId?: string;
  /** The teacher's hand-edited parent text. Later regenerations do not replace it. */
  teacherDraft?: { text: string };
}
export interface Data {
  version: 1;
  scores?: Record<string, DailyScore>;
  weeklyFeedbacks?: Record<string, WeeklyFeedback>;
  localTeacherId?: string;
  students: Student[];
  feedbacks: Record<string, Feedback>;
  settings: {
    style: Style;
    emoji: boolean;
    length?: "简短" | "详细";
    theme?: "system" | "light" | "dark";
    styleProfile?: StyleProfile;
    recentAngles?: string[];
  };
}
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const key = (id: string, date: string) => `${id}:${date}`;
export const blank = (id: string, date: string): Feedback => ({
  studentId: id,
  date,
  record: {
    homework: "未核实",
    quality: "未记录",
    focus: "未记录",
    attitudes: [],
    improvements: [],
    event: "",
  },
  text: "",
  status: "未记录",
  sentAt: null,
  updatedAt: new Date().toISOString(),
});
export const initial = (): Data => ({
  version: 1,
  students: [
    "林小满",
    "陈一诺",
    "许星禾",
    "周予安",
    "沈知夏",
    "陆亦辰",
    "苏可欣",
    "顾言之",
  ].map((name, i) => ({
    id: `demo-${i}`,
    name,
    grade: i < 5 ? "三年级" : "四年级",
    active: true,
    createdAt: new Date().toISOString(),
  })),
  feedbacks: {},
  settings: { style: "自然亲切", emoji: false },
});
export function template(
  name: string,
  f: Feedback,
  style: Style,
  emoji: boolean,
  variant = 0,
  length: "简短" | "详细" = "详细",
  dailyLayout = false,
) {
  return createFeedback(name, f, style, emoji, variant, length, true, dailyLayout);
}
export function transition(
  f: Feedback,
  action: "review" | "send" | "undo",
): Feedback {
  if (
    action === "review" &&
    f.generatedFrom !== undefined &&
    f.generatedFrom !== JSON.stringify(f.record)
  )
    throw Error("记录已更新，请更新文案后重新审核");
  if (action === "review" && (!f.text.trim() || f.status !== "待审核"))
    throw Error("请先生成或填写文案，再审核");
  if (action === "send" && f.status !== "待发送") throw Error("请先审核反馈");
  if (action === "undo" && f.status !== "已发送") throw Error("该反馈尚未发送");
  return {
    ...f,
    status:
      action === "review" ? "待发送" : action === "send" ? "已发送" : "待发送",
    sentAt: action === "send" ? new Date().toISOString() : null,
    updatedAt: new Date().toISOString(),
  };
}
export const STORAGE = "after-school-workbench-v2";
export function readData(): Data {
  const raw = localStorage.getItem(STORAGE);
  if (!raw) return initial();
  const d = hydrateData(JSON.parse(raw));
  if (!validData(d))
    throw Error("本机数据无法读取，请保留原数据并联系维护人员");
  return d;
}

export function validData(d: unknown): d is Data {
  if (!d || typeof d !== "object") return false;
  const v = d as Data;
  if (
    v.version !== 1 ||
    !Array.isArray(v.students) ||
    !v.feedbacks ||
    typeof v.feedbacks !== "object" ||
    !v.settings ||
    !["自然亲切", "简洁专业", "温和鼓励"].includes(v.settings.style) ||
    typeof v.settings.emoji !== "boolean"
  )
    return false;
  if (
    (v.settings.theme !== undefined && !["system","light","dark"].includes(v.settings.theme)) ||
    (v.settings.length !== undefined &&
    !["简短", "详细"].includes(v.settings.length)) ||
    (v.settings.styleProfile !== undefined && !validStyleProfile(v.settings.styleProfile)) ||
    (v.settings.recentAngles !== undefined &&
      (!Array.isArray(v.settings.recentAngles) ||
        v.settings.recentAngles.length > 10 ||
        !v.settings.recentAngles.every((x) => typeof x === "string" && x.length <= 40)))
  )
    return false;
  const ids = new Set<string>();
  for (const s of v.students) {
    if (
      !s ||
      typeof s.id !== "string" ||
      ids.has(s.id) ||
      typeof s.name !== "string" ||
      typeof s.grade !== "string" ||
      typeof s.active !== "boolean"
    )
      return false;
    ids.add(s.id);
  }
  for (const [k, f] of Object.entries(v.feedbacks)) {
    if (
      !f ||
      !ids.has(f.studentId) ||
      typeof f.date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(f.date) ||
      key(f.studentId, f.date) !== k ||
      typeof f.text !== "string" ||
      !["未记录", "待审核", "待发送", "已发送"].includes(f.status) ||
      !Number.isFinite(Date.parse(f.updatedAt))
    )
      return false;
    const r = f.record;
    if (
      !r ||
      !["全部完成", "基本完成", "部分未完成", "未核实"].includes(r.homework) ||
      !["较好", "一般", "需订正", "未记录"].includes(r.quality) ||
      !["专注", "偶尔分心", "多次提醒", "未记录"].includes(r.focus) ||
      typeof r.event !== "string" ||
      !Array.isArray(r.attitudes) ||
      !r.attitudes.every((x) => typeof x === "string") ||
      !Array.isArray(r.improvements) ||
      !r.improvements.every((x) => typeof x === "string")
    )
      return false;
    if (
      r.handwriting !== undefined &&
      !handwritingOptions.includes(r.handwriting)
    )
      return false;
    if (r.discipline !== undefined && !disciplineOptions.includes(r.discipline))
      return false;
    if (r.subjectChecks !== undefined) {
      if (
        !r.subjectChecks ||
        typeof r.subjectChecks !== "object" ||
        Array.isArray(r.subjectChecks)
      )
        return false;
      for (const [subject, check] of Object.entries(r.subjectChecks)) {
        if (
          !["chinese", "math", "english"].includes(subject) ||
          !check ||
          typeof check !== "object" ||
          Array.isArray(check) ||
          Object.keys(check).some(
            (k) => !["inspection", "correction", "homeworkStatus", "learningNote"].includes(k),
          ) ||
          (check.homeworkStatus !== undefined && !homeworkStatuses.includes(check.homeworkStatus)) ||
          (check.learningNote !== undefined && (typeof check.learningNote !== "string" || check.learningNote.length > 1000)) ||
          (check.inspection !== undefined &&
            !inspectionOptions.includes(check.inspection)) ||
          (check.correction !== undefined &&
            !correctionOptions.includes(check.correction))
        )
          return false;
      }
    }
    if (r.accuracy !== undefined) {
      if (
        !r.accuracy ||
        Array.isArray(r.accuracy) ||
        typeof r.accuracy !== "object"
      )
        return false;
      for (const [subject, rate] of Object.entries(r.accuracy)) {
        if (
          !["chinese", "math", "english"].includes(subject) ||
          (rate !== null &&
            (typeof rate !== "number" ||
              !Number.isFinite(rate) ||
              rate < 0 ||
              rate > 100))
        )
          return false;
      }
    }
    if (
      r.details !== undefined &&
      (!r.details ||
        Array.isArray(r.details) ||
        typeof r.details !== "object" ||
        !Object.entries(r.details).every(
          ([group, items]) =>
            [
              "chinese",
              "math",
              "english",
              "habits",
              "routine",
              "social",
              "family",
            ].includes(group) &&
            Array.isArray(items) &&
            items.every((item) => typeof item === "string"),
        ))
    )
      return false;
    if (f.generatedFrom !== undefined && typeof f.generatedFrom !== "string")
      return false;
    if (
      f.previousDraft !== undefined &&
      (!f.previousDraft ||
        typeof f.previousDraft.text !== "string" ||
        (f.previousDraft.source !== undefined &&
          typeof f.previousDraft.source !== "string"))
    )
      return false;
    if (
      f.teacherDraft !== undefined &&
      (!f.teacherDraft ||
        typeof f.teacherDraft !== "object" ||
        Array.isArray(f.teacherDraft) ||
        typeof f.teacherDraft.text !== "string")
    )
      return false;
    if (
      f.copiedAt !== undefined &&
      f.copiedAt !== null &&
      (typeof f.copiedAt !== "string" ||
        !Number.isFinite(Date.parse(f.copiedAt)))
    )
      return false;
    if (
      f.generationCount !== undefined &&
      (!Number.isSafeInteger(f.generationCount) || f.generationCount < 0)
    )
      return false;
    if (
      f.status === "已发送"
        ? !f.sentAt || !Number.isFinite(Date.parse(f.sentAt))
        : f.sentAt !== null
    )
      return false;
  }
  if (v.localTeacherId !== undefined && typeof v.localTeacherId !== "string")
    return false;
  if (
    v.scores !== undefined &&
    (!v.scores ||
      Array.isArray(v.scores) ||
      typeof v.scores !== "object" ||
      !Object.entries(v.scores).every(
        ([k, s]) =>
          validScore(s) &&
          ids.has(s.studentId) &&
          k === s.evaluatorId + "|" + s.id,
      ))
  )
    return false;
  if (
    v.weeklyFeedbacks !== undefined &&
    (!v.weeklyFeedbacks ||
      Array.isArray(v.weeklyFeedbacks) ||
      typeof v.weeklyFeedbacks !== "object" ||
      !Object.entries(v.weeklyFeedbacks).every(
        ([k, w]) => validWeekly(w) && ids.has(w.studentId) && k === w.id,
      ))
  )
    return false;
  return true;
}

export function hydrateData(value: unknown) {
  if (!value || typeof value !== "object") return value;
  const d = value as Data;
  if (!d.feedbacks || typeof d.feedbacks !== "object") return d;
  return {
    ...d,
    feedbacks: Object.fromEntries(
      Object.entries(d.feedbacks).map(([id, f]) => [id, normalizeFeedback(f)]),
    ),
  };
}

function normalizeFeedback(f: Feedback): Feedback {
  if (!f || typeof f !== "object" || typeof f.text !== "string") return f;
  if (f.record && (typeof f.record !== "object" || Array.isArray(f.record)))
    return f;
  const record = { ...blank(f.studentId, f.date).record, ...f.record };
  const source = (value: string | undefined) => {
    if (!value) return value;
    try {
      const r = JSON.parse(value);
      return r && typeof r === "object" && !Array.isArray(r)
        ? JSON.stringify({ ...blank(f.studentId, f.date).record, ...r })
        : value;
    } catch {
      return value;
    }
  };
  return {
    ...f,
    record,
    ...(f.generatedFrom !== undefined
      ? { generatedFrom: source(f.generatedFrom) }
      : {}),
    ...(f.previousDraft
      ? {
          previousDraft: {
            ...f.previousDraft,
            source: source(f.previousDraft.source),
          },
        }
      : {}),
  };
}
