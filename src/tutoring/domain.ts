import { today, type Style } from "../domain";

export const TUTORING_STORAGE = "tutoring-desk-demo-v1";

export type MasteryLevel = "已掌握" | "基本掌握，需巩固" | "仍需重点突破";
export type TutoringStatus = "未记录" | "待发送" | "已发送";

export const MASTERY_LEVELS: readonly MasteryLevel[] = [
  "已掌握",
  "基本掌握，需巩固",
  "仍需重点突破",
];

export const HIGHLIGHT_TAGS = [
  "专注度高",
  "思路清晰",
  "愿意主动提问",
  "举一反三快",
  "订正认真",
  "步骤规范",
] as const;

export const FOCUS_TAGS = [
  "审题易漏条件",
  "计算易错漏",
  "概念易混淆",
  "畏难需要引导",
  "步骤易跳步",
  "表达不够完整",
] as const;

export const TUTORING_SUBJECTS = [
  "数学",
  "语文",
  "英语",
  "物理",
  "化学",
  "科学",
] as const;

export interface TutoringStudent {
  id: string;
  name: string;
  grade: string;
  subject: string;
  totalLessons: number;
  completedLessons: number;
  active: boolean;
}

export interface TutoringLesson {
  id: string;
  mode: "tutoring";
  studentId: string;
  date: string;
  subject: string;
  duration: string;
  topic: string;
  mastery: MasteryLevel | "";
  highlights: string[];
  focusAreas: string[];
  detail: string;
  homework: string;
  /** Teacher-only prep note for next lesson. Never exported to parent text. */
  teacherMemo: string;
  text: string;
  status: TutoringStatus;
  copiedAt: string | null;
  sentAt: string | null;
  updatedAt: string;
}

export interface TutoringData {
  version: 1;
  students: TutoringStudent[];
  lessons: TutoringLesson[];
  settings: {
    style: Style;
    length: "简短" | "详细";
    emoji: boolean;
  };
}

export function blankLesson(student: TutoringStudent, date = today()): TutoringLesson {
  return {
    id: `tut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    mode: "tutoring",
    studentId: student.id,
    date,
    subject: student.subject,
    duration: "2 小时",
    topic: "",
    mastery: "",
    highlights: [],
    focusAreas: [],
    detail: "",
    homework: "",
    teacherMemo: "",
    text: "",
    status: "未记录",
    copiedAt: null,
    sentAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export function initialTutoringData(): TutoringData {
  const now = new Date().toISOString();
  return {
    version: 1,
    students: [
      {
        id: "tut-s1",
        name: "林小满",
        grade: "三年级",
        subject: "数学",
        totalLessons: 20,
        completedLessons: 6,
        active: true,
      },
      {
        id: "tut-s2",
        name: "陈一诺",
        grade: "五年级",
        subject: "英语",
        totalLessons: 16,
        completedLessons: 4,
        active: true,
      },
      {
        id: "tut-s3",
        name: "周予安",
        grade: "初一",
        subject: "数学",
        totalLessons: 24,
        completedLessons: 9,
        active: true,
      },
    ],
    lessons: [
      {
        id: "tut-l1",
        mode: "tutoring",
        studentId: "tut-s1",
        date: "2026-11-22",
        subject: "数学",
        duration: "2 小时",
        topic: "两位数乘两位数笔算",
        mastery: "基本掌握，需巩固",
        highlights: ["专注度高", "思路清晰"],
        focusAreas: ["计算易错漏"],
        detail: "第 4 题进位漏加，带着拆解步骤后自己独立重做对了。",
        homework: "明天把错题本上的 2 道进位题再做一遍，约 10 分钟。",
        teacherMemo: "下节课先花 5 分钟抽查 2 道连续进位乘法，再进入两步应用题。",
        text: "小满家长您好，今天数学课主要学习了「两位数乘两位数笔算」，小满专注度高、思路清晰。\n\n掌握情况：基本掌握，需巩固。第 4 题进位漏加，带着拆解步骤后自己独立重做对了。\n\n课后巩固：明天把错题本上的 2 道进位题再做一遍，约 10 分钟。",
        status: "已发送",
        copiedAt: now,
        sentAt: now,
        updatedAt: now,
      },
      {
        id: "tut-l2",
        mode: "tutoring",
        studentId: "tut-s2",
        date: "2026-11-23",
        subject: "英语",
        duration: "1.5 小时",
        topic: "一般过去时动词变形与短文朗读",
        mastery: "基本掌握，需巩固",
        highlights: ["愿意主动提问", "订正认真"],
        focusAreas: ["概念易混淆"],
        detail: "不规则动词过去式（go/went、buy/bought）容易混，整理了对比卡片后能自己区分。",
        homework: "睡前跟读今天标出的 6 个不规则动词两遍。",
        teacherMemo: "下节课听写本周 6 个不规则动词，再结合看图造句练一般过去时。",
        text: "一诺家长您好，今天英语课主要学习了「一般过去时动词变形与短文朗读」，一诺愿意主动提问、订正认真。\n\n掌握情况：基本掌握，需巩固。不规则动词过去式（go/went、buy/bought）容易混，整理了对比卡片后能自己区分。\n\n课后巩固：睡前跟读今天标出的 6 个不规则动词两遍。",
        status: "已发送",
        copiedAt: now,
        sentAt: now,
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

export function loadTutoringData(): TutoringData {
  try {
    const raw = localStorage.getItem(TUTORING_STORAGE);
    if (!raw) return initialTutoringData();
    const parsed = JSON.parse(raw) as TutoringData;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.students) ||
      !Array.isArray(parsed.lessons)
    ) {
      return initialTutoringData();
    }
    return parsed;
  } catch {
    return initialTutoringData();
  }
}

export function saveTutoringData(data: TutoringData): boolean {
  try {
    localStorage.setItem(TUTORING_STORAGE, JSON.stringify(data));
    return true;
  } catch {
    return false;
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
