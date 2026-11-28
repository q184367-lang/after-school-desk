// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { STORAGE } from "../src/domain";
import {
  bootTutoringData,
  initialTutoringData,
  latestMemoForStudent,
  saveTutoringData,
  TUTORING_STORAGE,
} from "../src/tutoring/domain";
import {
  createPreLessonNotice,
  createTutoringFeedback,
} from "../src/tutoring/feedback";

describe("家教工作台 Demo（多科 + 温暖长反馈）", () => {
  it("家教存储键与晚托存储键物理隔离", () => {
    expect(TUTORING_STORAGE).not.toBe(STORAGE);
    const data = initialTutoringData();
    expect(data.students.length).toBeGreaterThanOrEqual(3);
    expect(data.lessons.every((l) => l.mode === "tutoring")).toBe(true);
  });

  it("支持单节多科、第X次标题、生活关怀提醒，且严禁泄露老师备忘与剩余课时", () => {
    const data = initialTutoringData();
    const student = data.students[0];
    const lesson = data.lessons[0];
    const natural = createTutoringFeedback(student, lesson, "自然亲切", false, "详细");
    const warm = createTutoringFeedback(student, lesson, "温和鼓励", false, "详细");
    const pro = createTutoringFeedback(student, lesson, "简洁专业", false, "详细");

    for (const text of [natural, warm, pro]) {
      expect(text).toContain("小满第15次辅导反馈");
      expect(text).toContain("语文");
      expect(text).toContain("英语");
      expect(text).toContain("流鼻涕");
      expect(text).not.toContain("先口头说完整句");
      expect(text).not.toContain("剩余");
      expect(text).not.toContain("20");
    }

    expect(natural).toContain("语文方面：");
    expect(natural).toContain("英语方面：");
    expect(natural).toContain("另外提醒一下：");
    expect(natural).toContain("总体来说，今天小满的学习表现很不错");
    expect(natural.replace(/\s+/g, "").length).toBeGreaterThanOrEqual(250);
    expect(warm).toContain("这一点很值得肯定");
    expect(pro).toContain("状态提醒：");
  });

  it("表情管理与晚托一致：关闭零表情，开启且无待办时文末最多 1 个", () => {
    const smooth = {
      sessionNumber: 8,
      subjectEntries: [
        {
          subject: "英语",
          topic: "第六单元单词复习",
          mastery: "表现不错，已掌握" as const,
          highlights: ["专注度高"],
          focusAreas: [],
          detail: "",
          advice: "",
        },
      ],
      careNote: "",
    };
    const off = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", false, "简短");
    const on = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", true, "简短");
    expect(off).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(on.endsWith("📝")).toBe(true);
    expect([...on.matchAll(/\p{Extended_Pictographic}/gu)]).toHaveLength(1);
  });

  it("能准确读取该学员上一节课的老师备忘", () => {
    const data = initialTutoringData();
    const memo = latestMemoForStudent(data.lessons, "tut-s1");
    expect(memo?.teacherMemo).toContain("第六单元新词");
  });

  it("损坏存储进入只读保护且保留原数据，跨标签页外部修改触发冲突拦截", () => {
    localStorage.setItem(TUTORING_STORAGE, "{broken-json");
    const broken = bootTutoringData();
    expect(broken.readOnly).toBe(true);
    expect(localStorage.getItem(TUTORING_STORAGE)).toBe("{broken-json");

    localStorage.removeItem(TUTORING_STORAGE);
    const clean = initialTutoringData();
    const first = saveTutoringData(clean, null);
    expect(first.ok).toBe(true);

    // Simulate external tab write
    localStorage.setItem(TUTORING_STORAGE, JSON.stringify({ ...clean, settings: { ...clean.settings, emoji: true } }));
    const staleWrite = saveTutoringData(clean, first.raw);
    expect(staleWrite.ok).toBe(false);
    expect(staleWrite.conflict).toBe(true);
    localStorage.removeItem(TUTORING_STORAGE);
  });

  it("支持一句话大白话速记直接出稿，以及家教长文轻分节图标开关", () => {
    const quickOnly = {
      sessionNumber: 16,
      subjectEntries: [],
      quickNote: "今天主要练习了语文阅读找线索和英语单词听写，整体状态很稳",
      careNote: "有点流鼻涕，今晚留意休息喝水",
    };
    const pure = createTutoringFeedback({ name: "林小满" }, quickOnly, "自然亲切", false, "详细", false);
    expect(pure).toContain("小满第16次辅导反馈");
    expect(pure).toContain("今天主要练习了语文阅读找线索");
    expect(pure).not.toContain("💡");

    const data = initialTutoringData();
    const withIcons = createTutoringFeedback(
      data.students[0],
      data.lessons[0],
      "自然亲切",
      false,
      "详细",
      true,
    );
    expect(withIcons).toContain("📖 语文方面：");
    expect(withIcons).toContain("🔤 英语方面：");
    expect(withIcons).toContain("💡 另外提醒一下：");
  });

  it("支持生成课前通知（含课次/日期/本节目标与可选轻图标，绝不泄露老师备忘与剩余课时）", () => {
    const data = initialTutoringData();
    const student = data.students[0];
    const lesson = data.lessons[0];

    const plain = createPreLessonNotice(student, lesson, false);
    expect(plain).toContain("小满第15次辅导课前提醒");
    expect(plain).toContain(lesson.date);
    expect(plain).toContain("语文");
    expect(plain).toContain("英语");
    expect(plain).not.toContain("📚");
    expect(plain).not.toContain("先口头说完整句");
    expect(plain).not.toContain("剩余");
    expect(plain).not.toContain("课时");
    expect(plain).not.toContain("20节");

    const icons = createPreLessonNotice(student, lesson, true);
    expect(icons).toContain("📚 本节目标：");
    expect(icons).toContain("🎒 课前准备：");
  });
});
