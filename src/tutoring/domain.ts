import { today, type Style } from "../domain";

export const TUTORING_STORAGE = "tutoring-desk-demo-v2";

export type MasteryLevel = "表现不错，已掌握" | "基本掌握，需巩固" | "仍需重点突破";
export type TutoringStatus = "未记录" | "待发送" | "已发送";

export const MASTERY_LEVELS: readonly MasteryLevel[] = [
  "表现不错，已掌握",
  "基本掌握，需巩固",
  "仍需重点突破",
];

export const HIGHLIGHT_TAGS = [
  "专注度高",
  "思路清晰",
  "能独立找答题线索",
  "愿意主动提问",
  "订正认真",
  "举一反三快",
] as const;

export const FOCUS_TAGS = [
  "语言表达与答案组织待加强",
  "审题易漏条件",
  "计算易错漏",
  "概念易混淆",
  "步骤易跳步",
  "畏难需要引导",
] as const;

export const CARE_QUICK_NOTES = [
  "上课时有点流鼻涕，不知道是不是有些着凉，今晚可以留意一下孩子的状态，注意休息、适当补充水分。",
  "今天上课后半段略显疲惫，今晚建议早点休息，养足精神。",
  "今天精神状态很饱满，全程配合度很高。",
] as const;

export const TUTORING_SUBJECTS = [
  "语文",
  "数学",
  "英语",
  "物理",
  "化学",
  "科学",
] as const;

export interface TutoringStudent {
  id: string;
  name: string;
  grade: string;
  subjects: string[];
  totalLessons: number;
  completedLessons: number;
  active: boolean;
}

export interface TutoringSubjectEntry {
  subject: string;
  topic: string;
  mastery: MasteryLevel | "";
  highlights: string[];
  focusAreas: string[];
  detail: string;
  advice: string;
}

export type TutoringDraftKind = "after" | "before";

export interface TutoringDraftSlot {
  text: string;
  status: TutoringStatus;
  copiedAt: string | null;
  sentAt: string | null;
  lastManualText?: string;
}

export interface TutoringLesson {
  id: string;
  mode: "tutoring";
  studentId: string;
  sessionNumber: number;
  date: string;
  duration: string;
  subjectEntries: TutoringSubjectEntry[];
  /** Optional voice/plain-text quick summary for fast feedback generation. */
  quickNote?: string;
  /** Warm parent-facing care reminder (e.g. runny nose, fatigue). Optional. */
  careNote: string;
  /** Teacher-only prep note for next lesson. Never exported to parent text. */
  teacherMemo: string;
  /** After-lesson feedback ("课后反馈") draft & send state. */
  text: string;
  lastManualText?: string;
  angleId?: string;
  status: TutoringStatus;
  copiedAt: string | null;
  sentAt: string | null;
  /** Separate pre-lesson notice ("课前通知") draft & send state. */
  preNoticeText?: string;
  preNoticeLastManualText?: string;
  preNoticeStatus?: TutoringStatus;
  preNoticeCopiedAt?: string | null;
  preNoticeSentAt?: string | null;
  /** Explicit teacher confirmation that this lesson was delivered and counted toward completedLessons. */
  lessonCounted?: boolean;
  updatedAt: string;
}

export function readTutoringSlot(
  lesson: TutoringLesson,
  kind: TutoringDraftKind,
): TutoringDraftSlot {
  if (kind === "before") {
    return {
      text: lesson.preNoticeText ?? "",
      status: lesson.preNoticeStatus ?? "未记录",
      copiedAt: lesson.preNoticeCopiedAt ?? null,
      sentAt: lesson.preNoticeSentAt ?? null,
      lastManualText: lesson.preNoticeLastManualText,
    };
  }
  return {
    text: lesson.text,
    status: lesson.status,
    copiedAt: lesson.copiedAt,
    sentAt: lesson.sentAt,
    lastManualText: lesson.lastManualText,
  };
}

export function patchTutoringSlot(
  lesson: TutoringLesson,
  kind: TutoringDraftKind,
  patch: Partial<TutoringDraftSlot>,
  now = new Date().toISOString(),
): TutoringLesson {
  if (kind === "before") {
    return {
      ...lesson,
      ...(patch.text !== undefined ? { preNoticeText: patch.text } : {}),
      ...(patch.lastManualText !== undefined
        ? { preNoticeLastManualText: patch.lastManualText }
        : {}),
      ...(patch.status !== undefined ? { preNoticeStatus: patch.status } : {}),
      ...(patch.copiedAt !== undefined
        ? { preNoticeCopiedAt: patch.copiedAt }
        : {}),
      ...(patch.sentAt !== undefined ? { preNoticeSentAt: patch.sentAt } : {}),
      updatedAt: now,
    };
  }
  return {
    ...lesson,
    ...(patch.text !== undefined ? { text: patch.text } : {}),
    ...(patch.lastManualText !== undefined
      ? { lastManualText: patch.lastManualText }
      : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.copiedAt !== undefined ? { copiedAt: patch.copiedAt } : {}),
    ...(patch.sentAt !== undefined ? { sentAt: patch.sentAt } : {}),
    updatedAt: now,
  };
}

