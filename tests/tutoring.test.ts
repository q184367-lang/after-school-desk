import { describe, expect, it } from "vitest";
import { STORAGE } from "../src/domain";
import {
  initialTutoringData,
  latestMemoForStudent,
  TUTORING_STORAGE,
} from "../src/tutoring/domain";
import { createTutoringFeedback } from "../src/tutoring/feedback";

describe("家教工作台 Demo", () => {
  it("家教存储键与晚托存储键物理隔离", () => {
    expect(TUTORING_STORAGE).not.toBe(STORAGE);
    const data = initialTutoringData();
    expect(data.students.length).toBeGreaterThanOrEqual(3);
    expect(data.lessons.every((l) => l.mode === "tutoring")).toBe(true);
  });

  it("家长反馈严禁泄露老师内部备忘与课时信息，三种语气有区分", () => {
    const data = initialTutoringData();
    const student = data.students[0];
    const lesson = data.lessons[0];
    const natural = createTutoringFeedback(student, lesson, "自然亲切", false, "详细");
    const warm = createTutoringFeedback(student, lesson, "温和鼓励", false, "详细");
    const pro = createTutoringFeedback(student, lesson, "简洁专业", false, "详细");

    for (const text of [natural, warm, pro]) {
      expect(text).toMatch(/^小满家长您好/);
      expect(text).toContain("两位数乘两位数笔算");
      expect(text).not.toContain("抽查 2 道连续进位乘法");
      expect(text).not.toContain("20");
      expect(text).not.toContain("课时");
    }

    expect(natural).toContain("主要学习了「两位数乘两位数笔算」");
    expect(warm).toContain("一起梳理了「两位数乘两位数笔算」");
    expect(pro).toContain("今日数学课内容：两位数乘两位数笔算（基本掌握，需巩固）");
  });

  it("表情管理与晚托一致：关闭零表情，开启且无待办时文末最多 1 个", () => {
    const smooth = {
      subject: "数学",
      topic: "乘法口诀复习",
      mastery: "已掌握" as const,
      highlights: ["专注度高"],
      focusAreas: [],
      detail: "",
      homework: "",
    };
    const off = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", false);
    const on = createTutoringFeedback({ name: "林小满" }, smooth, "自然亲切", true);
    expect(off).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(on.endsWith("📝")).toBe(true);
    expect([...on.matchAll(/\p{Extended_Pictographic}/gu)]).toHaveLength(1);
  });

  it("能准确读取该学员上一节课的老师备忘", () => {
    const data = initialTutoringData();
    const memo = latestMemoForStudent(data.lessons, "tut-s1");
    expect(memo?.teacherMemo).toContain("抽查 2 道连续进位乘法");
  });
});