/**
 * Explicitly registers or undoes lesson delivery count for a single lesson.
 * Sending pre-lesson notices or after-lesson feedback NEVER mutates completedLessons.
 */
export function toggleLessonCountedState(
  data: TutoringData,
  lessonId: string,
  now = new Date().toISOString(),
): { next: TutoringData; counted: boolean } | null {
  const lesson = data.lessons.find((l) => l.id === lessonId);
  if (!lesson) return null;
  const counted = !lesson.lessonCounted;
  const delta = counted ? 1 : -1;
  return {
    counted,
    next: {
      ...data,
      lessons: data.lessons.map((l) =>
        l.id === lessonId ? { ...l, lessonCounted: counted, updatedAt: now } : l,
      ),
      students: data.students.map((s) =>
        s.id === lesson.studentId
          ? { ...s, completedLessons: Math.max(0, s.completedLessons + delta) }
          : s,
      ),
    },
  };
}

export interface TutoringData {
  version: 2;
  students: TutoringStudent[];
  lessons: TutoringLesson[];
  settings: {
    style: Style;
    length: "简短" | "详细";
    emoji: boolean;
    sectionIcons?: boolean;
    recentAngles?: string[];
  };
}

export function blankSubjectEntry(subject: string): TutoringSubjectEntry {
  return {
    subject,
    topic: "",
    mastery: "",
    highlights: [],
    focusAreas: [],
    detail: "",
    advice: "",
  };
}

export function blankLesson(student: TutoringStudent, date = today()): TutoringLesson {
  const subjects = student.subjects.length ? student.subjects : ["数学"];
  return {
    id: `tut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode: "tutoring",
    studentId: student.id,
    sessionNumber: student.completedLessons + 1,
    date,
    duration: "2 小时",
    subjectEntries: subjects.map(blankSubjectEntry),
    careNote: "",
    teacherMemo: "",
    text: "",
    status: "未记录",
    copiedAt: null,
    sentAt: null,
    preNoticeText: "",
    preNoticeStatus: "未记录",
    preNoticeCopiedAt: null,
    preNoticeSentAt: null,
    lessonCounted: false,
    updatedAt: new Date().toISOString(),
  };
}

export function initialTutoringData(): TutoringData {
  const now = new Date().toISOString();
  return {
    version: 2,
    students: [
      {
        id: "tut-s1",
        name: "林小满",
        grade: "四年级",
        subjects: ["语文", "英语"],
        totalLessons: 20,
        completedLessons: 15,
        active: true,
      },
      {
        id: "tut-s2",
        name: "陈一诺",
        grade: "三年级",
        subjects: ["数学"],
        totalLessons: 16,
        completedLessons: 5,
        active: true,
      },
      {
        id: "tut-s3",
        name: "周予安",
        grade: "初一",
        subjects: ["数学", "英语"],
        totalLessons: 24,
        completedLessons: 8,
        active: true,
      },
    ],
    lessons: [
      {
        id: "tut-l1",
        mode: "tutoring",
        studentId: "tut-s1",
        sessionNumber: 15,
        date: "2026-11-23",
        duration: "2 小时",
        subjectEntries: [
          {
            subject: "语文",
            topic: "阅读理解训练",
            mastery: "基本掌握，需巩固",
            highlights: ["能独立找答题线索"],
            focusAreas: ["语言表达与答案组织待加强"],
            detail: "能够独立从文章中找到答题线索，但组织成完整准确的句子时还需要一点引导。",
            advice: "平时可以多读课外书或看适合年龄的电影，看完后试着复述故事内容、人物特点和自己的想法，慢慢锻炼语言组织能力。",
          },
          {
            subject: "英语",
            topic: "听写第五单元单词并预习第六单元新词",
            mastery: "表现不错，已掌握",
            highlights: ["专注度高"],
            focusAreas: [],
            detail: "整体掌握情况不错，新词跟读也比较顺。",
            advice: "后面课上也会适当安排滚动复习，帮助把单词记得更牢固。",
          },
        ],
        careNote: "上课时有点流鼻涕，不知道是不是有些着凉，今晚可以留意一下孩子的状态，注意休息、适当补充水分。",
        teacherMemo: "下节课先抽查第六单元新词，语文阅读重点练「先口头说完整句、再落笔写答案」。",
        text: "小满第15次辅导反馈\n\n家长您好！今天主要带小满进行了语文阅读理解训练和英语听写第五单元单词并预习第六单元新词。\n\n语文方面：\n本节进行了阅读理解训练。目前待加强的是语言表达和答案组织能力还需要进一步加强。能够独立从文章中找到答题线索，但组织成完整准确的句子时还需要一点引导。后续课上我会继续引导把找到的线索整理成完整、准确的句子。\n\n另外，课上能够独立找到答题线索。\n\n平时可以多读课外书或看适合年龄的电影，看完后试着复述故事内容、人物特点和自己的想法，慢慢锻炼语言组织能力。\n\n英语方面：\n本节进行了听写第五单元单词并预习第六单元新词。整体掌握情况不错，新词跟读也比较顺。课上听讲比较专注。\n\n后面课上也会适当安排滚动复习，帮助把单词记得更牢固。\n\n另外提醒一下：\n上课时有点流鼻涕，不知道是不是有些着凉，今晚可以留意一下孩子的状态，注意休息、适当补充水分。",
        status: "已发送",
        copiedAt: now,
        sentAt: now,
        preNoticeText: "",
        preNoticeStatus: "未记录",
        preNoticeCopiedAt: null,
        preNoticeSentAt: null,
        lessonCounted: true,
        updatedAt: now,
      },
      {
        id: "tut-l2",
        mode: "tutoring",
        studentId: "tut-s2",
        sessionNumber: 5,
        date: "2026-11-24",
        duration: "2 小时",
        subjectEntries: [
          {
            subject: "数学",
            topic: "两位数乘两位数笔算",
            mastery: "基本掌握，需巩固",
            highlights: ["专注度高", "思路清晰"],
            focusAreas: ["计算易错漏"],
            detail: "第 4 题连续进位时漏加了进位数字，带着拆解步骤后自己独立重做对了。",
            advice: "明天把错题本上的 2 道进位题重新独立做一遍，大约 10 分钟，重点是放慢速度把进位标清楚。",
          },
        ],
        careNote: "",
        teacherMemo: "下节课先花 5 分钟抽查 2 道连续进位乘法，再进入两步应用题。",
        text: "",
        status: "未记录",
        copiedAt: null,
        sentAt: null,
        preNoticeText: "",
        preNoticeStatus: "未记录",
        preNoticeCopiedAt: null,
        preNoticeSentAt: null,
        lessonCounted: false,
        updatedAt: now,
      },
    ],
    settings: {
      style: "自然亲切",
      length: "详细",
      emoji: false,
    },
  };
}

export function validTutoringData(value: unknown): value is TutoringData {
  if (!value || typeof value !== "object") return false;
  const v = value as TutoringData;
  return (
    v.version === 2 &&
    Array.isArray(v.students) &&
    v.students.every(
      (s) =>
        s &&
        typeof s.id === "string" &&
        typeof s.name === "string" &&
        Array.isArray(s.subjects),
    ) &&
    Array.isArray(v.lessons) &&
    v.lessons.every(
      (l) =>
        l &&
        l.mode === "tutoring" &&
        typeof l.id === "string" &&
        typeof l.studentId === "string" &&
        Array.isArray(l.subjectEntries),
    ) &&
    !!v.settings &&
    ["自然亲切", "简洁专业", "温和鼓励"].includes(v.settings.style)
  );
}

export function bootTutoringData(): {
  data: TutoringData;
  raw: string | null;
  error: string;
  readOnly: boolean;
} {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(TUTORING_STORAGE);
    if (!raw) {
      return { data: initialTutoringData(), raw: null, error: "", readOnly: false };
    }
    const parsed = JSON.parse(raw);
    if (!validTutoringData(parsed)) throw Error("Invalid tutoring data");
    return { data: parsed, raw, error: "", readOnly: false };
  } catch {
    return {
      data: initialTutoringData(),
      raw,
      error: "家教本机数据无法读取，已进入只读保护以免覆盖原数据，请先导出备份。",
      readOnly: true,
    };
  }
}

export function loadTutoringData(): TutoringData {
  return bootTutoringData().data;
}

export function saveTutoringData(
  data: TutoringData,
  expectedSnapshot?: string | null,
): { ok: boolean; raw?: string; conflict?: boolean } {
  try {
    if (
      expectedSnapshot !== undefined &&
      localStorage.getItem(TUTORING_STORAGE) !== expectedSnapshot
    ) {
      return { ok: false, conflict: true };
    }
    const raw = JSON.stringify(data);
    localStorage.setItem(TUTORING_STORAGE, raw);
    return { ok: true, raw };
  } catch {
    return { ok: false };
  }
}

export function latestMemoForStudent(
  lessons: TutoringLesson[],
  studentId: string,
  excludeLessonId?: string,
): TutoringLesson | undefined {
  return lessons
    .filter(
      (l) =>
        l.studentId === studentId &&
        l.id !== excludeLessonId &&
        l.teacherMemo.trim().length > 0,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))[0];
}
